import unittest
from unittest.mock import patch

from app import hosted_produck
from app.guest_session import current_guest


class HostedProduckTests(unittest.IsolatedAsyncioTestCase):
    async def test_search_discovers_exact_route_and_calls_basic(self):
        token = current_guest.set("test-owner")
        hosted_produck._routes.clear()
        self.addCleanup(current_guest.reset, token)
        self.addCleanup(hosted_produck._routes.clear)
        self.addCleanup(hosted_produck._candidates.clear)
        with patch("app.hosted_produck._json", side_effect=[
            {"candidates": [{"method": "POST", "path": "/unrelated", "routeId": "no"},
                            {"method": "POST", "path": "/search", "routeId": "tavily-search"}]},
            {"routeId": "tavily-search"},
            {"data": {"results": [{"url": "https://example.com/", "title": "Example",
                                    "content": "Search result"}]}}
        ]) as send:
            rows = await hosted_produck.request("find", query="passkeys", count=5)
        self.assertEqual(rows[0]["snippet"], "Search result")
        self.assertEqual(send.call_args_list[0].args, ("search", {"query": "/search", "provider": "tavily"}))
        self.assertEqual(send.call_args_list[1].args, ("routes/tavily-search",))
        body = send.call_args_list[2].args[1]
        self.assertEqual(body["route_id"], "tavily-search")
        self.assertEqual(body["body"]["search_depth"], "basic")
        self.assertEqual(body["body"]["include_raw_content"], "text")
        self.assertEqual(body["body"]["include_answer"], "basic")

    async def test_extraction_requires_current_guest_search_result(self):
        token = current_guest.set("another-owner")
        self.addCleanup(current_guest.reset, token)
        from fastapi import HTTPException
        with self.assertRaises(HTTPException) as failure:
            await hosted_produck.request("inspect", query="passkeys", url="https://example.com/")
        self.assertEqual(failure.exception.status_code, 409)

    async def test_firecrawl_fallback_requires_matching_source(self):
        from fastapi import HTTPException
        from unittest.mock import AsyncMock
        import time
        token = current_guest.set("test-owner")
        self.addCleanup(current_guest.reset, token)
        self.addCleanup(hosted_produck._candidates.clear)
        url = "https://example.com/"
        hosted_produck._candidates[("test-owner", url)] = (time.monotonic() + 60, None)
        with patch("app.hosted_produck._public_url", new=AsyncMock(return_value=True)), patch(
            "app.hosted_produck._call", side_effect=[
                HTTPException(503, "Provider authorization unavailable"),
                {"markdown": "A real source passage.", "metadata": {"sourceURL": url, "statusCode": 200}},
            ]
        ) as call:
            result = await hosted_produck.request("inspect", query="test", url=url)
        self.assertEqual(result["text"], "A real source passage.")
        self.assertEqual(call.call_args.args[0], "scrape")

    async def test_basic_search_answer_and_raw_page_stay_guest_bound(self):
        from unittest.mock import AsyncMock
        token = current_guest.set("fallback-owner")
        self.addCleanup(current_guest.reset, token)
        self.addCleanup(hosted_produck._search_answers.clear)
        self.addCleanup(hosted_produck._search_extracts.clear)
        self.addCleanup(hosted_produck._candidates.clear)
        url = "https://example.com/"
        with patch("app.hosted_produck._call", return_value={
            "answer": "Generated summary",
            "results": [{"url": url, "content": "snippet", "raw_content": "Full page text."}]
        }), patch("app.hosted_produck._public_url", new=AsyncMock(return_value=True)):
            await hosted_produck.request("find", query="passkeys", count=5)
            self.assertEqual(hosted_produck.cached_search_answer("passkeys"), "Generated summary")
            data = await hosted_produck.request("inspect", query="passkeys", url=url)
            self.assertEqual(data["text"], "Full page text.")
        other = current_guest.set("other-owner")
        try:
            self.assertIsNone(hosted_produck.cached_search_answer("passkeys"))
        finally:
            current_guest.reset(other)

    async def test_firecrawl_fallback_when_tavily_returns_empty(self):
        from unittest.mock import AsyncMock
        import time
        token = current_guest.set("empty-owner")
        self.addCleanup(current_guest.reset, token)
        self.addCleanup(hosted_produck._candidates.clear)
        url = "https://example.com/empty"
        hosted_produck._candidates[("empty-owner", url)] = (time.monotonic() + 60, None)
        with patch("app.hosted_produck._public_url", new=AsyncMock(return_value=True)), patch(
            "app.hosted_produck._call", side_effect=[[], {"markdown": "Full extracted source", "metadata": {"url": url, "statusCode": 200}}]
        ) as call:
            result = await hosted_produck.request("inspect", query="example", url=url)
        self.assertEqual(result["text"], "Full extracted source")
        self.assertEqual(call.call_args.args[0], "scrape")

    async def test_provider_trace_records_only_safe_metadata(self):
        trace = []
        token = hosted_produck.provider_trace.set(trace)
        self.addCleanup(hosted_produck.provider_trace.reset, token)
        hosted_produck._routes["find"] = (float("inf"), "route-1")
        self.addCleanup(hosted_produck._routes.clear)
        with patch("app.hosted_produck._json", return_value={"results": []}):
            hosted_produck._call("find", {"query": "private research"})
        self.assertEqual(trace[0]["provider"], "Tavily")
        self.assertEqual(trace[0]["operation"], "find")
        self.assertNotIn("private research", str(trace))

    async def test_upstream_route_errors_are_classified_without_leaking_body(self):
        import io
        from urllib.error import HTTPError
        from fastapi import HTTPException
        from unittest.mock import MagicMock
        with patch.dict("os.environ", {"PRODUCK_API_KEY": "SECRET"}), patch(
            "app.hosted_produck.build_opener"
        ) as opener:
            opener.return_value.open.side_effect = HTTPError(
                "https://example.invalid/private", 422, "SECRET", {}, io.BytesIO(b"SECRET")
            )
            with self.assertRaises(HTTPException) as ctx:
                hosted_produck._json("call", {"route_id": "r"})
        self.assertEqual(ctx.exception.status_code, 502)
        self.assertIn("422", ctx.exception.detail)
        self.assertNotIn("SECRET", ctx.exception.detail)

    async def test_upstream_server_errors_are_distinguished(self):
        import io
        from urllib.error import HTTPError
        from fastapi import HTTPException
        with patch.dict("os.environ", {"PRODUCK_API_KEY": "SECRET"}), patch(
            "app.hosted_produck.build_opener"
        ) as opener:
            opener.return_value.open.side_effect = HTTPError(
                "https://example.invalid/", 503, "SECRET", {}, io.BytesIO(b"SECRET")
            )
            with self.assertRaises(HTTPException) as ctx:
                hosted_produck._json("call", {"route_id": "r"})
        self.assertEqual(ctx.exception.status_code, 502)
        self.assertIn("503", ctx.exception.detail)
        self.assertNotIn("SECRET", ctx.exception.detail)

    async def test_hosted_transport_uses_official_thirty_second_timeout(self):
        from unittest.mock import MagicMock
        response = MagicMock()
        response.read.return_value = b'{"candidates":[]}'
        response.__enter__.return_value = response
        with patch.dict("os.environ", {"PRODUCK_API_KEY": "test-key"}), patch(
            "app.hosted_produck.build_opener"
        ) as opener:
            opener.return_value.open.return_value = response
            result = hosted_produck._json("search", {"provider": "serper", "query": "/search"})
        self.assertEqual(result, {"candidates": []})
        self.assertEqual(opener.return_value.open.call_args.kwargs["timeout"], 30)

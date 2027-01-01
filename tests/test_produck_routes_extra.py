import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app.produck_assemblyai import audio_routes
from app.produck_coingecko import simple_price
from app.produck_crossref import openalex_search, CrossrefRequest


def route(provider, path, method="GET"):
    return {"candidates": [{"routeId": f"{provider}:{method.lower()}:{path}",
                            "method": method, "path": path}]}


class RouteTests(unittest.IsolatedAsyncioTestCase):
    @patch("app.hosted_produck._json")
    async def test_price_identity(self, send):
        send.side_effect = [route("coingecko", "/simple/price"), {"data": {"bitcoin": {"usd": 45}}},
                            route("coingecko", "/simple/price"), {"ethereum": {"usd": 23}}]
        self.assertEqual((await simple_price("bitcoin"))["usd_price"], 45)
        with self.assertRaises(HTTPException):
            await simple_price("bitcoin")

    @patch("app.hosted_produck._json")
    async def test_scholarly_links(self, send):
        send.side_effect = [route("openalex", "/works"), {"results": [
            {"title": "A", "id": "https://openalex.org/W123"},
            {"title": "B", "id": "javascript:alert(1)"}]}]
        data = await openalex_search(CrossrefRequest(query="papers"))
        self.assertEqual(len(data["works"]), 1)
        self.assertEqual(data["provider"], "Produck / OpenAlex")

    @patch("app.hosted_produck.configured", return_value=True)
    @patch("app.hosted_produck._json")
    async def test_audio_discovery_only(self, send, configured):
        send.side_effect = [route("assemblyai", "/v2/transcript", "POST"),
                            route("assemblyai", "/v2/transcript/{transcript_id}")]
        self.assertFalse((await audio_routes())["transcription_started"])
        self.assertEqual([c.args[0] for c in send.call_args_list], ["search", "search"])


class DiscoveryTimeoutTests(unittest.TestCase):
    @patch("app.hosted_produck._transport")
    def test_recovery_only_for_known_discovery_timeouts(self, send):
        from app.hosted_produck import _json
        args = {"provider": "coingecko", "query": "/simple/price"}
        send.side_effect = HTTPException(502, "Hosted Produck upstream service failed (HTTP 504).")
        result = _json("search", args)
        self.assertEqual(result["candidates"][0]["routeId"], "coingecko:get:/simple/price")
        for endpoint, payload in [("call", args), ("search", dict(args, provider="other"))]:
            with self.assertRaises(HTTPException):
                _json(endpoint, payload)
        send.side_effect = HTTPException(503, "Authorization unavailable")
        with self.assertRaises(HTTPException):
            _json("search", args)

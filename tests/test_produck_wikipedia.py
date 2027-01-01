import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app.produck_wikipedia import _summary


class WikipediaTests(unittest.TestCase):
    @patch("app.produck_wikipedia.hosted_produck.configured", return_value=True)
    @patch("app.produck_wikipedia.hosted_produck._json")
    def test_summary_allowlist(self, send, configured):
        send.side_effect = [
            {"candidates": [{"method": "GET", "path": "/page/summary/{title}",
                             "routeId": "wikipedia-summary"}]},
            {"data": {"title": "Python (programming language)", "extract": "A programming language.",
                      "content_urls": {"desktop": {"page": "https://en.wikipedia.org/wiki/Python_(programming_language)"}},
                      "api_key": "DO_NOT_LEAK"}}
        ]
        result = _summary("Python (programming language)")
        self.assertEqual(result["evidence_status"], "unverified_provider_summary")
        self.assertNotIn("DO_NOT_LEAK", str(result))
        self.assertEqual(send.call_args_list[1].args[1]["path_params"]["title"], "Python (programming language)")

    def test_invalid_title(self):
        with self.assertRaises(HTTPException) as ctx:
            _summary("../bad\\title")
        self.assertEqual(ctx.exception.status_code, 422)

    @patch("app.produck_wikipedia.hosted_produck.configured", return_value=True)
    @patch("app.produck_wikipedia.hosted_produck._json")
    def test_wrong_route_rejected(self, send, configured):
        send.return_value = {"candidates": [{"method": "POST", "path": "/page/summary/{title}", "routeId": "wrong"}]}
        with self.assertRaises(HTTPException) as ctx:
            _summary("Python")
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertEqual(send.call_count, 1)

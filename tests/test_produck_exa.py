import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app.produck_exa import _search


class ExaTests(unittest.TestCase):
    @patch("app.produck_exa.hosted_produck.configured", return_value=True)
    @patch("app.produck_exa.hosted_produck._json")
    def test_allowlisted_results(self, send, configured):
        send.side_effect = [
            {"candidates": [{"method": "POST", "path": "/search", "routeId": "exa-search"}]},
            {"data": {"results": [
                {"url": "https://example.org/source", "title": "Source",
                 "summary": "Useful information", "api_key": "secret"},
                {"url": "http://unsafe.example/source", "title": "Unsafe"},
            ]}}
        ]
        result = _search("research question", 5)
        self.assertEqual(len(result["results"]), 1)
        self.assertNotIn("secret", str(result))
        self.assertEqual(send.call_args_list[1].args[1]["body"]["numResults"], 5)

    @patch("app.produck_exa.hosted_produck.configured", return_value=True)
    @patch("app.produck_exa.hosted_produck._json", return_value={
        "candidates": [{"method": "DELETE", "path": "/search", "routeId": "bad"}]
    })
    def test_wrong_method_never_executed(self, send, configured):
        with self.assertRaises(HTTPException) as ctx:
            _search("research question", 5)
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertEqual(send.call_count, 1)

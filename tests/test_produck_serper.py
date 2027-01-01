import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app.produck_serper import _search


class SerperTests(unittest.TestCase):
    def test_normalizes_and_redacts(self):
        with patch("app.produck_serper.hosted_produck.configured", return_value=True), \
             patch("app.produck_serper.hosted_produck._json", side_effect=[
                 {"candidates": [{"method": "POST", "path": "/search", "routeId": "search-id"}]},
                 {"data": {"organic": [
                     {"title": "Official docs", "link": "https://example.org/docs",
                      "snippet": "A summary", "secret": "TOKEN"},
                     {"title": "Unsafe", "link": "javascript:alert(1)"}
                 ], "secret": "TOKEN"}}
             ]) as send:
            result = _search("example documentation", 5)
        self.assertEqual(len(result["results"]), 1)
        self.assertEqual(result["results"][0]["url"], "https://example.org/docs")
        self.assertNotIn("TOKEN", str(result))
        self.assertEqual(send.call_args_list[1].args[1]["body"]["q"], "example documentation")

    def test_rejects_wrong_route(self):
        with patch("app.produck_serper.hosted_produck.configured", return_value=True), \
             patch("app.produck_serper.hosted_produck._json", return_value={
                 "candidates": [{"method": "DELETE", "path": "/search", "routeId": "bad"}]
             }):
            with self.assertRaises(HTTPException) as error:
                _search("example documentation", 5)
        self.assertEqual(error.exception.status_code, 503)

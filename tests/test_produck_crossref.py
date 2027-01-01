import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.produck_crossref import _search


class CrossrefTests(unittest.TestCase):
    @patch("app.produck_crossref.hosted_produck.configured", return_value=True)
    @patch("app.produck_crossref.hosted_produck._json")
    def test_safe_bibliography(self, send, configured):
        send.side_effect = [
            {"candidates": [{"method": "GET", "path": "/works", "routeId": "works-route"}]},
            {"data": {"message": {"items": [
                {"DOI": "10.1234/example", "title": ["Research title"],
                 "published": {"date-parts": [[2024, 5, 2]]}, "type": "journal-article",
                 "secret": "private"},
                {"DOI": "invalid doi"}
            ]}}}
        ]
        out = _search("research topic", 5)
        self.assertEqual(len(out["works"]), 1)
        self.assertEqual(out["works"][0]["year"], 2024)
        self.assertNotIn("private", str(out))
        self.assertEqual(send.call_args_list[1].args[1]["query_params"]["rows"], 5)

    @patch("app.produck_crossref.hosted_produck.configured", return_value=True)
    @patch("app.produck_crossref.hosted_produck._json", return_value={
        "candidates": [{"method": "DELETE", "path": "/works", "routeId": "unsafe"}]
    })
    def test_wrong_method_not_called(self, send, configured):
        with self.assertRaises(HTTPException) as ctx:
            _search("research topic", 5)
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertEqual(send.call_count, 1)

import unittest
from scripts.produck_smoke import check_routes, ROUTES


class SmokeCheckTests(unittest.TestCase):
    def test_exact_matches_only_and_no_execution(self):
        calls = []
        def send(endpoint, payload):
            calls.append((endpoint, payload))
            return {"candidates": [{"method": "DELETE", "path": payload["query"],
                                    "routeId": "wrong"},
                                   {"method": "POST", "path": "/search", "routeId": "good"}]}
        result = check_routes(send)
        self.assertTrue(result["serper"]["discovered"])
        self.assertFalse(result["github"]["discovered"])
        self.assertTrue(all(endpoint == "search" for endpoint, _ in calls))
        self.assertEqual(len(calls), sum(map(len, ROUTES.values())))

    def test_malformed_response_is_reported_without_leaking_exception(self):
        result = check_routes(lambda endpoint, payload: {"candidates": "invalid"})
        self.assertFalse(result["tavily"]["discovered"])
        self.assertTrue(result["tavily"]["lookup_errors"])

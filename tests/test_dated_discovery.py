import unittest
from datetime import date, timedelta
from unittest.mock import AsyncMock, patch

from app.discovery import FindRequest, find


def result(name, published=None):
    return {"url": f"https://example.org/{name}", "title": "Physics research " + name,
            "snippet": "A recent discussion of physics research.", "date": published}


class DatedDiscoveryTests(unittest.IsolatedAsyncioTestCase):
    async def search(self, rows):
        with patch("app.discovery.request", new_callable=AsyncMock) as provider:
            provider.return_value = rows
            answer = await find(FindRequest(query="Physics", role="security",
                                            freshness="month", limit=10))
            self.assertEqual(provider.await_args.kwargs["time_filter"], "month")
            return answer

    async def test_undated_fallback_keeps_window_unverified(self):
        response = await self.search([result("unknown"), result("old", str(date.today()-timedelta(days=90)))])
        self.assertEqual(len(response.results), 1)
        self.assertTrue(response.results[0].date_unverified)
        self.assertIsNone(response.results[0].date_hint)
        self.assertEqual(response.results[0].inspect.freshness, "any")
        self.assertEqual(response.date_filtered, 1)
        self.assertTrue(any("unverified" in w for w in response.warnings))

    async def test_known_date_matches_take_precedence(self):
        response = await self.search([result("unknown"), result("dated", str(date.today())),
                                      result("future", str(date.today()+timedelta(days=2)))])
        self.assertEqual(len(response.results), 1)
        self.assertFalse(response.results[0].date_unverified)
        self.assertEqual(response.results[0].inspect.freshness, "month")
        self.assertEqual(response.date_filtered, 1)

    async def test_out_of_window_results_not_used_as_fallback(self):
        response = await self.search([result("old", str(date.today()-timedelta(days=90)))])
        self.assertEqual(response.results, [])
        self.assertEqual(response.date_filtered, 1)

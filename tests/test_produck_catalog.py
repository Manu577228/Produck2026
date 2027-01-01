import unittest
from unittest.mock import patch

from fastapi import HTTPException
from app.produck_catalog import WORKFLOWS, catalog, normalize_catalog, discover_routes, route_details


class ProduckCatalogTests(unittest.IsolatedAsyncioTestCase):
    def test_normalizes_service_list_without_leaking_secrets(self):
        services = normalize_catalog({"services": [
            {"name": "Tavily", "slug": "tavily", "category": "Search",
             "routeCount": 12, "auth": ["apiKey"], "apiKey": "SECRET"},
            {"name": "Firecrawl", "slug": "firecrawl"},
            {"id": "ignored"},
        ]})
        self.assertEqual(len(services), 2)
        self.assertEqual(services[0]["route_count"], 12)
        self.assertNotIn("SECRET", str(services))
        self.assertNotIn("apiKey", services[0])
        self.assertEqual(len(WORKFLOWS), 12)

    def test_rejects_malformed_catalog(self):
        with self.assertRaises(HTTPException) as ctx:
            normalize_catalog({"services": "not a list"})
        self.assertEqual(ctx.exception.status_code, 502)

    async def test_requires_configuration(self):
        with patch("app.produck_catalog.hosted_produck.configured", return_value=False):
            with self.assertRaises(HTTPException) as ctx:
                await catalog()
        self.assertEqual(ctx.exception.status_code, 503)

    async def test_reads_live_catalog(self):
        with patch("app.produck_catalog.hosted_produck.configured", return_value=True), \
             patch("app.produck_catalog.hosted_produck._json", return_value={
                 "services": [{"name": "Tavily", "slug": "tavily"}]
             }) as fetch:
            result = await catalog()
        self.assertEqual(result["count"], 1)
        fetch.assert_called_once_with("services")

    async def test_discovery_does_not_execute_provider(self):
        with patch("app.produck_catalog.hosted_produck.configured", return_value=True), \
             patch("app.produck_catalog.hosted_produck._json", return_value={
                 "candidates": [{"routeId": "safe-route", "method": "POST",
                                 "path": "/search", "apiKey": "SECRET"}]
             }) as fetch:
            result = await discover_routes("tavily", "/search")
        self.assertEqual(result["count"], 1)
        self.assertNotIn("SECRET", str(result))
        fetch.assert_called_once_with("search", {"provider": "tavily", "query": "/search"})

    async def test_route_detail_excludes_sensitive_fields(self):
        with patch("app.produck_catalog.hosted_produck.configured", return_value=True), \
             patch("app.produck_catalog.hosted_produck._json", return_value={
                 "method": "POST", "path": "/search", "provider": "tavily",
                 "headers": {"Authorization": "SECRET"}
             }):
            result = await route_details("safe-route")
        self.assertNotIn("SECRET", str(result))
        with self.assertRaises(HTTPException):
            await route_details("../secrets")

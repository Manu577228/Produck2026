"""Opt-in, read-only Produck provider discovery smoke check.

Run: PRODUCK_API_KEY=... python -m scripts.produck_smoke
No provider routes are executed; no billable transcription or write operations.
"""
import json
import sys

from app import hosted_produck
from app.produck_catalog import normalize_catalog

ROUTES = {
    "tavily": (("POST", "/search"), ("POST", "/extract")),
    "firecrawl": (("POST", "/scrape"),),
    "github": (("GET", "/repos/{owner}/{repo}"),),
    "assemblyai": (("POST", "/v2/transcript"), ("GET", "/v2/transcript/{transcript_id}")),
    "serper": (("POST", "/search"),),
    "coingecko": (("GET", "/coins/{id}"), ("GET", "/api/v3/coins/{id}")),
}


def check_routes(send):
    """Return non-sensitive availability results; CoinGecko paths are alternatives."""
    report = {}
    for provider, requirements in ROUTES.items():
        found = []
        errors = []
        for method, path in requirements:
            try:
                data = send("search", {"provider": provider, "query": path})
                rows = data.get("candidates", [])
                if not isinstance(rows, list):
                    raise ValueError("invalid candidates")
                available = any(isinstance(row, dict)
                                and row.get("method") == method
                                and row.get("path") == path
                                and isinstance(row.get("routeId"), str)
                                and bool(row["routeId"]) for row in rows)
                if available:
                    found.append(path)
            except Exception:
                errors.append(path)
        expected = len(requirements) if provider != "coingecko" else 1
        report[provider] = {
            "discovered": len(found) >= expected,
            "matching_paths": found,
            "lookup_errors": errors,
            "execution_verified": False,
        }
    return report


def main():
    if not hosted_produck.configured():
        print("PRODUCK_API_KEY is not configured.", file=sys.stderr)
        return 2
    try:
        services = normalize_catalog(hosted_produck._json("services"))
        catalog = {str(row["name"]).casefold() for row in services} | {
            str(row["slug"]).casefold() for row in services
        }
        report = check_routes(hosted_produck._json)
        for name, status in report.items():
            status["catalog_listed"] = name in catalog
        print(json.dumps({"mode": "read_only_route_discovery", "providers": report},
                         indent=2, sort_keys=True))
        return 0 if all(row["discovered"] for row in report.values()) else 1
    except Exception:
        print("Produck catalog lookup failed; check credentials and connectivity.",
              file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

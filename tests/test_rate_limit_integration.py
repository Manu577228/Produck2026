"""Verify rate-limit middleware integration with FastAPI."""

import os
import subprocess
import sys
import unittest


class RateLimitIntegrationTests(unittest.TestCase):
    def test_enabled_rate_limit(self):
        env = os.environ.copy()
        env["APP_ENV"] = "development"
        env["EVIDENCE_API_KEY"] = ""
        env["RATE_LIMIT_ENABLED"] = "true"
        env["RATE_LIMIT_REQUESTS"] = "2"
        env["RATE_LIMIT_WINDOW_SECONDS"] = "60"

        script = """
from fastapi.testclient import TestClient
from app.main import app

with TestClient(app) as client:
    client.post("/v1/session")
    responses = [client.get("/v1/produck/status") for _ in range(3)]
    assert [r.status_code for r in responses] == [200, 429, 429]
    assert responses[2].headers.get("Retry-After") == "60"
    assert client.get("/health").status_code == 200
"""

        result = subprocess.run(
            [sys.executable, "-c", script],
            env=env,
            capture_output=True,
            text=True,
            timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()

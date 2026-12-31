import json
import os
import unittest
import urllib.error
import urllib.request
import http.cookiejar


BASE = os.environ.get(
    "PROOFLINE_TEST_URL",
    "http://127.0.0.1:8000",
).rstrip("/")


_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

def request(method, path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()

    req = urllib.request.Request(
        BASE + path,
        data=data,
        headers={"Content-Type": "application/json"},
        method=method,
    )

    if path != "/v1/session":
        _opener.open(urllib.request.Request(BASE + "/v1/session", method="POST"), timeout=15).close()
    try:
        with _opener.open(req, timeout=15) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


class ApiSmokeTests(unittest.TestCase):

    def test_health(self):
        status, body = request("GET", "/health")

        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "ok")
        self.assertEqual(
            body["service"],
            "proofline-evidence-api",
        )

    def test_source_listing(self):
        status, body = request("GET", "/v1/sources?limit=1")

        self.assertEqual(status, 200)
        self.assertIsInstance(body, list)

    def test_invalid_answer_request(self):
        status, body = request(
            "POST",
            "/v1/answer",
            {"question": "x", "limit": 5},
        )

        self.assertEqual(status, 422)
        self.assertIn("detail", body)

    def test_invalid_source_limit(self):
        status, body = request(
            "GET",
            "/v1/sources?limit=0",
        )

        self.assertEqual(status, 422)
        self.assertIn("detail", body)

    def test_connector_status_contract(self):
        status, body = request("GET", "/v1/produck/status")

        self.assertEqual(status, 200)
        self.assertIsInstance(body["connected"], bool)


if __name__ == "__main__":
    unittest.main()

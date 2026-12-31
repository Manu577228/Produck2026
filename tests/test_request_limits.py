"""Integration tests for HTTP request-body limits."""

import http.client
import urllib.request
import http.cookiejar
import json
import unittest
from urllib.parse import urlsplit

from test_api_smoke import BASE


class RequestLimitTests(unittest.TestCase):
    def test_oversized_content_length_returns_413(self):
        target = urlsplit(BASE)
        connection = http.client.HTTPConnection(
            target.hostname,
            target.port or 80,
            timeout=15,
        )

        jar = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        opener.open(urllib.request.Request(BASE + "/v1/session", method="POST"), timeout=15).close()
        cookie = "; ".join(c.name + "=" + c.value for c in jar)
        try:
            connection.putrequest("POST", "/v1/answer")
            connection.putheader("Content-Type", "application/json")
            connection.putheader("Cookie", cookie)
            connection.putheader("Content-Length", 2 * 1024 * 1024 + 1)
            connection.endheaders()

            response = connection.getresponse()
            body = json.loads(response.read())

            self.assertEqual(response.status, 413)
            self.assertIn("detail", body)
        finally:
            connection.close()


if __name__ == "__main__":
    unittest.main()

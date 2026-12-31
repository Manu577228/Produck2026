import json
import os
import unittest
import urllib.error
import urllib.request
import http.cookiejar
from uuid import uuid4


BASE = os.environ.get(
    "PROOFLINE_TEST_URL",
    "http://127.0.0.1:8000",
).rstrip("/")


_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

def api(method, path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()

    req = urllib.request.Request(
        BASE + path,
        data=data,
        headers={"Content-Type": "application/json"},
        method=method,
    )

    _opener.open(urllib.request.Request(BASE + '/v1/session', method='POST'), timeout=20).close()
    try:
        with _opener.open(req, timeout=20) as response:
            body = (
                json.load(response)
                if response.status != 204
                else None
            )
            return response.status, body

    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


class EvidenceIntegrationTests(unittest.TestCase):

    def test_unknown_citation_returns_404(self):
        status, body = api(
            "POST",
            "/v1/open",
            {
                "url": "https://example.com/nonexistent",
                "slice_id": "ev-0000000000000000",
            },
        )

        self.assertEqual(status, 404)
        self.assertIn("detail", body)

    def test_invalid_citation_format_returns_422(self):
        status, body = api(
            "POST",
            "/v1/open",
            {
                "url": "https://example.com/nonexistent",
                "slice_id": "fake-citation",
            },
        )

        self.assertEqual(status, 422)
        self.assertIn("detail", body)

    def test_missing_source_delete_returns_404(self):
        status, body = api(
            "DELETE",
            "/v1/sources/nonexistent-integration-source",
        )

        self.assertEqual(status, 404)
        self.assertIn("detail", body)

    def test_source_answer_open_and_cleanup(self):
        unique = uuid4().hex
        url = f"https://example.com/proofline-integration/{unique}"

        content = (
            "Proofline stores exact source passages in PostgreSQL. "
            "Each citation contains character offsets into the "
            "saved source text. "
            "The open endpoint verifies the original passage."
        )

        source_id = None

        try:
            status, source = api(
                "POST",
                "/v1/sources",
                {
                    "url": url,
                    "title": "Proofline integration test",
                    "content": content,
                },
            )

            self.assertEqual(status, 201, source)
            source_id = source["id"]

            status, answer = api(
                "POST",
                "/v1/answer",
                {
                    "question": "Proofline exact source passages PostgreSQL",
                    "source_ids": [source_id],
                    "limit": 5,
                },
            )

            self.assertEqual(status, 200, answer)
            self.assertEqual(
                answer["check"]["decision"],
                "review",
            )
            self.assertGreater(len(answer["evidence"]), 0)

            evidence = answer["evidence"][0]

            status, opened = api(
                "POST",
                "/v1/open",
                {
                    "url": evidence["url"],
                    "slice_id": evidence["citation_id"],
                },
            )

            self.assertEqual(status, 200, opened)
            self.assertTrue(opened["matches_saved_text"])
            self.assertEqual(
                opened["passage"],
                evidence["passage"],
            )

            self.assertEqual(
                content[
                    opened["start_char"]:opened["end_char"]
                ],
                opened["passage"],
            )
            # A genuine citation must not verify against another URL.
            status, wrong_url = api(
                "POST",
                "/v1/open",
                {
                    "url": "https://example.com/wrong-source",
                    "slice_id": evidence["citation_id"],
                },
            )

            self.assertEqual(status, 404)
            self.assertIn("detail", wrong_url)


        finally:
            if source_id:
                status, _ = api(
                    "DELETE",
                    f"/v1/sources/{source_id}",
                )
                self.assertEqual(status, 204)


if __name__ == "__main__":
    unittest.main()

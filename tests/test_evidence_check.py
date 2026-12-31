import unittest
from types import SimpleNamespace

from app.evidence_check import select_evidence


def passage(text, source="source-1"):
    return SimpleNamespace(
        passage=text,
        source_id=source,
        match_role="candidate",
    )


class EvidenceCheckTests(unittest.TestCase):

    def test_strong_match_requires_review(self):
        items = [
            passage(
                "FastAPI validates request body data using "
                "Pydantic models."
            )
        ]
        selected, check = select_evidence(
            "FastAPI request body validation",
            items,
            5,
        )
        self.assertEqual(check.decision, "review")
        self.assertEqual(len(selected), 1)

    def test_navigation_words_do_not_block_evidence(self):
        items = [
            passage(
                "FastAPI validates request body data "
                "using Pydantic models."
            )
        ]

        selected, check = select_evidence(
            "FastAPI request body validation documentation",
            items,
            5,
        )

        self.assertEqual(check.decision, "review")
        self.assertEqual(len(selected), 1)

    def test_short_fact_is_kept(self):
        fact = passage("Redis supports TLS.")
        selected, check = select_evidence("Redis supports TLS", [fact], 5)
        self.assertEqual(check.decision, "review")
        self.assertEqual(selected, [fact])

    def test_standalone_markdown_navigation_is_skipped(self):
        for link in (
            "[Redis TLS](https://example.org/tls)",
            "- [Redis TLS](https://example.org/tls) · checked yesterday",
            "1. [Redis TLS](http://example.org/tls)",
        ):
            with self.subTest(link=link):
                selected, check = select_evidence("Redis TLS", [passage(link)], 5)
                self.assertEqual(selected, [])
                self.assertEqual(check.decision, "insufficient_evidence")
                self.assertEqual(check.matched_terms, [])

    def test_faq_heading_is_skipped_but_answer_is_kept(self):
        question = "Does Redis support TLS?"
        heading = passage(question)
        answer = passage(question + "\nYes, Redis supports TLS.")
        selected, check = select_evidence(question, [heading, answer], 5)
        self.assertEqual(check.decision, "review")
        self.assertEqual(selected, [answer])

    def test_version_requires_an_exact_token(self):
        query = "Python release 3.1"
        exact = passage("Python release 3.1.")
        for version in ("3.10", "3.1.2", "13.1"):
            with self.subTest(version=version):
                other = passage(f"Python release {version}.")
                selected, check = select_evidence(query, [other], 5)
                self.assertEqual(selected, [])
                self.assertEqual(check.decision, "insufficient_evidence")
                self.assertEqual(check.missing_literals, ["3.1"])

                selected, check = select_evidence(query, [other, exact], 5)
                self.assertEqual(selected, [exact])
                self.assertEqual(check.decision, "review")
                self.assertEqual(check.missing_literals, [])

    def test_unrelated_text_is_rejected(self):
        items = [
            passage("PostgreSQL stores relational data.")
        ]
        selected, check = select_evidence(
            "FastAPI request body validation",
            items,
            5,
        )
        self.assertEqual(check.decision, "insufficient_evidence")
        self.assertEqual(selected, [])

    def test_missing_number_is_rejected(self):
        items = [
            passage("The service supports 100 requests per minute.")
        ]
        selected, check = select_evidence(
            "Does the service support 500 requests per minute?",
            items,
            5,
        )
        self.assertEqual(check.decision, "insufficient_evidence")
        self.assertEqual(selected, [])

    def test_missing_exact_phrase_is_rejected(self):
        items = [
            passage("The system stores evidence with citations.")
        ]
        selected, check = select_evidence(
            'Does the system support "cryptographic verification"?',
            items,
            5,
        )
        self.assertEqual(check.decision, "insufficient_evidence")
        self.assertEqual(selected, [])


if __name__ == "__main__":
    unittest.main()

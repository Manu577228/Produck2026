import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.evidence_ai import build_answer, Claim, GeneratedAnswer


def report(decision="no_match", evidence=()):
    return SimpleNamespace(question="How do passkeys work?",
                           check=SimpleNamespace(decision=decision), evidence=evidence)


class UnverifiedResearchTests(unittest.TestCase):
    def test_empty_report_generates_general_answer(self):
        with patch("app.evidence_ai.generate_answer", return_value="Passkeys use public-key cryptography.") as generate:
            answer = build_answer(report(), None, None)
        generate.assert_called_once_with("How do passkeys work?")
        self.assertEqual(answer["status"], "general_answer")
        self.assertEqual(answer["citations_checked"], 0)
        self.assertEqual(answer["claims"], [])
        self.assertIn("Unverified", answer["message"])
        self.assertIn("cryptography", answer["answer"])

    def test_provider_failure_remains_unavailable(self):
        with patch("app.evidence_ai.generate_answer", side_effect=OSError):
            answer = build_answer(report(), None, None)
        self.assertEqual(answer["status"], "unavailable")
        self.assertNotIn("answer", answer)

    def test_checked_citations_still_use_exact_text(self):
        quote = "Passkeys use public-key cryptography."
        item = SimpleNamespace(match_role="candidate", passage=quote, url="https://example.com/",
                               citation_id="ev-test", source_id="source", title="Example")
        generated = GeneratedAnswer(claims=[Claim(text="Uses key pairs", source=1, quote=quote)])
        with patch("app.evidence_ai.generate_from_evidence", return_value=generated),              patch("app.evidence_ai.generate_answer") as general:
            answer = build_answer(report("review", [item]),
                                  lambda x: {"matches_saved_text": True, "passage": quote},
                                  lambda **kw: kw)
        general.assert_not_called()
        self.assertEqual(answer["status"], "ready")
        self.assertEqual(answer["citations_checked"], 1)
        self.assertEqual(answer["claims"][0]["quote"], quote)

    def test_mismatched_citations_never_get_verified(self):
        item = SimpleNamespace(match_role="candidate", passage="Passkeys use public-key cryptography.")
        generated = GeneratedAnswer(claims=[Claim(text="False", source=1, quote="A made up quotation")])
        with patch("app.evidence_ai.generate_from_evidence", return_value=generated):
            answer = build_answer(report("review", [item]), None, None)
        self.assertEqual(answer["status"], "citation_mismatch")
        self.assertEqual(answer["citations_checked"], 0)
        self.assertFalse(answer["claims"])

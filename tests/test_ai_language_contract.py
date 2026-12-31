import io
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.ai_service import generate_answer
from app.evidence_ai import generate_from_evidence


def ollama_response(response):
    return io.BytesIO(json.dumps({"response": response}).encode("utf-8"))


class EnglishLanguageContractTests(unittest.TestCase):
    def test_general_answer_instructs_english_regardless_of_question_language(self):
        with patch("app.ai_service.urlopen", return_value=ollama_response("An English answer.")) as send:
            self.assertEqual(generate_answer("¿Qué es la fotosíntesis?"), "An English answer.")
        payload = json.loads(send.call_args.args[0].data)
        self.assertIn("English", payload["system"])
        self.assertIn("regardless of the language", payload["system"])

    def test_evidence_prompt_preserves_original_language_quote(self):
        quotation = "La fotosíntesis convierte energía solar en energía química."
        model_response = json.dumps({"claims": [{
            "text": "Photosynthesis converts solar energy into chemical energy.",
            "source": 1,
            "quote": quotation,
        }]})
        with patch("app.ai_service.urlopen", return_value=ollama_response(model_response)) as send:
            result = generate_from_evidence("¿Qué hace la fotosíntesis?", [SimpleNamespace(passage=quotation)])
        payload = json.loads(send.call_args.args[0].data)
        self.assertIn("Every summary and claim explanation must be in English", payload["system"])
        self.assertIn("Never translate or paraphrase the quote field", payload["system"])
        self.assertEqual(json.loads(payload["prompt"])["sources"][0]["passage"], quotation)
        self.assertEqual(result.claims[0].quote, quotation)


if __name__ == "__main__":
    unittest.main()

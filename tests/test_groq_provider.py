import io
import json
import unittest
from unittest.mock import patch

from app.ai_service import generate_answer


class GroqProviderTests(unittest.TestCase):
    def test_gpt_oss_uses_current_model_and_bounded_reasoning_budget(self):
        response = io.BytesIO(json.dumps({"choices": [{"message": {"content": "A real-looking answer.", "reasoning": "not returned"}}]}).encode())
        with patch("app.ai_service.PROVIDER", "groq"), patch("app.ai_service.MODEL_NAME", "openai/gpt-oss-20b"), patch.dict("os.environ", {"GROQ_API_KEY": "test-only"}), patch("app.ai_service.urlopen", return_value=response) as send:
            self.assertEqual(generate_answer("How do passkeys work?"), "A real-looking answer.")
        payload = json.loads(send.call_args.args[0].data)
        self.assertEqual(payload["reasoning_effort"], "low")
        self.assertEqual(payload["max_completion_tokens"], 950)
        self.assertNotIn("max_tokens", payload)

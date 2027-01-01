import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app.produck_assemblyai import _public_audio_url, _route, submit_transcript, transcript_status, TranscriptionRequest


class AssemblyAITests(unittest.IsolatedAsyncioTestCase):
    def test_rejects_private_hosts(self):
        for url in ("http://example.com/a.mp3", "https://127.0.0.1/a.mp3",
                    "https://localhost/a.mp3", "https://user:pass@example.com/a.mp3"):
            with self.assertRaises(HTTPException):
                _public_audio_url(url)

    def test_route_exact_match(self):
        with patch("app.produck_assemblyai.hosted_produck._json", return_value={
            "candidates": [{"method": "DELETE", "path": "/v2/transcript", "routeId": "bad"},
                           {"method": "POST", "path": "/v2/transcript", "routeId": "good"}]
        }):
            self.assertEqual(_route("POST", "/v2/transcript"), "good")

    async def test_submit_transcript(self):
        with patch("app.produck_assemblyai.hosted_produck.configured", return_value=True), \
             patch("app.produck_assemblyai._public_audio_url", return_value="https://example.com/a.mp3"), \
             patch("app.produck_assemblyai._receipt", return_value="signed-receipt"), \
             patch("app.produck_assemblyai.hosted_produck._json", side_effect=[
                 {"candidates": [{"method": "POST", "path": "/v2/transcript", "routeId": "submit"}]},
                 {"data": {"id": "abc-123", "status": "queued", "api_key": "SECRET"}}
             ]) as send:
            response = await submit_transcript(TranscriptionRequest(audio_url="https://example.com/a.mp3"))
        self.assertEqual(response["id"], "abc-123")
        self.assertNotIn("SECRET", str(response))
        self.assertEqual(send.call_args_list[1].args[1]["body"]["audio_url"], "https://example.com/a.mp3")

    async def test_status_redacts_extras(self):
        with patch("app.produck_assemblyai.hosted_produck.configured", return_value=True), \
             patch("app.produck_assemblyai.hosted_produck._json", side_effect=[
                 {"candidates": [{"method": "GET", "path": "/v2/transcript/{transcript_id}", "routeId": "get"}]},
                 {"id": "abc", "status": "completed", "text": "hello", "api_key": "SECRET"}
             ]):
            result = await transcript_status("abc")
        self.assertEqual(result["text"], "hello")
        self.assertNotIn("SECRET", str(result))

    def test_receipt_is_owner_bound_and_expires(self):
        import os
        from app.produck_assemblyai import _receipt, _verify_receipt
        with patch.dict(os.environ, {"PRODUCK_API_KEY": "test-secret"}), \\
             patch("app.produck_assemblyai.guest_owner", return_value="guest-1"):
            receipt = _receipt("abc", "https://example.com/audio.mp3")
            self.assertEqual(_verify_receipt(receipt, "abc"), "https://example.com/audio.mp3")
            with self.assertRaises(HTTPException):
                _verify_receipt(receipt, "different")
        with patch.dict(os.environ, {"PRODUCK_API_KEY": "test-secret"}), \\
             patch("app.produck_assemblyai.guest_owner", return_value="guest-2"):
            with self.assertRaises(HTTPException):
                _verify_receipt(receipt, "abc")

import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app import produck_media as media


class MediaTests(unittest.TestCase):
    def test_no_unconfirmed_calls(self):
        with patch.object(media, "_execute") as send:
            with self.assertRaises(HTTPException):
                media.speech(media.Speech(text="Hello world"))
            with self.assertRaises(HTTPException):
                media.video_transcript(media.Video(video_id="abcdefghijk"))
            send.assert_not_called()

    @patch.object(media, "_execute")
    def test_item_identity(self, send):
        send.return_value = {"data": {"id": 8863, "title": "Story"}}
        self.assertEqual(media.discussion(8863)["results"][0]["title"], "Story")
        with self.assertRaises(HTTPException):
            media.discussion(8864)

    @patch.object(media, "_execute")
    def test_reader_identity(self, send):
        send.return_value = {"data": {"url": "https://example.org/a", "content": "Body"}}
        self.assertEqual(media.read_page("https://example.org/a"), "Body")
        with self.assertRaises(HTTPException):
            media.read_page("https://example.org/b")

    @patch.object(media, "_execute")
    def test_captions_and_audio(self, send):
        send.return_value = {"data": {"content": [{"text": "Hello"}]}}
        result = media.video_transcript(media.Video(video_id="abcdefghijk", consent=True))
        self.assertEqual(result["content"], "Hello")
        self.assertEqual(send.call_args.kwargs["query_params"]["mode"], "native")
        send.return_value = {"body": "invalid"}
        with self.assertRaises(HTTPException):
            media.speech(media.Speech(text="Hello", consent=True))
        send.return_value = b"ID3" + bytes(200)
        self.assertEqual(media.speech(media.Speech(text="Hello", consent=True)).media_type, "audio/mpeg")

    @patch.object(media.hosted, "_json")
    def test_jina_discovery_by_operation(self, send):
        send.side_effect = [{"candidates": [{"method":"POST", "path":"/", "routeId":"jina:post:/"}]},
                            {"url":"https://example.org", "content":"Text"}]
        self.assertEqual(media.read_page("https://example.org"), "Text")
        self.assertEqual(send.call_args_list[0].args[1]["query"], "read URL")

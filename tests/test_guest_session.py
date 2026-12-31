"""Guest cookie integrity and expiration checks."""
import time
import unittest
from unittest.mock import patch

from app.guest_session import _decode, _sign


class GuestSessionTests(unittest.TestCase):
    def test_valid_signed_cookie(self):
        sid = "A" * 43
        expiry = str(int(time.time()) + 300)
        payload = f"{sid}.{expiry}"
        self.assertEqual(_decode(f"{payload}.{_sign(payload)}"), sid)

    def test_tampered_cookie_rejected(self):
        sid = "A" * 43
        expiry = str(int(time.time()) + 300)
        payload = f"{sid}.{expiry}"
        self.assertIsNone(_decode(f"{'B' * 43}.{expiry}.{_sign(payload)}"))

    def test_expired_cookie_rejected(self):
        sid = "A" * 43
        expiry = str(int(time.time()) - 1)
        payload = f"{sid}.{expiry}"
        self.assertIsNone(_decode(f"{payload}.{_sign(payload)}"))

    def test_invalid_cookie_rejected(self):
        self.assertIsNone(_decode("bad"))


if __name__ == "__main__":
    unittest.main()

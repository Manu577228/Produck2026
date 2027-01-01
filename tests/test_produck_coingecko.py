import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app.produck_coingecko import _coin_details


class CoinGeckoTests(unittest.TestCase):
    def test_rejects_invalid_id(self):
        with self.assertRaises(HTTPException) as error:
            _coin_details("../secret")
        self.assertEqual(error.exception.status_code, 422)

    def test_returns_allowlisted_market_data(self):
        with patch("app.produck_coingecko.hosted_produck.configured", return_value=True), \
             patch("app.produck_coingecko.hosted_produck._json", side_effect=[
                 {"candidates": [{"method": "GET", "path": "/coins/{id}", "routeId": "coin-get"}]},
                 {"data": {"id": "bitcoin", "name": "Bitcoin", "symbol": "btc",
                           "market_data": {"current_price": {"usd": 123.45},
                                           "last_updated": "2027-01-01T00:00:00Z"},
                           "api_key": "SECRET"}}
             ]) as send:
            result = _coin_details("bitcoin")
        self.assertEqual(result["usd_price"], 123.45)
        self.assertNotIn("SECRET", str(result))
        self.assertEqual(send.call_args_list[1].args[1]["path_params"], {"id": "bitcoin"})

    def test_rejects_wrong_coin_identity(self):
        with patch("app.produck_coingecko.hosted_produck.configured", return_value=True), \
             patch("app.produck_coingecko.hosted_produck._json", side_effect=[
                 {"candidates": [{"method": "GET", "path": "/coins/{id}", "routeId": "r"}]},
                 {"id": "ethereum"}
             ]):
            with self.assertRaises(HTTPException) as error:
                _coin_details("bitcoin")
        self.assertEqual(error.exception.status_code, 502)

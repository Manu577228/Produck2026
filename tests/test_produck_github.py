import unittest
from unittest.mock import patch
from fastapi import HTTPException
from app.produck_github import github_repository


class ProduckGithubTests(unittest.IsolatedAsyncioTestCase):
    async def test_rejects_invalid_identifiers_before_provider_call(self):
        with patch("app.produck_github.hosted_produck._json") as send:
            with self.assertRaises(HTTPException) as ctx:
                await github_repository("owner", "..")
            self.assertEqual(ctx.exception.status_code, 422)
            send.assert_not_called()

    async def test_calls_exact_documented_route_and_redacts_data(self):
        with patch("app.produck_github.hosted_produck.configured", return_value=True), \
             patch("app.produck_github.hosted_produck._json", side_effect=[
                 {"candidates": [{"method": "GET", "path": "/repos/{owner}/{repo}",
                                  "routeId": "github-get"}]},
                 {"data": {"full_name": "octocat/Hello-World", "html_url": "https://github.com/octocat/Hello-World",
                           "token": "SECRET", "default_branch": "main"}}
             ]) as send:
            result = await github_repository("octocat", "Hello-World")
        self.assertEqual(result["full_name"], "octocat/Hello-World")
        self.assertNotIn("SECRET", str(result))
        self.assertEqual(send.call_args_list[1].args[1]["path_params"],
                         {"owner": "octocat", "repo": "Hello-World"})

    async def test_rejects_mismatched_repository(self):
        with patch("app.produck_github.hosted_produck.configured", return_value=True), \
             patch("app.produck_github.hosted_produck._json", side_effect=[
                 {"candidates": [{"method": "GET", "path": "/repos/{owner}/{repo}", "routeId": "r"}]},
                 {"full_name": "other/repo"}
             ]):
            with self.assertRaises(HTTPException) as ctx:
                await github_repository("octocat", "Hello-World")
        self.assertEqual(ctx.exception.status_code, 502)

    async def test_nested_response_wrapper(self):
        with patch("app.produck_github.hosted_produck.configured", return_value=True), patch(
            "app.produck_github.hosted_produck._json", side_effect=[
                {"candidates": [{"method": "GET", "path": "/repos/{owner}/{repo}", "routeId": "r"}]},
                {"response": {"body": {"full_name": "octocat/Hello-World"}}}
            ]
        ):
            result = await github_repository("octocat", "Hello-World")
        self.assertEqual(result["full_name"], "octocat/Hello-World")

    async def test_upstream_error_redacted(self):
        with patch("app.produck_github.hosted_produck.configured", return_value=True), patch(
            "app.produck_github.hosted_produck._json", side_effect=[
                {"candidates": [{"method": "GET", "path": "/repos/{owner}/{repo}", "routeId": "r"}]},
                {"data": {"error": "SECRET"}}
            ]
        ):
            with self.assertRaises(HTTPException) as ctx:
                await github_repository("octocat", "Hello-World")
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertNotIn("SECRET", str(ctx.exception.detail))

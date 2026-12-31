"""Cloud Groq inference with local Ollama fallback; no credentials in source."""
import json
import os
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import logging
import ssl
import socket

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://ollama:11434")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
PROVIDER = os.getenv("AI_PROVIDER", "groq" if os.getenv("GROQ_API_KEY") else "ollama").lower()
MODEL_NAME = (os.getenv("GROQ_MODEL", "openai/gpt-oss-20b") if PROVIDER == "groq"
              else os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b"))


class ProviderError(ValueError):
    """Safe diagnostic text, never the raw upstream body or credentials."""


def _request_json(url, payload, headers):
    req = Request(url, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                  headers=headers, method="POST")
    try:
        with urlopen(req, timeout=25) as response:
            return json.load(response)
    except HTTPError as error:
        code = error.code
        safe = {
            400: "The provider rejected the request or configured model.",
            401: "The provider rejected its API key. Check the backend credential.",
            403: "The provider denied access to the configured model or account.",
            404: "The configured model or provider endpoint was not found.",
            429: "The provider rate limit or free quota was reached. Retry later.",
        }.get(code, "The AI provider returned an error.")
        if code == 403:
            # Classify upstream diagnostics without echoing the raw body,
            # error string, headers, request, or credential.
            try:
                body = error.read(8192).decode("utf-8", "replace").lower()
            except OSError:
                body = ""
            if "cloudflare" in body or "<html" in body or "<!doctype html" in body:
                safe = "The provider's upstream gateway rejected the request."
            elif "model_permission" in body or ("model" in body and ("not allowed" in body or "permission" in body)):
                safe = "The configured API key is not permitted to use this model."
            elif "country" in body or "region" in body or "geograph" in body:
                safe = "The provider rejected requests from this region."
            elif "api key" in body or "api_key" in body:
                safe = "The provider denied access for the configured API key."
            elif "organization" in body or "project" in body:
                safe = "The provider denied access for the configured organization or project."
        logging.getLogger(__name__).warning("AI provider %s HTTP %s", PROVIDER, code)
        raise ProviderError(f"{safe} ({PROVIDER} HTTP {code})") from None
    except (URLError, TimeoutError, OSError) as error:
        reason = getattr(error, "reason", error)
        if isinstance(reason, ssl.SSLError):
            detail = "TLS certificate validation failed."
        elif isinstance(reason, socket.gaierror):
            detail = "Provider DNS lookup failed."
        elif isinstance(reason, TimeoutError):
            detail = "Provider connection timed out."
        else:
            detail = "Provider connection failed."
        logging.getLogger(__name__).warning("AI provider %s network error type %s", PROVIDER, type(reason).__name__)
        raise ProviderError(f"{detail} ({PROVIDER})") from None


def generate_completion(system: str, prompt: str, *, structured: bool = False,
                        max_tokens: int = 600, temperature: float = 0) -> str:
    if PROVIDER == "groq":
        key = os.getenv("GROQ_API_KEY", "").strip()
        if not key:
            raise ProviderError("GROQ_API_KEY is missing on the backend.")
        payload = {"model": MODEL_NAME, "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt}],
            "temperature": temperature, "max_completion_tokens": max_tokens}
        if MODEL_NAME in ("openai/gpt-oss-20b", "openai/gpt-oss-120b"):
            payload["reasoning_effort"] = "low"
            # Reasoning tokens share the completion allowance. Keep a bounded
            # additional budget so the user-visible response is not empty.
            payload["max_completion_tokens"] = max_tokens + 600
        if structured:
            payload["response_format"] = {"type": "json_object"}
        data = _request_json(GROQ_URL, payload,
                             {"Content-Type": "application/json", "Accept": "application/json",
                              "User-Agent": "Proofline/1.0",
                              "Authorization": f"Bearer {key}"})
        result = data["choices"][0]["message"]["content"]
    elif PROVIDER == "ollama":
        payload = {"model": MODEL_NAME, "system": system, "prompt": prompt,
                   "stream": False, "options": {"temperature": temperature,
                   "num_predict": max_tokens, "num_ctx": 4096}, "keep_alive": "2m"}
        if structured:
            payload["format"] = "json"
        data = _request_json(f"{OLLAMA_URL}/api/generate", payload,
                             {"Content-Type": "application/json"})
        result = data.get("response")
    else:
        raise ValueError("Unsupported AI_PROVIDER.")
    if not isinstance(result, str) or not result.strip():
        raise ValueError("AI returned an empty response.")
    return result.strip()


def generate_answer(question: str) -> str:
    return generate_completion(
        "You are Proofline, a research assistant. Respond in clear, simple English regardless of the language of the question. "
        "Explain with short examples, acknowledge uncertainty, and do not invent citations. "
        "Use clean Markdown: concise headings, real numbered lists (1, 2, 3), and nested bullets only when helpful. "
        "Do not escape Markdown formatting characters or emit HTML entities. "
        "Avoid sweeping claims: traditional databases can support vector search, and vector search is not always faster. "
        "Distinguish vector database products from ANN indexing libraries, and say when details vary by implementation. "
        "Never imply that facts were source-verified when no citations were checked.",
        question, max_tokens=350, temperature=0.2)

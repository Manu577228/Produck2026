"""Explainable candidate ranking for the Proofline search API."""

from datetime import date
import re
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


# Each entry is (topic aliases, exact HTTPS host, documentation path prefix).
# Keep this list explicit. A lookalike host or a title saying "official" earns no points.
DOCS = (
    ({"fastapi"}, "fastapi.tiangolo.com", "/"),
    ({"pydantic"}, "pydantic.dev", "/docs/"),
    ({"pydantic"}, "docs.pydantic.dev", "/"),
    ({"postgres", "postgresql"}, "www.postgresql.org", "/docs/"),
    ({"docker"}, "docs.docker.com", "/"),
    ({"python"}, "docs.python.org", "/"),
    ({"react", "reactjs"}, "react.dev", "/"),
)

ROLE_TERMS = {
    "general": set(),
    "engineering": {"api", "docs", "documentation", "reference", "sdk", "github", "tutorial"},
    "security": {"advisory", "cve", "security", "vulnerability", "patch", "mitigation"},
    "sales": {"pricing", "customers", "plans", "enterprise", "case study", "cost"},
}
STOP = set("a an and are as at be by can do does did for from how i in is it my of on or "
           "should that the this to was what when where which who why with you your".split())
PROMO = (
    ("affiliate language", re.compile(r"\b(?:affiliate links?|earn (?:a (?:small )?)?commission)\b")),
    ("sales pressure", re.compile(r"\b(?:buy now|limited time offer|claim your discount|use code)\b")),
    ("clickbait", re.compile(r"\b(?:you won't believe|one weird trick|shocking truth|secret hack)\b")),
)


def words(text):
    return re.findall(r"[^\W_]+", text.casefold())


def doc_map(query):
    terms = set(words(query))
    return {host: path for aliases, host, path in DOCS if aliases & terms}


def url_key(url):
    """Only deduplicate by this key. Keep the provider's exact URL for inspection."""
    parts = urlsplit(str(url))
    args = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
            if not k.lower().startswith("utm_") and k.lower() not in {"fbclid", "gclid"}]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(args), ""))


def documentation_host(url, docs):
    host = (url.host or "").lower().rstrip(".")
    prefix = docs.get(host)
    if (prefix and url.scheme == "https" and url.port in (None, 443)
            and ((url.path or "/") + "/").startswith(prefix)):
        return host
    return None


def normalize(token):
    if token in {"validation", "validating", "validates", "validated"}:
        return "validate"
    if token.endswith("ies") and len(token) > 4:
        return token[:-3] + "y"
    if token.endswith("s") and len(token) > 4 and not token.endswith(("ss", "us")):
        return token[:-1]
    return token


def score_page(query, role, title, snippet, url, doc_host, position, hint, today: date):
    """Compute ordering points. They do not measure truth or citation support."""
    terms = {normalize(t) for t in words(query) if t not in STOP}
    combined = f"{title} {snippet}".casefold()
    text_tokens = words(combined)
    found = {normalize(t) for t in text_tokens}
    matched = sorted(terms & found)
    coverage = len(matched) / max(1, len(terms))
    # Mentioning only the project name is weak evidence for a multi-term question.
    aliases = {alias for names, host, _ in DOCS if host == doc_host for alias in names}
    specific = terms - aliases
    relevant_docs = bool(doc_host and matched and (not specific or specific & found))
    role_text = " " + " ".join(text_tokens + words(url.path or "")) + " "
    hits = sorted(t for t in ROLE_TERMS[role] if f" {t} " in role_text)
    flags = [label for label, pattern in PROMO if pattern.search(combined)]
    title_terms = [w for w in words(title) if w not in STOP and len(w) >= 3]
    if any(title_terms.count(t) >= 3 for t in set(title_terms)):
        flags.append("repeated title terms")

    if hint is None:
        age, recency = "unknown", 0
    elif (today - hint).days <= 90:
        age, recency = "recent", 8
    elif (today - hint).days <= 365:
        age, recency = "older", 3
    else:
        age, recency = "stale", -6

    points = {
        "relevance": round(50 * coverage),
        "authority": 22 if relevant_docs else 0,
        "role": 5 * min(len(hits), 2),
        "freshness": recency,
        "provider_rank": max(1, 11 - position),
        "spam_penalty": -min(30, 12 * len(flags)),
    }
    # Prefer default-language documentation for clearly English queries.
    # This is a narrow URL heuristic, not automatic language detection.
    english_cues = {
        "what", "how", "why", "does", "using", "request",
        "body", "validation", "documentation", "tutorial",
        "example", "examples",
    }
    query_words = set(words(query))
    doc_path = (url.path or "/").lower()
    localized_path = re.match(
        r"^/[a-z]{2}(?:-[a-z]{2})?/",
        doc_path,
    )

    # The URL locale is a reliable signal for docs.python.org. Prefer English
    # pages for English queries even when a localized result ranks first at
    # the provider. Keep the adjustment explainable in score_parts.
    english_query = len(query_words & english_cues) >= 1
    if doc_host and english_query:
        if localized_path:
            points["language_preference"] = -18
        else:
            points["language_preference"] = 12

    total = max(0, sum(points.values()))
    reasons = [f"{len(matched)}/{len(terms)} query terms" if terms else "no content terms"]
    if doc_host:
        reasons.append(f"official docs at {doc_host}" if relevant_docs else "weak topic match in project docs")
    if hits:
        reasons.append(f"{role} fit ({', '.join(hits[:2])})")
    reasons.append("date unknown" if hint is None else f"{age} date hint")
    if flags:
        reasons.append("possible promotion or spam (" + ", ".join(flags) + ")")
    return {
        "score": total, "score_parts": points, "official_host": doc_host,
        "matched_terms": matched, "role_matches": hits, "spam_signals": flags,
        "freshness": age, "fit_reason": " · ".join(reasons),
    }

"""Lexical evidence screening for the answer and inspect endpoints."""

import re
from typing import Literal

from pydantic import BaseModel

from .ranking import STOP, normalize


WORD_RE = re.compile(r"[^\W_]+(?:[.'][^\W_]+)*")
QUOTES = re.compile(r'"([^"\n]+)"|“([^”\n]+)”')
STOP_WORDS = STOP | {
    "were", "will", "would", "could",
    "documentation", "docs", "webpage", "website",
    "article", "tutorial",
}


class EvidenceCheck(BaseModel):
    decision: Literal["review", "insufficient_evidence", "no_match"]
    matched_terms: list[str]
    missing_terms: list[str]
    missing_literals: list[str]


def search_terms(text: str) -> set[str]:
    return set(WORD_RE.findall(text.lower())) - STOP_WORDS


def _fold(text: str) -> str:
    return " ".join(text.lower().split())


def select_evidence(question, ranked, limit):
    """Require a single qualifying passage. Never combine clues across pages."""
    raw = search_terms(question)
    wanted = {normalize(term) for term in raw}
    numbers = {term for term in raw if any(c.isdigit() for c in term)}
    phrases = {_fold(a or b) for a, b in QUOTES.findall(question) if (a or b).strip()}
    patterns = {p: re.compile(r"(?<!\w)" + re.escape(p) + r"(?!\w)") for p in phrases}

    if not ranked:
        return [], EvidenceCheck(decision="no_match", matched_terms=[],
                                 missing_terms=sorted(wanted), missing_literals=sorted(numbers | phrases))

    assessed = []
    for item in ranked:
        # Exclude standalone Markdown links and FAQ headings, keeping short facts.
        passage = item.passage.strip()
        if re.fullmatch(r"(?:[-*+]|\d+[.)])?\s*\[[^\]\n]+\]\(https?://[^\s]+\)(?:\s*· checked .+)?", passage):
            continue
        if passage.endswith("?") and "\n" not in passage and passage.count("?") == 1 and ". " not in passage:
            continue
        text = _fold(item.passage)
        tokens = set(WORD_RE.findall(text))
        matched = wanted & {normalize(t) for t in tokens}
        missing = (numbers - tokens) | {p for p, pat in patterns.items() if not pat.search(text)}
        # A conservative retrieval rule. Overlap cannot establish truth or agreement.
        # Technical comparisons often contain several version numbers and synonyms.\n        # Require all literal numbers and quoted phrases, plus at least half\n        # the topical terms (minimum three for multi-term questions).\n        minimum = min(len(wanted), max(3, (len(wanted) + 1) // 2))\n        qualifies = not missing and len(matched) >= minimum
        assessed.append((qualifies, item, matched, missing))

    # Prefer an eligible passage, then the widest coverage. Preserve ranking on ties.
    assessed.sort(key=lambda row: (row[0], len(row[2]), -len(row[3])), reverse=True)
    if not assessed:
        return [], EvidenceCheck(decision="insufficient_evidence", matched_terms=[],
                                 missing_terms=sorted(wanted), missing_literals=sorted(numbers | phrases))
    ok, _, matched, missing = assessed[0]
    check = EvidenceCheck(
        decision="review" if ok else "insufficient_evidence",
        matched_terms=sorted(matched), missing_terms=sorted(wanted - matched),
        missing_literals=sorted(missing),
    )
    if not ok:
        return [], check

    selected = [item for eligible, item, _, _ in assessed if eligible]
    # Label weaker excerpts as context only when they share a source and terms
    # with a qualifying passage. Apply explicit literals to context as well.
    by_source = {}
    for eligible, item, hits, _ in assessed:
        if eligible:
            by_source.setdefault(item.source_id, set()).update(hits)
    for eligible, item, hits, gaps in assessed:
        if len(selected) >= limit:
            break
        if not eligible and not gaps and hits.intersection(by_source.get(item.source_id, ())):
            selected.append(item.model_copy(update={"match_role": "context"}))
    return selected[:limit], check

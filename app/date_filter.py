"""Publication windows use server calendar dates. A reported date is metadata."""

from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel


Window = Literal["any", "day", "week", "month", "year"]
MAX_AGE = {"day": 1, "week": 7, "month": 31, "year": 365}


def cutoff_for(window: Window, today: date) -> date | None:
    """Preserve the original inclusive maximum age used by find."""
    return None if window == "any" else today - timedelta(days=MAX_AGE[window])


class DateFilter(BaseModel):
    window: Window
    as_of: date
    cutoff: date | None
    # Populated only when all keyword candidates were excluded by date.
    blocked_by: list[Literal["undated", "too_old", "future"]]


def date_message(reasons: list[str]) -> str:
    descriptions = {
        "undated": "no publication date",
        "too_old": "publication before the cutoff",
        "future": "a future publication date",
    }
    return "Excluded matching text due to " + ", ".join(descriptions[r] for r in reasons) + "."


# Apply the date condition before the candidate limit. Do not use created_at.
_TEXT_MATCH = """
    FROM passages p JOIN sources s ON s.id = p.source_id
    CROSS JOIN (SELECT websearch_to_tsquery('pg_catalog.simple', %(query)s) AS terms) q
    WHERE s.owner_session = %(owner)s AND p.search_vector @@ q.terms
      AND (%(ids)s::text[] IS NULL OR p.source_id = ANY(%(ids)s::text[]))
"""
_DATE_OK = """
    (s.published_at IS NULL OR s.published_at <= %(as_of)s::date)
    AND (%(cutoff)s::date IS NULL OR
         (s.published_at IS NOT NULL AND s.published_at >= %(cutoff)s::date))
"""
CANDIDATES = """
    SELECT p.citation_id, p.source_id, p.start_char, p.end_char, p.passage,
           s.title, s.url, s.published_at
""" + _TEXT_MATCH + " AND " + _DATE_OK + """
    ORDER BY ts_rank(p.search_vector, q.terms) DESC,
             s.published_at DESC NULLS LAST, p.source_id, p.start_char
    LIMIT %(limit)s
"""
# Only run this when the eligible set is empty. No excluded quote text is returned.
BLOCKED = """
    SELECT DISTINCT CASE WHEN s.published_at IS NULL THEN 'undated'
                         WHEN s.published_at > %(as_of)s::date THEN 'future'
                         ELSE 'too_old' END AS reason
""" + _TEXT_MATCH + " AND NOT (" + _DATE_OK + ") ORDER BY reason"

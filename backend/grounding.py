from __future__ import annotations

import re
from typing import List, Optional, Tuple

from .schemas import ExtractedClaim, RejectedClaim


def find_exact_quote_span(raw_text: str, candidate: str) -> Optional[str]:
    """Return the exact verbatim slice from `raw_text`, or None if unverified."""
    trimmed = candidate.strip()
    if not trimmed or not raw_text:
        return None

    # 1. Exact case-sensitive match
    if trimmed in raw_text:
        return trimmed

    # 2. Case-insensitive match returning exact source casing
    lower_raw = raw_text.lower()
    lower_cand = trimmed.lower()
    idx = lower_raw.find(lower_cand)
    if idx != -1:
        return raw_text[idx : idx + len(trimmed)]

    # 3. Whitespace-flexible match returning exact source slice
    escaped = re.escape(trimmed)
    escaped = re.sub(r"\\ +", r"\\s+", escaped)
    escaped = re.sub(r"\\\s+", r"\\s+", escaped)
    try:
        m = re.search(escaped, raw_text, flags=re.IGNORECASE)
        if m and m.group(0):
            return m.group(0)
    except re.error:
        return None

    return None


def enforce_grounding_gate(
    raw_text: str, claims: List[ExtractedClaim]
) -> Tuple[List[ExtractedClaim], List[RejectedClaim]]:
    """
    Stage 3 Substring Grounding Gate ('No Receipt = Not Confirmed').

    Drops or rejects any `confirmed` or `unclear` claim whose `quote_text`
    cannot be verified as an exact verbatim substring inside `raw_text`.
    Guarantees 0% unbacked Confirmed claims leave the backend.
    """
    accepted: List[ExtractedClaim] = []
    rejected: List[RejectedClaim] = []

    for claim in claims:
        if claim.status == "missing":
            accepted.append(claim)
            continue

        if not claim.quote_text or not claim.quote_text.strip():
            rejected.append(
                RejectedClaim(
                    title=claim.title,
                    quote_text=claim.quote_text,
                    reason="Missing verbatim quote_text inside source request.",
                )
            )
            continue

        verified_quote = find_exact_quote_span(raw_text, claim.quote_text)
        if verified_quote is None:
            rejected.append(
                RejectedClaim(
                    title=claim.title,
                    quote_text=claim.quote_text,
                    reason="Quoted phrase was not found verbatim in the source request (hallucination blocked).",
                )
            )
            continue

        accepted.append(claim.model_copy(update={"quote_text": verified_quote}))

    return accepted, rejected

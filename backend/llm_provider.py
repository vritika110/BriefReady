from __future__ import annotations

import json
import os
import re
from typing import List, Optional, Tuple

import httpx
from pydantic import ValidationError

from .schemas import ExtractedClaim, LLMExtractionEnvelope, ProjectDomain
from .security import build_isolated_prompt

DEFAULT_GEMINI_MODEL = "gemini-2.0-flash"
DEFAULT_OPENAI_MODEL = "gpt-4o-mini"

# Lightweight deterministic Python Stage 2 fallback extractor (used when no API key is set)
FALLBACK_RULES: List[Tuple[str, str, str, re.Pattern[str]]] = [
    (
        "pages_or_screens",
        "deliverable",
        "Page / Screen Count",
        re.compile(r"\b(\d{1,2})\s*(?:\+\s*)?(pages?|screens?|views?|sections?)\b", re.IGNORECASE),
    ),
    (
        "timeline",
        "timeline",
        "Target Date / Deadline",
        re.compile(
            r"\b(?:by|before|on|deadline\s*(?:is|:)?|target(?:\s+(?:date|launch|handoff))?\s*(?:is|:)?|launch(?:\s+on|\s+by|\s+in)?)\s+((?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{4})?)|(?:\d{4}-\d{2}-\d{2})|(?:\d{1,2}\s+(?:days?|weeks?|months?)))\b",
            re.IGNORECASE,
        ),
    ),
    (
        "budget",
        "budget",
        "Stated Budget",
        re.compile(
            r"(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\b)\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKlL]\b)?",
            re.IGNORECASE,
        ),
    ),
    (
        "content_ownership",
        "content",
        "Content / Asset Ownership",
        re.compile(
            r"\b(?:we|i|our\s+team|the\s+client)(?:'ll|\s+will)\s+(?:provide|share|send|supply|handle|upload)\s+[^.!?\n,;]+",
            re.IGNORECASE,
        ),
    ),
    (
        "platforms_or_tech",
        "technical",
        "Platform / Tech Stack",
        re.compile(
            r"\b(wordpress|webflow|shopify|squarespace|react(?:\s*native)?|next\.?js|flutter|firebase|supabase|vercel|netlify|aws|domain\s+already\s+purchased|hosted\s+on\s+\w+)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "app_platforms",
        "technical",
        "Mobile Platform",
        re.compile(r"\b(ios(?:\s+and\s+android)?|android(?:\s+and\s+ios)?|flutter|react\s*native|cross[-\s]?platform)\b", re.IGNORECASE),
    ),
    (
        "target_audience",
        "audience",
        "Target Audience",
        re.compile(
            r"\b(?:for|targeting|where)\s+(?:gen[-\s]?z(?:\s+users)?|students?|parents?|tutors?|teachers?|freelancers?|doctors?|patients?|small\s+businesses?|local\s+customers?|b2b\s+buyers?|startups?|travelers?|shoppers?)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "design_references",
        "design",
        "Design Reference",
        re.compile(
            r"(https?://\S+|\bbrand\s+(?:guide(?:lines)?|colors?|book)\b|\bexisting\s+(?:logo|colors?|brand(?:ing)?(?:\s+colors?)?)\b)",
            re.IGNORECASE,
        ),
    ),
    (
        "design_deliverable_format",
        "deliverable",
        "Design Format",
        re.compile(r"\b(in\s+figma|figma\s+(?:file|prototype)|sketch\s+file|adobe\s+xd|canva)\b", re.IGNORECASE),
    ),
    (
        "maintenance_handoff",
        "responsibility",
        "Maintenance / Handoff",
        re.compile(r"\b(maintenance(?:\s+plan)?|ongoing\s+support|we\s+will\s+manage\s+updates|handoff\s+guide)\b", re.IGNORECASE),
    ),
    (
        "definition_of_done",
        "done_criteria",
        "Acceptance / Done Criteria",
        re.compile(
            r"\b(done\s+when\s+[^.!?\n]+|ready\s+when\s+[^.!?\n]+|acceptance\s+criteria\s*[:\-]?\s*[^.!?\n]+|\d+\s+revision\s+rounds?)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "core_features",
        "feature",
        "Requested Feature",
        re.compile(
            r"\b((?:contact|inquiry|enquiry|booking|signup|feedback)\s+form|online\s+(?:booking|ordering)|login|google\s+sign[\s-]?in|otp\s+login|user\s+profiles?|authentication|admin\s+(?:panel|dashboard)|analytics|payment\s+gateway|stripe|razorpay|search\s*(?:bar|filters?)?|push\s+notifications?|email\s+notifications?|whatsapp\s+integration|map\s+embed|shopping\s+cart|wishlist|ratings?|testimonials?|blog(?:\s+cms)?)\b",
            re.IGNORECASE,
        ),
    ),
]


def detect_configured_provider() -> Tuple[str, str, bool]:
    """Return (provider_name, model_name, is_configured)."""
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        return "gemini", os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL, True
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if openai_key:
        return "openai", os.getenv("OPENAI_MODEL", DEFAULT_OPENAI_MODEL).strip() or DEFAULT_OPENAI_MODEL, True
    return "deterministic-fallback", "briefready-py-rules-v1", False


def deterministic_extract(redacted_text: str) -> List[ExtractedClaim]:
    """Deterministic Python Stage 2 fallback keeping quotes verbatim."""
    claims: List[ExtractedClaim] = []
    seen = set()
    for slot_key, category, label, pattern in FALLBACK_RULES:
        for m in pattern.finditer(redacted_text):
            quote = m.group(0).strip()
            if not quote:
                continue
            key = f"{slot_key}:{quote.lower()}"
            if key in seen:
                continue
            seen.add(key)
            claims.append(
                ExtractedClaim(
                    category=category,  # type: ignore[arg-type]
                    status="confirmed",
                    title=f"{label}: {quote[:60]}",
                    detail=f"Extracted verbatim by fallback engine for slot '{slot_key}'.",
                    quote_text=quote,
                    slot_key=slot_key,
                )
            )
    return claims


async def call_gemini_json(
    redacted_text: str,
    domain: ProjectDomain,
    api_key: str,
    model: str,
    timeout: float = 12.0,
) -> List[ExtractedClaim]:
    system_prompt, user_prompt = build_isolated_prompt(redacted_text, domain)
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
        },
    }
    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(url, params={"key": api_key}, json=payload)
        resp.raise_for_status()
        data = resp.json()

    text = (
        data.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "{}")
    )
    return parse_llm_json_envelope(text)


async def call_openai_json(
    redacted_text: str,
    domain: ProjectDomain,
    api_key: str,
    model: str,
    timeout: float = 12.0,
) -> List[ExtractedClaim]:
    system_prompt, user_prompt = build_isolated_prompt(redacted_text, domain)
    url = "https://api.openai.com/v1/chat/completions"
    payload = {
        "model": model,
        "temperature": 0.0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()

    text = data.get("choices", [{}])[0].get("message", {}).get("content", "{}")
    return parse_llm_json_envelope(text)


def parse_llm_json_envelope(raw_json: str) -> List[ExtractedClaim]:
    """Validate LLM JSON strictly against Pydantic v2 `LLMExtractionEnvelope`."""
    try:
        parsed = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        raise ValueError(f"LLM returned invalid JSON: {exc}") from exc

    try:
        envelope = LLMExtractionEnvelope.model_validate(parsed)
    except ValidationError as exc:
        raise ValueError(f"LLM JSON failed Pydantic v2 schema validation: {exc}") from exc

    return envelope.claims


async def run_stage2_extraction(
    redacted_text: str,
    domain: ProjectDomain,
) -> Tuple[List[ExtractedClaim], str, str, str, Optional[str]]:
    """
    Returns (claims, provider, model, mode, note).
    Uses Gemini or OpenAI JSON mode if configured; falls back cleanly otherwise.
    """
    provider, model, configured = detect_configured_provider()
    if not configured:
        return (
            deterministic_extract(redacted_text),
            "deterministic-fallback",
            "briefready-py-rules-v1",
            "deterministic-fallback",
            "No GEMINI_API_KEY or OPENAI_API_KEY set; ran deterministic Stage 2 fallback behind the Stage 3 Grounding Gate.",
        )

    try:
        if provider == "gemini":
            claims = await call_gemini_json(
                redacted_text, domain, os.environ["GEMINI_API_KEY"].strip(), model
            )
            return claims, provider, model, "hybrid-llm", None
        claims = await call_openai_json(
            redacted_text, domain, os.environ["OPENAI_API_KEY"].strip(), model
        )
        return claims, provider, model, "hybrid-llm", None
    except Exception as exc:
        return (
            deterministic_extract(redacted_text),
            provider,
            model,
            "deterministic-fallback",
            f"LLM call failed ({type(exc).__name__}); safely fell back to deterministic Stage 2 extractor.",
        )

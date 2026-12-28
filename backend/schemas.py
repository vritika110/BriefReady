from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

ProjectDomain = Literal["website", "webapp", "mobile", "design", "general"]
ItemStatus = Literal["confirmed", "unclear", "missing"]
RequirementCategory = Literal[
    "deliverable",
    "feature",
    "constraint",
    "timeline",
    "budget",
    "responsibility",
    "audience",
    "content",
    "design",
    "technical",
    "done_criteria",
    "ambiguity",
]


class ExtractRequest(BaseModel):
    """Strict input schema for Stage 2 hybrid extraction. Expects PII-scrubbed text."""

    model_config = ConfigDict(extra="forbid")

    redacted_text: str = Field(..., min_length=4, max_length=10000)
    domain: ProjectDomain = "website"
    pii_redacted: bool = True
    pii_counts: Dict[str, int] = Field(default_factory=dict)


class ExtractedClaim(BaseModel):
    """Schema-constrained claim returned by Stage 2 LLM or deterministic extractor."""

    model_config = ConfigDict(extra="forbid")

    category: RequirementCategory
    status: ItemStatus
    title: str = Field(..., min_length=2, max_length=140)
    detail: str = Field(..., min_length=2, max_length=400)
    quote_text: Optional[str] = Field(default=None, max_length=320)
    slot_key: Optional[str] = Field(default=None, max_length=60)
    reason: Optional[str] = Field(default=None, max_length=320)
    clarification_hint: Optional[str] = Field(default=None, max_length=320)


class RejectedClaim(BaseModel):
    """Audit record for any claim rejected by the Stage 3 Substring Grounding Gate."""

    model_config = ConfigDict(extra="forbid")

    title: str
    quote_text: Optional[str] = None
    reason: str


class LLMExtractionEnvelope(BaseModel):
    """Strict envelope parsed from Gemini / OpenAI JSON mode output."""

    model_config = ConfigDict(extra="forbid")

    claims: List[ExtractedClaim] = Field(default_factory=list, max_length=40)


class ExtractResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: str
    model: str
    mode: Literal["hybrid-llm", "deterministic-fallback"]
    claims: List[ExtractedClaim]
    rejected_claims: List[RejectedClaim]
    prompt_injection_detected: bool
    injection_warnings: List[str]
    latency_ms: int
    note: Optional[str] = None


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    provider: str
    llm_configured: bool
    rate_limit_per_minute: int

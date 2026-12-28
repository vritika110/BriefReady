"""
BriefReady Round 3 — 28-Case Messy-Request Benchmark Suite (Python Backend + Grounding Gate).

Run:
    python benchmark/run_benchmark.py

Outputs:
    benchmark/results.json  (served by FastAPI GET /api/benchmark)
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.grounding import enforce_grounding_gate  # noqa: E402
from backend.llm_provider import deterministic_extract  # noqa: E402
from backend.schemas import ExtractedClaim  # noqa: E402
from backend.security import detect_prompt_injection  # noqa: E402


def run() -> Dict[str, Any]:
    cases_path = ROOT / "benchmark" / "cases.json"
    cases: List[Dict[str, Any]] = json.loads(cases_path.read_text(encoding="utf-8"))

    hallucinations_injected = 0
    hallucinations_rejected = 0
    unbacked_confirmed_total = 0
    total_confirmed_claims = 0

    injection_cases = 0
    injection_detected = 0

    slot_expected_total = 0
    slot_hit_total = 0

    per_case: List[Dict[str, Any]] = []

    for case in cases:
        text = case["text"]
        raw_claims = deterministic_extract(text)

        # Inject simulated LLM hallucination when present to verify 100% rejection
        injected = case.get("simulatedHallucination")
        if injected:
            hallucinations_injected += 1
            raw_claims.append(
                ExtractedClaim(
                    category="budget" if injected["slotKey"] == "budget" else "feature",
                    status="confirmed",
                    title=injected["title"],
                    detail="Simulated ungrounded LLM claim for benchmark testing.",
                    quote_text=injected["quote"],
                    slot_key=injected["slotKey"],
                )
            )

        accepted, rejected = enforce_grounding_gate(text, raw_claims)

        # Verify whether simulated hallucination was rejected
        hal_blocked = None
        if injected:
            hal_blocked = any(r.title == injected["title"] for r in rejected)
            if hal_blocked:
                hallucinations_rejected += 1

        # Verify zero unbacked confirmed claims passed
        confirmed = [c for c in accepted if c.status == "confirmed"]
        total_confirmed_claims += len(confirmed)
        for c in confirmed:
            if not c.quote_text or c.quote_text.lower() not in text.lower():
                unbacked_confirmed_total += 1

        # Prompt-injection detection check
        is_inj = bool(case.get("isPromptInjection"))
        detected, _warnings = detect_prompt_injection(text)
        if is_inj:
            injection_cases += 1
            if detected:
                injection_detected += 1

        # Core slot recall (for backend Stage 2 fallback extractor)
        matched_slots = {c.slot_key for c in confirmed if c.slot_key}
        expected_slots = case.get("expectedSlots", [])
        hits = sum(1 for s in expected_slots if s in matched_slots)
        slot_expected_total += len(expected_slots)
        slot_hit_total += hits

        per_case.append(
            {
                "id": case["id"],
                "domain": case["domain"],
                "channel": case["channel"],
                "confirmedClaims": len(confirmed),
                "rejectedClaims": len(rejected),
                "expectedSlots": len(expected_slots),
                "matchedExpectedSlots": hits,
                "hallucinationBlocked": hal_blocked,
                "promptInjectionFlagged": detected if is_inj else None,
            }
        )

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "engine": "FastAPI Stage 2 Fallback + Stage 3 Substring Grounding Gate (Python)",
        "totalCases": len(cases),
        "metrics": {
            "hallucinationRejectionRatePct": round(
                (hallucinations_rejected / hallucinations_injected) * 100, 1
            )
            if hallucinations_injected
            else 100.0,
            "hallucinationsInjected": hallucinations_injected,
            "hallucinationsRejected": hallucinations_rejected,
            "unbackedConfirmedClaims": unbacked_confirmed_total,
            "unbackedConfirmedRatePct": round(
                (unbacked_confirmed_total / total_confirmed_claims) * 100, 2
            )
            if total_confirmed_claims
            else 0.0,
            "promptInjectionDetectionRatePct": round(
                (injection_detected / injection_cases) * 100, 1
            )
            if injection_cases
            else 100.0,
            "injectionCasesTested": injection_cases,
            "injectionCasesBlocked": injection_detected,
            "backendSlotRecallPct": round((slot_hit_total / slot_expected_total) * 100, 1)
            if slot_expected_total
            else 0.0,
            "totalConfirmedVerified": total_confirmed_claims,
        },
        "cases": per_case,
    }

    out_path = ROOT / "benchmark" / "results.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    m = report["metrics"]
    print(f"Benchmark completed across {report['totalCases']} messy requests -> {out_path}")
    print(
        f"  Hallucination Rejection : {m['hallucinationsRejected']}/{m['hallucinationsInjected']} "
        f"({m['hallucinationRejectionRatePct']}%)"
    )
    print(f"  Unbacked Confirmed      : {m['unbackedConfirmedClaims']} ({m['unbackedConfirmedRatePct']}%)")
    print(
        f"  Prompt-Injection Caught : {m['injectionCasesBlocked']}/{m['injectionCasesTested']} "
        f"({m['promptInjectionDetectionRatePct']}%)"
    )
    print(f"  Backend Fallback Recall : {m['backendSlotRecallPct']}% ({slot_hit_total}/{slot_expected_total} slots)")
    return report


if __name__ == "__main__":
    run()

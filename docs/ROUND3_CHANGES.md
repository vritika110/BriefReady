# BriefReady — Round 3 Summary (For Submission PDF & Judging)

**Repository:** https://github.com/vritika110/BriefReady  
**Version:** `v0.3.0`  
**Team Coderz:** Vritika Rajani · Sakshi Phad · Gayatri Mutha

---

## 1. Exact Three Round 2 Commitments Delivered

| # | Round 2 Commitment | Delivered Implementation | Verification |
| --- | --- | --- | --- |
| 1 | **Iterative Client-Reply Re-Briefing Loop** | `src/engine/rebrief.ts` + `src/components/RebriefTab.tsx` — paste follow-up WhatsApp/email/chat reply alongside open TBC slots, auto-match answers, promote resolved items with **NEW verbatim quotes** (grounding-gated), auto-close answered questions, record timestamped change log, and show **Before vs. After Clarity Score delta**. | `round3.test.ts` (8 → 92, +84 delta, 9 slots promoted, duplicate reply idempotency verified) |
| 2 | **Server-Backed Hybrid LLM + Benchmark Suite** | `backend/` (FastAPI + Pydantic v2, Gemini/OpenAI JSON mode + deterministic fallback, random-nonce prompt-injection isolation, 20 req/min sliding-window rate limiter, mandatory Stage 3 Substring Grounding Gate) + `benchmark/` (28 messy requests across 5 domains, runnable in TS & Python, live **Hybrid & Bench** tab). | `pytest` 7/7 passing; TS benchmark 100% vague recall, 97.8% slot recall, 0 unbacked confirmed, 9/9 hallucinations blocked; Python benchmark 100% hallucinations blocked, 3/3 prompt injections caught |
| 3 | **PII Scrubber & Shareable Scope Sign-Off Snapshot** | `src/engine/piiScrubber.ts` (client-side masking of emails, phones, URLs, names & custom terms with reversible tokens before any AI call) + `src/engine/snapshot.ts` + `SignOffTab.tsx` + `SnapshotView.tsx` (Original vs. Edited diff view, lock timestamp, SHA-256 hash, read-only URL hash & JSON export/import). | `round3.test.ts` lossless round-trip PII restore, zero leaked emails/phones/URLs/names, URL hash UTF-8 (`₹`) round-trip, corrupt hash safety |

---

## 2. Loose Ends Closed & Hardening Applied

- **Fixed `QuestionsTab` Source button:** Previously set `activeItemId` without switching to the Review tab; now jumps directly to the highlighted quote and card.
- **Fixed `DraftBriefTab` field-edit sync:** Editing a brief field now syncs the corresponding `ReviewItem`, appends an auditable `manual_edit` entry to `changeLog`, and recalculates the Clarity Score.
- **Fixed mobile `app_platforms` extraction bug** discovered by the 28-case benchmark (`iOS and Android` / `Flutter` now populate the mobile OS Draft Brief field instead of staying TBC).
- **Fixed `later` deferred-decision lexicon gap** and `launch in 3 weeks` / `existing branding colors` / `where <audience> can` patterns uncovered by the 28-case benchmark.
- **Fixed PII custom-term ordering bug** caught by `round3.test.ts` (structured emails/URLs/phones now mask before custom terms so email addresses are never split).
- **Added Root `ErrorBoundary`**, versioned `localStorage` migration (`v2 -> v3`), corrupt storage recovery, malformed `#snapshot=` hash error banner, duplicate-reply detection, and 6-second backend timeout fallback.
- **Tightened UX:** Added a clear 3-step journey stepper (`1. Review & Clarify` → `2. Re-Brief Client Reply` → `3. Diff & Lock Sign-Off`), live `Before → After` score delta badge, and inline PII scrubber status pill right under the request input.

---

## 3. Honest Disclosures for Round 3 PDF

- Live Gemini/OpenAI extraction requires setting `GEMINI_API_KEY` or `OPENAI_API_KEY` in `backend/.env` (never committed). Without a key, the FastAPI backend safely executes its deterministic Python Stage 2 fallback behind the exact same Pydantic v2 schema and Stage 3 Grounding Gate.
- Very large briefs may exceed safe URL hash length; the UI detects this and directs users to `.json` snapshot export/import instead.

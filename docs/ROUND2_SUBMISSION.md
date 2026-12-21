# BriefReady — Round 2 Submission Copy-Paste Guide

**Team Name:** Team Coderz  
**Members:** Vritika Rajani (Lead & Verification Engine) · Sakshi Phad (Frontend UI/UX) · Gayatri Mutha (Lexicon, Research & QA)

---

## 1. Working Project Link
> Deploy `briefready-app/` to Vercel, Netlify, or GitHub Pages (takes ~1 minute — see deployment steps below) and paste your live URL here:
`[PASTE LIVE DEPLOYED URL HERE]`

## 2. Source-Code Repository Link
https://github.com/vritika110/BriefReady

## 3. Updated Project PDF
Use `BriefReady_Round2_Submission.pdf` (generated alongside this guide and placed in `C:\Users\vriti\Documents\BriefReady_Pitch\`).

---

## 4. List of Completed Features (Round 2)
- **Instant Paste-and-Review Workflow:** Accepts any informal project request (email, WhatsApp, DM) with 5 project types (`Website`, `Web App`, `Mobile App`, `UI/UX & Brand`, `General Project`) and 4 one-click sample requests. Opens straight into the working tool (no login wall, settings screen, or empty dashboard).
- **Pinned Verbatim Original Request with Clickable Highlights:** Displays the immutable original wording alongside the review with inline `Confirmed` (emerald) and `Unclear` (amber) quote spans synchronized bidirectionally with every review card.
- **Tri-State Requirement Classification:** Separates **Confirmed** requirements (verified exact quotes), **Unclear Wording** (70+ curated vague/subjective terms such as `modern`, `simple`, `quickly`, `ASAP`, `affordable`, `scalable`, `few pages`, `etc.`, `later` with explanations of why they are ambiguous), and **Missing Decisions** (domain-specific critical slots marked `To be confirmed`).
- **Substring Grounding Gate ("No Receipt = Not Confirmed"):** Programmatically verifies that every `Confirmed` item contains an exact verbatim substring from the original request, blocking invented assumptions from appearing as facts.
- **Clarity Score (0–100) & Risk Badge:** Computes weighted required-decision coverage minus ambiguity penalties (`High Risk`, `Needs Clarification`, `Mostly Clear`).
- **Editable Draft Brief & Deliverables Checklist:** Every brief field is editable inline while unresolved items remain locked as `To be confirmed`; checklist supports check/uncheck, inline editing, status toggle (`Confirmed` / `TBC`), adding new items, and deleting items.
- **Prioritized Client Questions (P0 / P1 / P2):** Generates short, polite follow-up questions with include/exclude checkboxes, priority editing, inline editing, custom question creation, **WhatsApp vs. Email** format toggle, and live reply preview.
- **1-Click Copy, Export & Local Persistence:** Copy Draft Brief, Checklist, Client Reply, or Full Review; download `.md`; print-to-PDF layout; automatic browser `localStorage` draft saving with zero server storage.
- **Automated Engine Tests:** `npm test` verifies vague-term detection, partial-request extraction, unverified-quote rejection, highlight segment integrity, export formatting, and false-positive regressions.

---

## 5. Technology and Implementation Details
- **Frontend & UI:** React 18, TypeScript 5, Vite 6, Tailwind CSS 3, Lucide React icons (WCAG AA contrast + paired icon/text badges — never color-only status).
- **Core Engine (`src/engine/`):**
  - `analyzer.ts` — Deterministic rule/pattern extractor (`EXTRACTION_RULES`), 70+ vague-term lexicon scanner (`src/data/lexicon.ts`), domain-aware missing decision slot checker (`src/data/domainTemplates.ts`), tentative-clause filter, and weighted Clarity Score calculator.
  - `grounding.ts` — Substring Grounding Gate (`enforceGroundingGate`) that rejects any claim missing a verbatim quote in `rawRequest`, plus `buildHighlightedSegments` for non-overlapping inline quote rendering.
  - `exporter.ts` — Pure client-side formatters for Markdown brief, plain-text checklist, WhatsApp/Email client replies, and `.md` download.
- **Privacy & Storage:** 100% browser-side execution with `localStorage` persistence. Zero external API calls, zero databases, zero tracking.
- **Verification:** `npm test` (Node native TypeScript runner) and `npm run build` (`tsc -b && vite build` static bundle with `base: './'` for universal static hosting).

---

## 6. Explanation of Changes Made to the Original Plan
1. **Browser-First Deterministic Engine for Round 2 (instead of requiring FastAPI + live LLM API in R2):** In Round 1 we proposed a FastAPI backend calling Gemini/OpenAI JSON mode alongside our deterministic scanner. For Round 2 we shipped the **entire deterministic extraction, 70+ term vague-word scanner, missing-decision detector, and Substring Grounding Gate directly in TypeScript** so the live prototype has **zero cold starts, zero API-key failures, zero quota limits, and 100% privacy** during judging — while reserving optional server-backed LLM extraction for Round 3.
2. **Shipped Bidirectional Quote-Span Highlighting Early:** Originally planned as a Round 3 upgrade, we moved inline clickable highlighting between the pinned original request and review cards into Round 2 because quoting the original wording directly alongside the review is central to the Round 2 rubric.
3. **Expanded Vague-Term Lexicon & Precision Guardrails:** Expanded from 60+ to 70+ ambiguous terms and added precision filters (e.g., skipping tentative clauses like *"maybe add online payments later"*, ignoring client-supplied assets like *"we will provide the logo"*, and requiring numeric digits for budget extraction) to eliminate false-positive `Confirmed` claims.
4. **Added Ready-to-Use Demo Samples & Print-to-PDF Briefs:** Included 4 realistic sample prompts (WhatsApp, Email, Slack) plus a dedicated `@media print` brief layout so judges can test sparse vs. partially specified requests in one click.

---

## 7. Three Major Improvements for Round 3 (Meaningful Functional Additions)
1. **Iterative Client-Reply Re-Briefing Loop:** Add a second workflow step where users paste the client's follow-up WhatsApp/email reply alongside the existing brief. BriefReady will automatically match responses to open `To be confirmed` slots, promote resolved fields to `Confirmed` with **new verbatim quote citations**, maintain an auditable revision log, and display a **Before vs. After Clarity Score delta**.
2. **Server-Backed Hybrid LLM Pipeline + Benchmark Evaluation Suite:** Add a FastAPI + Pydantic v2 backend connecting schema-constrained Stage 2 LLM extraction (Gemini / OpenAI JSON mode) with prompt-injection isolation and rate limiting, piped through our Stage 3 Substring Grounding Gate. Validate accuracy using a **25+ messy-request benchmark suite** measuring vague-term recall, slot precision, and hallucination rejection rate.
3. **Privacy-First PII Scrubber & Shareable Read-Only Scope Sign-Off Snapshot:** Implement automatic client-side redaction (emails, phone numbers, URLs, and personal names replaced with reversible tokens) before any optional LLM call, plus a **read-only Scope Sign-Off Snapshot** (shareable URL/JSON + Original vs. Edited diff view) so builders and clients can explicitly approve locked scope before kickoff.

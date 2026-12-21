# BriefReady — Evidence-First Project Brief Review (Round 2 Prototype)

**Team Coderz:** Vritika Rajani (Lead & Verification Engine) · Sakshi Phad (Frontend UI/UX) · Gayatri Mutha (Lexicon, Research & QA)

BriefReady is a standalone browser web app where freelancers, micro-agencies, and student tech teams paste a vague client project request and immediately receive an **evidence-backed, editable draft brief**, **deliverables checklist**, and **prioritized client clarification questions** — **without silently inventing missing details**.

> **Core Invariant:** *"No Receipt = Not Confirmed"* — every `Confirmed` requirement must pass a programmatic **Substring Grounding Gate** verifying its exact verbatim quote inside the original pasted request.

---

## Completed Round 2 Features

- **Paste & Review Workflow (Zero Login / Zero Empty Dashboard):** Accepts any raw email, WhatsApp, or chat request with 5 domain templates (`Website`, `Web App`, `Mobile App`, `UI/UX & Brand`, `General Project`) and 4 one-click sample requests.
- **Pinned Verbatim Original Request with Inline Highlights:** Original wording stays read-only on the left pane with clickable `Confirmed` (emerald) and `Unclear` (amber) spans synchronized bidirectionally with the review cards.
- **Tri-State Requirement Classification:**
  - **Confirmed** — explicitly stated deliverables, features, dates, budgets, content ownership, audience, and platforms with exact verbatim quotes.
  - **Unclear Wording** — 70+ curated vague/subjective terms (`modern`, `simple`, `quickly`, `ASAP`, `affordable`, `scalable`, `user-friendly`, `few pages`, `etc.`, `later`, etc.) flagged with explanations of why they are ambiguous.
  - **Missing Decisions** — domain-specific critical decision slots (pages/screens, core features, content ownership, deadline, definition of done, budget, audience, hosting/tech, references, maintenance) explicitly locked as **`To be confirmed`**.
- **Clarity Score (0–100):** Weighted decision-coverage score minus ambiguity penalty, paired with risk labels (`High Risk`, `Needs Clarification`, `Mostly Clear`).
- **Editable Draft Brief & Deliverables Checklist:** Every brief field is editable inline (unresolved items stay marked `To be confirmed`); checklist supports check/uncheck, inline editing, status toggle (`Confirmed` / `TBC`), add, and delete.
- **Prioritized P0 / P1 / P2 Client Questions:** Select/deselect, edit, change priority, add custom questions, toggle **WhatsApp** vs. **Email** message formatting, and preview the live client reply.
- **1-Click Copy, Export & Local Persistence:** Copy Draft Brief, Checklist, Client Message, or Full Review; download `.md`; print-to-PDF layout; automatic browser `localStorage` draft saving with zero server storage.

---

## Tech Stack & Implementation

- **Frontend:** React 18 + TypeScript 5 + Vite 6 + Tailwind CSS 3 + Lucide Icons
- **Analysis Engine (`src/engine/`):**
  - `analyzer.ts` — Stage 1 rule/pattern extractor + 70+ vague-term lexicon scan + Stage 2 domain slot coverage checker + Clarity Score calculator
  - `grounding.ts` — Stage 3 Substring Grounding Gate (`enforceGroundingGate`) + non-overlapping inline highlight segmenter (`buildHighlightedSegments`)
  - `exporter.ts` — Markdown, plain-text checklist, WhatsApp/Email reply composer, and `.md` download
- **Tests (`src/engine/analyzer.test.ts`):** Automated Node assertions covering vague-prompt scoring, partial-request extraction, unverified-quote rejection, highlight integrity, and export formatting.
- **Zero External APIs / Zero Integrations Required:** Runs 100% client-side with instant startup, zero cold starts, and complete privacy (client requests never leave the user's browser).

---

## Local Setup & Commands

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run engine & grounding gate assertions
npm run build    # Type-check & build static dist/ bundle
```

---

## Changes Made to the Original Round 1 Plan

1. **Browser-First Deterministic Engine (No Required Backend for R2):** Instead of requiring a separate FastAPI server + external LLM API key in Round 2 (which introduces cold starts, API-key risk, and quota failures during live judging), we implemented the entire extraction, 70+ term vague-word scanner, missing-slot detector, and Substring Grounding Gate directly in TypeScript so the prototype works **100% offline with zero downtime**.
2. **Delivered Bidirectional Quote-Span Highlighting Early:** Originally planned as a Round 3 enhancement, inline clickable highlighting between the pinned original request and review cards was shipped in Round 2 because judges explicitly evaluate quoting the original request cleanly.
3. **Expanded Vague-Term Lexicon (60+ → 70+ Phrases) & Sample Presets:** Added domain-aware samples (`Classic Vague Website`, `Local Bakery`, `Tutor Booking App`, `Fitness Brand Redesign`) so anyone can test sparse vs. partial prompts in one click.
4. **Deferred Optional LLM Integration & Reply Re-Briefing Loop to Round 3:** Kept Round 2 rock-solid and focused strictly on the core scored workflow, reserving three major functional upgrades for Round 3.

---

## Three Major Improvements Planned for Round 3

1. **Iterative Client-Reply Re-Briefing Loop:** Add a second step where users paste the client's follow-up WhatsApp/email reply. BriefReady will automatically match answers to open `To be confirmed` slots, promote resolved fields to `Confirmed` with **new verbatim quote citations**, keep an auditable change log, and show a **Before vs. After Clarity Score delta**.
2. **Server-Backed Hybrid LLM Pipeline + Benchmark Evaluation Suite:** Connect a FastAPI + Pydantic v2 backend running schema-constrained Stage 2 LLM extraction (Gemini / OpenAI JSON mode) behind prompt-injection isolation and rate limiting, piped directly through our Stage 3 Substring Grounding Gate — validated by a **25+ real-request benchmark suite** measuring vague-term recall, slot precision, and hallucination rejection rate.
3. **Privacy-First PII Scrubber & Shareable Read-Only Scope Snapshot:** Add automatic client-side redaction (masking emails, phone numbers, URLs, and names with reversible placeholders) before any optional LLM call, plus a **read-only Scope Sign-Off Snapshot** (shareable URL hash / JSON + original-vs-edited diff view) so builders and clients can approve locked scope together before kickoff.

---

## Submission Integrity & Disclosures

- Built with open-source libraries: `react`, `react-dom`, `lucide-react`, `tailwindcss`, `vite`, `typescript`.
- All sample requests are synthetic demonstration prompts inspired by typical freelance inquiries; no real customer personal data is stored or committed.
- AI coding assistance was used during prototyping and reviewed/tested locally via `npm test` and `npm run build`.

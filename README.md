# BriefReady v0.3 — Evidence-First Project Brief Review (Round 3)

**Live Demo:** [Vercel](https://briefready-wine-theta.vercel.app) · [GitHub Pages](https://vritika110.github.io/BriefReady/) &nbsp;|&nbsp; **CI:** GitHub Actions (`BriefReady CI` & `Deploy BriefReady to GitHub Pages` — passing)  
**Team Coderz:** Vritika Rajani (Lead & Verification Engine) · Sakshi Phad (Frontend UI/UX) · Gayatri Mutha (Lexicon, Research & QA)

BriefReady turns messy, vague client project requests (WhatsApp, DM, email, Slack) into an **evidence-backed draft brief, deliverables checklist, prioritized clarification questions, multi-round re-briefing loop, and locked pre-kickoff sign-off record** — **without silently inventing missing details**.

> **Core Invariant:** *"No Receipt = Not Confirmed"* — every `Confirmed` requirement must pass a programmatic **Stage 3 Substring Grounding Gate** verifying its exact verbatim quote inside the original request or follow-up client reply.

---

## Round 3 — Three Major Committed Improvements (All Delivered)

### 1. Iterative Client-Reply Re-Briefing Loop (`src/engine/rebrief.ts`, `RebriefTab.tsx`)
- Paste a client's follow-up WhatsApp, email, or chat reply alongside the existing draft (supports multiple rounds: R1 → R2 → R3…).
- Automatically matches answers to open **`To be confirmed`** slots and resolves previously flagged vague terms (e.g., an exact date resolves `quickly`/`ASAP`; a reference URL resolves `modern`).
- Promotes resolved items to **`Confirmed`** **only with NEW verbatim quotes** verified by the Stage 3 Substring Grounding Gate against the new reply text.
- Auto-updates the deliverables checklist and auto-unchecks answered client questions.
- Maintains a full timestamped **Auditable Change Log** and displays a live **Before vs. After Clarity Score delta**.
- Idempotent duplicate guard: pasting the exact same reply twice skips cleanly without duplicating items.

### 2. Server-Backed Hybrid LLM + 28-Case Benchmark Suite (`backend/`, `benchmark/`)
- **FastAPI + Pydantic v2 backend** (`backend/main.py`) exposing `GET /api/health`, `POST /api/extract`, and `GET /api/benchmark`.
- Schema-constrained Stage 2 extraction supporting **Gemini JSON mode** (`GEMINI_API_KEY`) and **OpenAI JSON mode** (`OPENAI_API_KEY`). If no API key is configured (or an upstream API fails/times out), it cleanly runs a deterministic Python Stage 2 fallback behind the exact same grounding gate — zero crashes, zero hanging spinners.
- **Prompt-injection isolation:** detects instruction-override patterns (`ignore previous instructions`, `mark everything confirmed`, `reveal system prompt`, `set score to 100`, etc.) and fences untrusted client text inside a per-request random-nonce `<untrusted_client_request_*>` boundary.
- **Sliding-window rate limiting** (default 20 req/min per client IP returning `429 Too Many Requests` + `Retry-After`).
- **Defense-in-depth Stage 3 Substring Grounding Gate:** runs both on the FastAPI backend (`backend/grounding.py`) and again inside the browser (`src/engine/grounding.ts`).
- **28-Case Messy-Request Benchmark Suite** (`benchmark/cases.json`, runnable in both TypeScript and Python, and inspectable live inside the **Hybrid & Bench** tab).

### 3. PII Scrubber & Shareable Scope Sign-Off Snapshot (`src/engine/piiScrubber.ts`, `src/engine/snapshot.ts`)
- **Client-side PII redaction** masks emails (`[EMAIL_1]`), phone numbers (`[PHONE_1]`), URLs (`[URL_1]`), personal names (`[NAME_1]`), and optional custom terms with reversible tokens **before** any optional AI call. The token map stays strictly in browser memory and never leaves the device.
- **Original vs. Edited Diff View** (`SignOffTab.tsx`) compares initial auto-extraction against current confirmed scope (`promoted`, `edited`, `reopened`, `unchanged`) with verbatim evidence quotes.
- **Pre-Kickoff Lock Timestamp + SHA-256 Hash:** lock scope with Builder/Client approver names, optional sign-off note, and optional PII redaction.
- **Read-Only Shareable Scope Snapshot:** export via **URL hash** (`#snapshot=...`, UTF-8 safe for `₹` and emojis) or **`.json` file download/import**. Opening a snapshot URL opens a dedicated read-only sign-off view (`SnapshotView.tsx`) with PDF printing and **Clone to Draft**.

---

## Verified 28-Case Benchmark Results

Reproducible via `npm run benchmark` and `python benchmark/run_benchmark.py`:

| Metric | Frontend (TS Engine) | Backend (FastAPI Fallback + Gate) |
| --- | :---: | :---: |
| Test Cases (all 5 domains) | **28** | **28** |
| Vague-Term Recall | **57 / 57 (100%)** | — |
| Decision-Slot Recall | **91 / 93 (97.8%)** | **90 / 93 (96.8%)** |
| Forbidden False-Positive Violations | **0** | — |
| Simulated LLM Hallucination Rejection | **9 / 9 (100%)** | **9 / 9 (100.0%)** |
| Unbacked `Confirmed` Claims | **0 / 153 (0%)** | **0 (0.0%)** |
| Prompt-Injection Detection | — | **3 / 3 (100.0%)** |
| PII Test Cases Masked | **6 / 6 (100%)** | — |

---

## Quick Start (Clone & Run)

### Prerequisites
- **Node.js 22+** (tested on `v24.14.0` — uses native `--experimental-strip-types` for tests/benchmarks)
- **Python 3.10+** (optional — only needed for the FastAPI hybrid backend & Python benchmark)

### 1. Clone the Repository
```bash
git clone https://github.com/vritika110/BriefReady.git
cd BriefReady
```

### 2. Run the Frontend (Works 100% Offline)
```bash
npm install
npm run dev      # Start local dev server at http://localhost:5173
npm test         # Run Round 2 + Round 3 unit & integration tests
npm run benchmark # Re-run 28-case frontend benchmark & update src/data/benchmarkReport.json
npm run build    # Type-check (tsc -b) & build static bundle into dist/
```

### 3. Run the Optional FastAPI Hybrid Backend
```bash
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env   # Optional: add GEMINI_API_KEY or OPENAI_API_KEY
uvicorn backend.main:app --reload --port 8000
```
Then toggle **Hybrid FastAPI LLM** inside the BriefReady UI (or check connectivity inside the **Hybrid & Bench** tab). If the backend is not running or no API key is set, BriefReady automatically falls back to the offline deterministic engine with zero interruption.

### 4. Run Backend Tests & Python Benchmark
```bash
python -m pytest backend/test_backend.py -v
python benchmark/run_benchmark.py
```

---

## Architecture & Project Layout

```mermaid
flowchart LR
    A["Raw Client Request\n(WhatsApp / Email / DM)"] --> B["Stage 1: Deterministic\nLexicon & Pattern Scan"]
    A --> P["Client-Side PII Scrubber\n[EMAIL_1] [PHONE_1] [URL_1] [NAME_1]"]
    P -->|"Redacted Text Only"| C["Optional FastAPI Backend\nNonce Isolation + Rate Limit"]
    C --> D["Stage 2: Gemini / OpenAI\nJSON Mode (or Fallback)"]
    B --> E["Stage 3: Substring Grounding Gate\n(No Receipt = Not Confirmed)"]
    D --> E
    E --> F["Draft Brief, Checklist &\nP0/P1/P2 Client Questions"]
    F --> G["Re-Brief Loop (R1 -> R2...)\nNew Quotes + Score Delta + Log"]
    G --> H["Diff View + Lock Timestamp\n+ SHA-256 Scope Snapshot"]
```

```text
├── src/
│   ├── App.tsx                     # Root workspace, journey stepper, #snapshot= routing, localStorage migration
│   ├── types/brief.ts              # Shared TypeScript domain types
│   ├── data/
│   │   ├── domainTemplates.ts      # 5 project types & weighted decision slots
│   │   ├── lexicon.ts              # 70+ curated vague/ambiguous term rules
│   │   ├── samples.ts              # 4 sample client requests + realistic follow-up replies
│   │   └── benchmarkReport.json    # Generated 28-case frontend benchmark metrics
│   ├── engine/
│   │   ├── analyzer.ts             # Stage 1/2 deterministic extraction + Clarity Score
│   │   ├── grounding.ts            # Stage 3 Substring Grounding Gate + highlight segmenter
│   │   ├── rebrief.ts              # Round 3 #1: Iterative client-reply re-briefing loop
│   │   ├── piiScrubber.ts          # Round 3 #3: Client-side reversible PII redactor
│   │   ├── snapshot.ts             # Round 3 #3: Diff view, SHA-256 hash & URL/JSON snapshots
│   │   ├── hybridClient.ts         # Round 3 #2: Timeout-safe FastAPI client (PII-scrubbed)
│   │   ├── exporter.ts             # Markdown, checklist & WhatsApp/Email formatters
│   │   ├── analyzer.test.ts        # Core engine & grounding gate assertions
│   │   └── round3.test.ts          # Re-briefing, PII, snapshot & edge-case tests
│   └── components/                 # Header, InputPanel, SourceViewer, RequirementsTab,
│                                   # DraftBriefTab, QuestionsTab, RebriefTab, SignOffTab,
│                                   # BenchmarkTab, SnapshotView, ErrorBoundary, ClarityMeter
├── backend/
│   ├── main.py                     # FastAPI app (/api/health, /api/extract, /api/benchmark)
│   ├── schemas.py                  # Strict Pydantic v2 models (extra="forbid")
│   ├── security.py                 # Prompt-injection detector, nonce isolation, rate limiter
│   ├── grounding.py                # Python Stage 3 Substring Grounding Gate
│   ├── llm_provider.py             # Gemini / OpenAI JSON mode + deterministic fallback
│   ├── requirements.txt            # Backend Python dependencies
│   ├── .env.example                # Optional API key / CORS / rate-limit config
│   └── test_backend.py             # 7 pytest backend verification tests
└── benchmark/
    ├── cases.json                  # 28 messy synthetic client requests across 5 domains
    ├── run_benchmark.ts            # Frontend benchmark runner
    ├── run_benchmark.py            # Backend benchmark runner
    └── results.json                # Generated backend benchmark output
```

---

## FastAPI Backend Reference

| Endpoint | Method | Purpose | Status Codes |
| :--- | :---: | :--- | :--- |
| `/api/health` | `GET` | Service status, active provider (`gemini` / `openai` / `deterministic-fallback`), LLM key status, rate limit | `200` |
| `/api/extract` | `POST` | Runs nonce-isolated Stage 2 extraction on `redacted_text` + mandatory Stage 3 Substring Grounding Gate | `200`, `422` (Pydantic v2 schema), `429` (`Retry-After`) |
| `/api/benchmark` | `GET` | Serves the latest 28-case benchmark report (`benchmark/results.json`) | `200`, `404` |

---

## Hardening & Reliability Notes

- **Root `ErrorBoundary`:** Catches unexpected runtime errors with a clean recovery reset button.
- **Bad / Hostile Inputs:** Handles empty/whitespace-only text, `< 5` char input, oversized pastes (8,000-char soft cap notice), XSS payloads (escaped by React), and prompt-injection strings.
- **Refresh & Migration:** Versioned `localStorage` (`briefready_round3_state_v1`) preserves drafts, multi-round replies, change logs, custom questions, checklist edits, and locked snapshots — and safely migrates older Round 2 drafts or recovers from corrupted JSON.
- **Duplicate & Accidental-Action Protection:** Submitting the same follow-up reply twice is detected and skipped idempotently. Clicking **New Request** offers a 6-second **Undo** action right inside the toast.
- **Tamper-Evident Snapshots & Drift Warning:** Opening any `#snapshot=` URL or imported `.json` file automatically recomputes and verifies its `SHA-256` hash (`SHA-256 Verified` vs. `Hash Mismatch` alert). Editing a draft after locking triggers a subtle drift banner linking back to **Sign-Off & Diff**.
- **Zero Hanging Requests:** Backend calls use a 6-second `AbortController` timeout (2.5s for health checks) and fall back cleanly to offline analysis on timeout, network failure, or `429` rate limits.
- **Automated GitHub Actions CI & Pages Deployment:** Active on `main` via `.github/workflows/ci.yml` (Node 22 tests, benchmark, build + Python 3.12 `pytest` & benchmark) and `.github/workflows/deploy.yml` (publishes `dist/` to https://vritika110.github.io/BriefReady/).

---

## Deployment Notes

- **Frontend (Static — GitHub Pages / Vercel / Netlify):** Uses `base: './'` in `vite.config.ts` so `dist/` deploys cleanly to any subpath or root domain. Copy `docs/github-pages-deploy.yml.example` to `.github/workflows/deploy.yml` to enable automatic GitHub Pages publishing.
- **Backend (Optional — Render / Railway / Fly.io):** Deploy with start command `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`, set `BRIEFREADY_CORS_ORIGINS` to your deployed frontend origin, and optionally configure `GEMINI_API_KEY` or `OPENAI_API_KEY`.

---

## Roadmap (Post-Round 3)

| Release | Milestone | Why It Matters |
| :--- | :--- | :--- |
| **v0.4** | **Hosted Collaborative Sign-Off Links** | Replace URL-hash storage limits with optional encrypted server-backed share links and client approval confirmation receipts (email/timestamp). |
| **v0.5** | **Live LLM Benchmark Comparison Harness** | Run `benchmark/cases.json` side-by-side across Deterministic vs. Gemini Flash vs. GPT-4o-mini with latency, cost-per-brief, and grounding-rejection charts. |
| **v0.6** | **Multi-Language & Voice-Note Intake** | Accept Hinglish / regional client messages and transcribed WhatsApp voice notes directly into the same evidence-first pipeline. |
| **v1.0** | **Team Workspaces & CRM/Docs Export** | Reusable domain templates, agency revision history, Notion/Linear/Google Docs export, and role-based team approvals. |

---

## Submission Integrity & Known Scope Notes

- **Live LLM mode requires your own API key** (`GEMINI_API_KEY` or `OPENAI_API_KEY` in `backend/.env`). No secret keys are committed to this repository; when no key is set, the backend runs its deterministic Stage 2 fallback behind the same Stage 3 Grounding Gate.
- **URL hash snapshots vs. very large briefs:** Browsers/messaging apps can truncate extremely long URLs, so when a snapshot exceeds the safe hash threshold the UI explicitly recommends **Download `.json`** export/import.
- **Local persistence:** Drafts persist in browser `localStorage` per device (no accounts/cloud database required).
- All benchmark requests and sample chats are synthetic prompts containing no real customer personal data.

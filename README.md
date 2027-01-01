<p align="center">
  <img src="docs/visuals/hero.svg" alt="Proofline — Ask anything. Prove everything. Team Cupcake, Quackathon 2026" width="100%">
</p>

<p align="center">
  <a href="https://proofline-web-2026.onrender.com"><b>Launch live demo</b></a> ·
  <a href="https://proofline-api-2026.onrender.com/docs">API documentation</a> ·
  <a href="https://proofline-api-2026.onrender.com/health">System health</a>
</p>

# Proofline — Quackathon 2026

<p align="center">
  <a href="https://vimeo.com/1258974971?share=copy&amp;fl=sv&amp;fe=ci" title="Watch the Proofline Quackathon demo">
    <img src="docs/visuals/demo-video.svg" alt="Play the Proofline Quackathon 2026 demo video" width="720">
  </a>
</p>
<p align="center">
  <a href="https://vimeo.com/1258974971?share=copy&amp;fl=sv&amp;fe=ci"><strong>▶ Watch the demo video</strong></a> &nbsp;·&nbsp;
  <a href="https://proofline-web-2026.onrender.com"><strong>🚀 Try Proofline live</strong></a> &nbsp;·&nbsp;
  <a href="#try-it-as-a-judge"><strong>🧪 Follow the judge walkthrough</strong></a>
</p>

> **The challenge:** AI can give a convincing answer without showing whether its evidence actually supports it. **The breakthrough:** Proofline separates discovery, saved source passages, generated explanations, and exact-quotation verification—so users can distinguish traceable evidence from unverified synthesis.


> **One-line pitch:** Proofline turns AI research into inspectable evidence. Discover real sources with Produck, extract their original passages, generate explanations, and verify quotations against saved snapshots.

**Team Cupcake:** Manu · Abhiram · Gowri

## Quackathon judging evidence

**January 1 matched Produck replay audit:** all three saved workflow plans passed 62/62 backend tests and 4/4 targeted regressions, but all three Produck journey records remain unverified. The full [sanitized audit report](docs/produck-audit.md) includes the matched-run methodology, check transcripts, timing boundaries, exclusions, and final journey listing.

| Matched independent task pair | Cold agent | Produck replay | Tests per run | Targeted regressions | Turns per run |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 22.030 s | 31.394 s | 62/62 | 4/4 | 1 |
| 2 | 24.810 s | 34.297 s | 62/62 | 4/4 | 1 |
| 3 | 18.813 s | 35.707 s | 62/62 | 4/4 | 1 |
| **Mean** | **21.884 s** | **33.799 s** | **62/62** | **4/4** | **1** |

**No reuse lift was observed.** Replay averaged 11.915 s longer (about 54% slower) with identical test pass rates and agent turns. The six independent Codex sessions used the same archived backend commit [`9569e94`](https://github.com/Manu577228/Produck2026/commit/9569e94c5be7f71fb45dbb333f7d1eada6e943ff), harness settings, and independently provisioned loopback API and PostgreSQL test databases. Timing runs from Codex launch to process exit, including plan reading and checks in replay; setup, plan generation and teardown were excluded. Shared host and model caches were not flushed. Three pairs on one task cannot establish a general performance effect.

An earlier comparison on the prepared environment had 62/62 tests and one agent turn in each arm, with test-process-only times of 1.112 s (independent) and 1.110 s (replay). That was not a strictly cold run, and its separately recorded 1.688 s and 51.72 s wall timers used different scopes. It is retained as historical context rather than pooled with the matched audit. The newer 63-test CI results below are on different commits and are not additional replay measurements.

### Latest engineering validation

On commit [`9fe6dcf`](https://github.com/Manu577228/Produck2026/commit/9fe6dcf7d13d9e480b6674ee4fa36a67df82ccb6), the [backend CI run](https://github.com/Manu577228/Produck2026/actions/runs/53021410604) passed **63/63 tests in 1.855 s** (unittest execution time, not agent wall time). The [frontend CI run](https://github.com/Manu577228/Produck2026/actions/runs/53021410506) passed dependency installation, type checking and production build. Both hosted services were deployed from that commit. These independent CI results are product-quality evidence, not additional Produck replay measurements.

**January 1 release validation:** [PR #15](https://github.com/Manu577228/Produck2026/pull/15) enables the Playwright browser smoke suite in CI; [PR #16](https://github.com/Manu577228/Produck2026/pull/16) fixes cancellation of delayed camera permission and stops abandoned media streams. The [final main-branch browser run](https://github.com/Manu577228/Produck2026/actions/runs/53101675942) passed all 18 scenario groups with no unexpected JavaScript or HTTP errors. The [matching backend run](https://github.com/Manu577228/Produck2026/actions/runs/53101675946) passed 63/63 tests in 1.919 s. Camera permissions and cancellation are covered with a simulated stream; real hand detection requires camera hardware.

[PR #17](https://github.com/Manu577228/Produck2026/pull/17) pins React Router to 7.18.8 and updates its lockfile. Its [frontend CI](https://github.com/Manu577228/Produck2026/actions/runs/53101996316) passed the production build and all 18 browser scenario groups; npm reported zero known frontend dependency vulnerabilities at the time of the run. The [backend CI](https://github.com/Manu577228/Produck2026/actions/runs/53101996351) passed 63/63 tests in 1.632 s. These are CI and dependency-audit results, not a comprehensive security audit or a Produck replay measurement.

### Workflow verification

The January 1 Mac audit ran the actual three saved personal v1 plans. `produck doctor` reported 17 passes and one historical Codex task warning. The local suites all passed; every Produck CLI check returned `ASK` (exit 2), with zero automated passes and zero failures. The team's manual assessment is separate from platform-recorded verification. No timeout occurred in this audit. Prior attempts had a hosted HTTP 504 and a 300-second save-review timeout.

| Produck journey v1 | Platform status | Successful runs |
| --- | --- | ---: |
| `backend-regression-testing` | Unverified | 0 |
| `backend-workflow-replay` | Unverified | 1 |
| `saved-workflow-verification` | Unverified | 0 |

The status and run counts were unchanged after the audit. See [the audit report](docs/produck-audit.md) for the observed check outputs. Additional platform verification through the supported workflow review process or executable checks remains outstanding.

**Theme:** the organizer's [event page](https://hack.produck.dev/quack/) says the actual theme was announced on Discord at kickoff. The exact announcement has not been independently recovered. Proofline addresses live web intelligence through source discovery, extraction and verifiable provenance; this describes the product’s scope rather than independently confirming the announced theme.

### Hosted demo

The deployed guest session returned five web results, five saved passages and four checked citations for “How do vector databases work?” Opening the first citation confirmed that its quotation matched the saved text. The optional palm gesture failed in the test browser, but research remained available. The Vimeo walkthrough previously played successfully. A subsequent access check encountered a human-verification screen; the local saved copy was independently measured at 3:00.041 (video track 3:00.000). A separate under-three-minute backup has been prepared; the existing Vimeo upload has not been replaced.

**January 1 follow-up smoke test:** the deployed research page returned 5 saved passages and 4 checked citations for the vector-database question (1.82 s across measured saved retrieval and answer/citation stages, no fresh web search). Opening a citation reported an exact match to the stored quotation. A separate fresh search for FastAPI request-body validation returned 5 web results; one inspected result yielded 0 matching passages and another yielded 3 matching passages. This confirms the search, extraction, AI answer, citation and explicit no-match paths on the tested deployment, not a guarantee for every query or provider. Nova surfaced context-specific guidance for the success and no-match states.

**Final frontend deployment:** Render reports commit [`7630509`](https://github.com/Manu577228/Produck2026/commit/7630509bddd885cf7ad62a3f544d8f7b4f628cc1) live. The backend health endpoint responded `{"status":"ok","service":"proofline-evidence-api"}`; backend application code was unchanged. A new live research request returned five saved passages, four checked Groq citations, and 1.07 s across measured stages. Opening the first citation confirmed an exact match to the saved source text. This was a saved-evidence run, not a fresh web search or a Produck replay measurement.

### Project submission summary

**Proofline** is Team Cupcake's evidence-first AI research workspace. Researchers discover sources through Produck, extract and save original passages, ask an AI question, inspect checked citations and compare supporting evidence across domains. When there is insufficient evidence or no checked quotation, the app explicitly labels the limitation instead of presenting unsupported synthesis as verified. Nova guides the research flow, and users can export a research report.

Produck is used in two distinct ways: hosted search and extraction in the application, and local Codex/MCP workflow replay for development validation. The team recorded passing local regression replay runs, but no measured reuse lift and no platform-recorded verification for the three saved workflows; see the matched audit above.

- Repository: https://github.com/Manu577228/Produck2026
- Live application: https://proofline-web-2026.onrender.com
- Demo video: https://vimeo.com/1258974971
- Team: Cupcake (Manu, Abhiram, Gowri)

This is the prepared project write-up, not confirmation that the organizer received a final form submission.

### Judges: start here

| What to evaluate | Where to see it |
| --- | --- |
| **Problem & impact** | AI answers can sound authoritative without evidence. Proofline makes their provenance inspectable. |
| **Innovation** | Separates source discovery, original evidence, generated explanation, and citation checking rather than treating an AI answer as proof. |
| **Produck integration** | Live web discovery and extraction are central to the workflow; local MCP and hosted API paths are implemented. |
| **Demo video** | [Watch the published Vimeo walkthrough](https://vimeo.com/1258974971) and follow the on-screen workflow. |
| **Working product** | [Open the deployed workspace](https://proofline-web-2026.onrender.com), perform a search, inspect evidence, verify a citation, and export a report. |
| **Engineering** | FastAPI, PostgreSQL snapshots and full-text search, guest ownership, structured AI claims, rate limits and CI. |
| **Honesty** | Checked quotations prove textual provenance; unsupported model or search synthesis is clearly labeled unverified. |

**Watch the [Proofline demo video](https://vimeo.com/1258974971)**, then follow the workflow below. For the live site, allow a short backend warm-up if needed.

<p align="center">
  <img src="docs/visuals/judge-walkthrough.svg" alt="Eight-step judge walkthrough: enter, discover, inspect, verify, save, ask, report, Nova" width="100%">
</p>

**Navigation:** [Problem](#the-problem) · [Features](#what-we-built) · [Architecture](#how-proofline-works) · [Produck](#produck-integration) · [Run locally](#run-locally) · [Testing](#testing-and-reliability) · [Team](#team-cupcake)

## The problem

AI makes information easy to generate, but difficult to audit. A plausible answer may contain unsupported claims, invented citations, or outdated information. Traditional search, meanwhile, leaves users to manually collect, compare and organize evidence across dozens of tabs.

**Proofline bridges the gap between AI answers and reproducible evidence.** It gives researchers a workspace to discover web sources, extract original passages, build a searchable evidence library, verify quotations against stored text, and generate research reports without pretending that unsupported answers are verified.

## What we built

<p align="center"><img src="docs/visuals/why-proofline.svg" alt="Why Proofline stands out: real discovery, provenance, uncertainty, research experience" width="100%"></p>

| Feature | What it does |
| --- | --- |
| 🔎 **Produck-powered web discovery** | Searches the web, ranks results by relevance and authority, and offers role, publication-date and result-count filters. |
| 📑 **Evidence extraction** | Inspects selected sources and stores meaningful passages rather than relying only on short search snippets. |
| 🧾 **Citation verification** | Reopens a citation and checks that its source URL and exact saved text agree with the stored snapshot. |
| 🤖 **Evidence-aware AI research** | Searches saved passages first, optionally discovers web results and extracts sources, then generates explanations with checked quotations when available. |
| ⚠️ **Transparent AI fallback** | General knowledge or search-provider synthesis is explicitly labeled unverified when supporting citations cannot be checked. |
| 📚 **Research library** | Saves sources for later retrieval and inspection; supports source deletion and research history. |
| 🎙️ **Nova guide** | Contextual video-based assistant with guided explanations, research-state feedback and accessible voice input where supported by the browser. |
| ✋ **Guest palm gesture** | An optional interactive open-palm gesture using browser-side hand landmarks. It unlocks the guest experience; it is not biometric identity verification. |
| 📄 **Research reports** | Review findings, supporting passages and source links, and print or save the report as PDF. |
| 🎨 **Product experience** | Responsive React workspace, theme switching, motion, illustrated empty states, Hugeicons and clear error handling. |

## Try it as a judge

1. Open [Proofline](https://proofline-web-2026.onrender.com). The hosted backend may need a short warm-up.
2. Start a guest session and, if desired, try the palm gesture (camera permission is required; landmarks are processed in the browser).
3. Open **Web search**. Search for `How does FastAPI validate request bodies?` with the Engineering role and Any time freshness.
4. Choose a result and inspect its evidence. Read the extracted text and select **Verify citation**.
5. Open **Saved sources** to revisit the evidence library.
6. Go to **Research**, ask a question, and optionally enable web search and automatic extraction.
7. Review the AI answer, supporting passages, verification status and Nova's guidance. Save a report using the print/PDF action.

**Demo video:** [Watch the Proofline walkthrough on Vimeo](https://vimeo.com/1258974971). Explore the guest experience, web discovery, citation checks, saved library, AI research, report export, and Nova; the live application above is the interactive demonstration.

> The hosted demo depends on configured providers and available quotas. A search or model failure is surfaced as a status or warning rather than disguised as verified evidence.

## How Proofline works

<p align="center">
  <img src="docs/visuals/architecture.svg" alt="Architecture showing React, FastAPI, Produck providers, PostgreSQL, language models, citation verification and response states" width="100%">
</p>

**Request path:** React → FastAPI → saved-evidence retrieval or consented Produck discovery → stored source text → AI interpretation → citation checks → clearly labeled result.

- **Frontend:** presents research, library, Nova, evidence and report workflows.
- **API:** validates requests, manages sessions and orchestrates search and extraction.
- **Produck:** searches and retrieves candidate source material through authorized provider routes.
- **Database:** preserves source snapshots and exact offsets for reproducible citation checks.
- **AI layer:** generates explanations and checks the supporting quotation; it never makes a short search snippet a verified citation.
- **Result states:** checked quotations, unverified synthesis, or an explicit unavailable/insufficient-evidence message.

### Evidence lifecycle

<p align="center"><img src="docs/visuals/evidence-flow.svg" alt="Discover, inspect, store, generate, verify: the evidence lifecycle" width="100%"></p>

- **Discover:** Produck obtains candidate URLs; snippets are treated as discovery data, not verified citations.
- **Inspect:** Retrieve source text, reject unusable extracts and store a snapshot with original passage offsets.
- **Retrieve:** PostgreSQL full-text search and bounded ranking surface passages relevant to a question.
- **Generate:** The language model receives selected passages as untrusted data and returns structured claims with quotations.
- **Verify:** Proofline compares quotations with the original saved passage and reopens the citation before attaching it to an answer.
- **Review:** A quotation match proves textual provenance, not that a statement is true. Users can inspect the underlying evidence and decide whether the interpretation is supported.

## Produck integration

Produck is a core part of the source-discovery workflow, not simply a branding integration.

- **Hosted:** The backend uses the official [Produck API](https://agentic.tryproduck.com/quickstart), discovering and invoking the basic Tavily search and extract routes. Supported extraction fallback paths are handled by the backend.
- **Local:** The launcher discovers the installed Produck MCP tools and connects the local process to FastAPI over an authenticated WebSocket.
- **Consent and scope:** Web research is opt-in in automatic research; saved-source retrieval can operate without a live web provider.
- **Graceful degradation:** Provider authorization, quota, and extraction failures are handled explicitly. A genuine provider-generated search answer may be shown as unverified; short snippets are never presented as verified page extracts.

See [hosted_produck.py](app/hosted_produck.py), [transport.py](app/transport.py), [discovery.py](app/discovery.py) and [auto_research.py](app/auto_research.py).

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript/JavaScript, Vite, CSS/Tailwind, Motion, Hugeicons |
| Backend | Python 3.12, FastAPI, Pydantic |
| Data | PostgreSQL 16, full-text search, versioned SQL migrations, Neon-compatible database configuration |
| Search and extraction | Produck hosted API / MCP, Tavily, supported extraction alternatives |
| AI synthesis | Groq or local Ollama, structured claim generation, exact-quote checking |
| Guide and interaction | Nova contextual media, browser voice input, MediaPipe Hands |
| Deployment | Render static site and API service |
| Testing | Python unittest, Playwright smoke tests, GitHub Actions |

## Run locally

### Prerequisites

- Git, Docker Desktop, Python 3.12+
- Node.js 20+ and npm
- A configured Produck connection for live discovery; Groq credentials or local Ollama for AI generation

```bash
git clone https://github.com/Manu577228/Produck2026.git
cd Produck2026
cp .env.example .env
docker compose up -d --build
```

In another terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). API Swagger is available at [localhost:8000/docs](http://localhost:8000/docs).

**Local Produck MCP:** On a Mac with the Produck plugin linked, use the launcher instead of starting a duplicate API stack:

```bash
bash scripts/produck.sh
```

Keep that terminal running. When it reports that Produck is connected, try:

```bash
python3 scripts/search.py "How does FastAPI validate request bodies?" --role engineering
```

**Run Python directly:** With a PostgreSQL database available, create a virtual environment and run:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m app.migrate
python -m uvicorn app.main:app --reload
```

## Configuration and deployment

Keep backend secrets in environment variables; never commit a real `.env` or expose credentials through a Vite variable.

| Environment variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection; pooled Neon connection supported. |
| `DATABASE_URL_UNPOOLED` | Direct connection for migration jobs on the same database. |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins. |
| `APP_ENV` | Set to `production` for hosted production behavior. |
| `EVIDENCE_API_KEY` | Backend API key; required in production. |
| `SESSION_SIGNING_KEY` | Secret of at least 32 characters for production guest sessions. |
| `RATE_LIMIT_ENABLED` | Enables rate-limit middleware when set to `true`. |
| `PRODUCK_API_KEY` | Hosted Produck credential; server-side only. |
| `PRODUCK_API_BASE_URL` | Official hosted base URL; defaults to `https://agentic.tryproduck.com/api/v1`. |
| `AI_PROVIDER` | `groq` or `ollama`; defaults to Groq if a key is present. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Groq credentials and selected model. |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Local Ollama service and model when using Ollama. |
| `VITE_API_URL` | Public API URL for the frontend build (not a secret). |

The repository is deployed to Render as a Python API and a static Vite frontend. Apply database migrations before starting the API. Build the frontend from `frontend/` with `npm ci && npm run build`, publish `dist/`, and configure SPA routing to serve `index.html` for client-side routes. Configure the API's CORS origin to match the deployed frontend.

Do not expose the local connector or its credentials to the public network. Hosted search uses the server-side Produck integration.

## API reference

Interactive reference: [Swagger](http://localhost:8000/docs). Obtain a guest session as required; use the configured `X-API-Key` where API-key enforcement is enabled.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/health` | Backend/database availability |
| POST | `/v1/session` | Establish a signed guest session |
| GET | `/v1/produck/status` | Connector status |
| POST | `/v1/find` | Discover and rank source URLs |
| POST | `/v1/inspect` | Extract, save and inspect source evidence |
| POST | `/v1/open` | Reopen a citation against saved text |
| POST | `/v1/sources` | Add a supplied source |
| GET | `/v1/sources` | List saved sources |
| DELETE | `/v1/sources/{source_id}` | Delete a source and its passages |
| POST | `/v1/answer` | Retrieve supporting saved passages |
| POST | `/v1/research` | Research using saved evidence, optional web search and AI synthesis |

### Reproduce a citation without a web provider

Use Swagger to add this fictional test source via `POST /v1/sources`:

```json
{
  "url": "https://example.com/orbit/exports",
  "title": "Orbit export guide",
  "content": "Orbit exports are available as CSV or JSON. Download links expire after 24 hours.",
  "published_at": "2026-12-01"
}
```

Then call `POST /v1/answer` with:

```json
{"question": "When do download links expire?", "limit": 3}
```

The matching passage should include **Download links expire after 24 hours.** Reopen its citation ID and URL via `POST /v1/open`. This demonstrates extraction-independent provenance verification against a known saved snapshot.

## Repository structure

```text
Produck2026/
├── app/                 FastAPI services, search, ranking, AI and session logic
├── frontend/            React workspace, Nova, UI assets and smoke tests
├── migrations/          Versioned PostgreSQL schema and passage indexing
├── scripts/             Local Produck connector and command-line research
├── tests/               API, security, evidence and reliability tests
├── .github/workflows/   Backend and frontend CI
├── Dockerfile
├── docker-compose.yml
└── README.md
```

## Testing and reliability

Backend (with a working test PostgreSQL instance):

```bash
python -m pip install -r requirements-test.txt
python -m app.migrate
python -m unittest discover -s tests -v
```

Frontend:

```bash
cd frontend
npm ci
npm run build
npx playwright install chromium
npm run smoke
```

The repository includes tests for API integration, evidence checking, request limits and streaming, session ownership, production authentication, rate limiting, connector security, language/ranking behavior and frontend workflows. See [GitHub Actions](https://github.com/Manu577228/Produck2026/actions) for backend and frontend runs. The local replay measurements, CI runs with mocked browser providers, and hosted smoke checks are reported separately above.

## Trust, privacy and known limitations

- Source text is untrusted. Pattern filters and model instructions reduce prompt-injection risk but cannot eliminate it.
- Citation verification means exact text matches a saved extract, not that a claim is correct or that the live page has remained unchanged.
- Dated web search prefers provider-reported publication dates inside the requested window. If the provider supplies no confirmed dated matches, undated leads may be shown with an explicit unverified-date label; known out-of-window results remain excluded. Saved-evidence date filters remain strict.
- Guest sessions isolate saved research by signed session ownership. Palm gesture detection is browser-side interaction, not proof of a person's identity.
- Search, extraction, and AI generation depend on external provider availability, rate limits and access. Unverified answers are deliberately labeled.
- The current project is a hackathon prototype, not a production-grade fact-checking or biometric authentication system.

## What we would build next

- Claim-level evidence entailment and contradiction detection across independent sources.
- Better multilingual ranking, source diversification and evaluation datasets.
- Durable background research jobs and more robust provider observability.
- Optional account-based research libraries and collaborative workspaces.

## Team Cupcake

<p align="center"><img src="frontend/src/components/history-ducks.gif" alt="Animated Proofline ducks" width="240"></p>

**Manu · Abhiram · Gowri**

Built for Quackathon 2026.

Special thanks to Produck and the open-source ecosystem powering the project. Illustration attribution is documented in [the asset license](frontend/public/illustrations/LICENSE-getillustrations.txt).

---

<div align="center">

**Proofline — Research with evidence.** 🐣

*An answer is only the beginning. The evidence is what makes it useful.*

</div>

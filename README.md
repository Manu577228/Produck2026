<p align="center"><img src="docs/visuals/hero.svg" alt="Proofline: Ask anything. Prove everything." width="100%"></p>

<p align="center">
  <a href="https://proofline-web-2026.onrender.com"><img src="https://img.shields.io/badge/Live_demo-Open_Proofline-ffd65a?style=for-the-badge&labelColor=22233e" alt="Live demo"></a>
  <a href="https://vimeo.com/1258974971"><img src="https://img.shields.io/badge/Video-Watch_the_demo-c4b0ff?style=for-the-badge&labelColor=22233e" alt="Demo video"></a>
  <a href="https://proofline-api-2026.onrender.com/docs"><img src="https://img.shields.io/badge/API-Swagger_docs-a9ecd0?style=for-the-badge&labelColor=22233e" alt="API docs"></a>
  <a href="https://proofline-api-2026.onrender.com/health"><img src="https://img.shields.io/badge/System-Health-ffb1c4?style=for-the-badge&labelColor=22233e" alt="System health"></a>
</p>

# Proofline

**AI answers sound confident whether or not the evidence backs them. Proofline lets you check.** It discovers sources through Produck, saves their original passages, asks a language model for claims with quotations, and verifies each quotation against the saved text. Anything it cannot check is labelled unverified.

<p align="center"><img src="docs/visuals/product-tour.gif" alt="Product tour: ask, check a citation, search evidence, export a report" width="92%"></p>

<p align="center"><sub>Real interface, captured from the browser test suite with sample data.</sub></p>

## Judging scorecard

<p align="center"><img src="docs/visuals/judging.svg" alt="Product quality, verified build trace and reuse lift with current evidence" width="100%"></p>

| Criterion | What we can show | Proof |
| --- | --- | --- |
| **Product quality** | Deployed product, 63/63 backend tests, 18 browser scenario groups | [Backend CI](https://github.com/Manu577228/Produck2026/actions/runs/53101996351) · [Frontend CI](https://github.com/Manu577228/Produck2026/actions/runs/53101996316) |
| **Verified build trace** | Harness paired and local suites pass. Platform verification is **not yet recorded** | [Audit report](docs/produck-audit.md) |
| **Reuse lift** | Measured with matched pairs. **No lift observed** | [Method and transcripts](docs/produck-audit.md) |

## Try it in 90 seconds

1. Open [Proofline](https://proofline-web-2026.onrender.com) and start a guest session. The backend may need a short warm-up.
2. In **Web search**, ask `How does FastAPI validate request bodies?`
3. Inspect a result, then select **Verify citation**. This is the core idea.
4. In **Research**, ask a question with web search and extraction enabled.
5. Read the verification labels, then print or save the report as PDF.

The palm gesture is optional and research works without it. Live results depend on provider availability and quotas.

<p align="center"><a href="https://vimeo.com/1258974971"><img src="docs/visuals/demo-video.svg" alt="Watch the Proofline demo" width="100%"></a></p>

## What makes it different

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

## How it works

<p align="center"><img src="docs/visuals/evidence-flow.svg" alt="Discover, inspect, store, generate, verify" width="100%"></p>

> A matching quotation proves **where the text came from**, not that the claim is true.

<p align="center"><img src="docs/visuals/architecture.svg" alt="System architecture" width="100%"></p>

```mermaid
sequenceDiagram
    actor U as Researcher
    participant A as FastAPI
    participant P as Produck
    participant D as PostgreSQL
    participant M as Language model
    U->>A: Ask a question
    A->>D: Search saved passages
    opt Web search enabled and evidence is insufficient
        A->>P: Discover and extract
        A->>D: Save snapshot and offsets
    end
    A->>M: Question and selected passages
    M-->>A: Claims with quotations
    A->>D: Compare each quotation
    alt Quotation matches
        A-->>U: Answer with checked citation
    else Cannot be checked
        A-->>U: Labelled unverified or insufficient
    end
```

## Produck integration

Produck is a core part of the source-discovery workflow, not simply a branding integration.

- **Hosted:** The backend uses the official [Produck API](https://agentic.tryproduck.com/quickstart), discovering and invoking the basic Tavily search and extract routes. Supported extraction fallback paths are handled by the backend.
- **Local:** The launcher discovers the installed Produck MCP tools and connects the local process to FastAPI over an authenticated WebSocket.
- **Consent and scope:** Web research is opt-in in automatic research; saved-source retrieval can operate without a live web provider.
- **Graceful degradation:** Provider authorization, quota, and extraction failures are handled explicitly. A genuine provider-generated search answer may be shown as unverified; short snippets are never presented as verified page extracts.

See [hosted_produck.py](app/hosted_produck.py), [transport.py](app/transport.py), [discovery.py](app/discovery.py) and [auto_research.py](app/auto_research.py).

## Reuse lift, measured honestly

<p align="center"><img src="docs/visuals/benchmark.svg" alt="Cold agent versus Produck replay across three pairs" width="100%"></p>

**Replay averaged 11.915 s longer (about 54% slower), with identical pass rates and turns.** Replay timings include reading the plan and running its checks. Six independent Codex sessions used the same backend commit [`9569e94`](https://github.com/Manu577228/Produck2026/commit/9569e94c5be7f71fb45dbb333f7d1eada6e943ff) with fresh API and database instances. Shared host and model caches were not flushed, and three pairs on one task cannot establish a general effect.

| Produck journey v1 | Platform status | Successful runs |
| --- | --- | ---: |
| `backend-regression-testing` | Unverified | 0 |
| `backend-workflow-replay` | Unverified | 1 |
| `saved-workflow-verification` | Unverified | 0 |

`produck doctor` reported 17 passes and one historical task warning. Every CLI check returned `ASK` (exit 2), with no automated passes or failures. [Read the full audit](docs/produck-audit.md).

## Engineering proof

- **Tests:** 63/63 backend tests and all 18 browser scenario groups passed in CI.
- **Security basics:** signed guest sessions, rate limits, production API key, untrusted-source handling.
- **Failure handling:** provider, quota and extraction errors are shown, never dressed up as evidence.

<details>
<summary><b>Release validation log and hosted smoke tests</b></summary>
<br>

#### Latest engineering validation

On commit [`9fe6dcf`](https://github.com/Manu577228/Produck2026/commit/9fe6dcf7d13d9e480b6674ee4fa36a67df82ccb6), the [backend CI run](https://github.com/Manu577228/Produck2026/actions/runs/53021410604) passed **63/63 tests in 1.855 s** (unittest execution time, not agent wall time). The [frontend CI run](https://github.com/Manu577228/Produck2026/actions/runs/53021410506) passed dependency installation, type checking and production build. Both hosted services were deployed from that commit. These independent CI results are product-quality evidence, not additional Produck replay measurements.

**January 1 release validation:** [PR #15](https://github.com/Manu577228/Produck2026/pull/15) enables the Playwright browser smoke suite in CI; [PR #16](https://github.com/Manu577228/Produck2026/pull/16) fixes cancellation of delayed camera permission and stops abandoned media streams. The [final main-branch browser run](https://github.com/Manu577228/Produck2026/actions/runs/53101675942) passed all 18 scenario groups with no unexpected JavaScript or HTTP errors. The [matching backend run](https://github.com/Manu577228/Produck2026/actions/runs/53101675946) passed 63/63 tests in 1.919 s. Camera permissions and cancellation are covered with a simulated stream; real hand detection requires camera hardware.

[PR #17](https://github.com/Manu577228/Produck2026/pull/17) pins React Router to 7.18.8 and updates its lockfile. Its [frontend CI](https://github.com/Manu577228/Produck2026/actions/runs/53101996316) passed the production build and all 18 browser scenario groups; npm reported zero known frontend dependency vulnerabilities at the time of the run. The [backend CI](https://github.com/Manu577228/Produck2026/actions/runs/53101996351) passed 63/63 tests in 1.632 s. These are CI and dependency-audit results, not a comprehensive security audit or a Produck replay measurement.

#### Hosted demo

The deployed guest session returned five web results, five saved passages and four checked citations for “How do vector databases work?” Opening the first citation confirmed that its quotation matched the saved text. The optional palm gesture failed in the test browser, but research remained available.

**January 1 follow-up smoke test:** the deployed research page returned 5 saved passages and 4 checked citations for the vector-database question (1.82 s across measured saved retrieval and answer/citation stages, no fresh web search). Opening a citation reported an exact match to the stored quotation. A separate fresh search for FastAPI request-body validation returned 5 web results; one inspected result yielded 0 matching passages and another yielded 3 matching passages. This confirms the search, extraction, AI answer, citation and explicit no-match paths on the tested deployment, not a guarantee for every query or provider. Nova surfaced context-specific guidance for the success and no-match states.

**Final frontend deployment:** Render reports commit [`7630509`](https://github.com/Manu577228/Produck2026/commit/7630509bddd885cf7ad62a3f544d8f7b4f628cc1) live. The backend health endpoint responded `{"status":"ok","service":"proofline-evidence-api"}`; backend application code was unchanged. A new live research request returned five saved passages, four checked Groq citations, and 1.07 s across measured stages. Opening the first citation confirmed an exact match to the saved source text. This was a saved-evidence run, not a fresh web search or a Produck replay measurement.

</details>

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

## Run it yourself

<details>
<summary><b>Local setup</b></summary>
<br>

#### Prerequisites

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

</details>

<details>
<summary><b>Configuration and deployment</b></summary>
<br>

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

</details>

<details>
<summary><b>API reference and offline citation check</b></summary>
<br>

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

#### Reproduce a citation without a web provider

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

</details>

<details>
<summary><b>Repository structure</b></summary>
<br>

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

</details>

<details>
<summary><b>Running the tests</b></summary>
<br>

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

</details>

## Limitations

- Source text is untrusted. Pattern filters and model instructions reduce prompt-injection risk but cannot eliminate it.
- Citation verification means exact text matches a saved extract, not that a claim is correct or that the live page has remained unchanged.
- Dated web search prefers provider-reported publication dates inside the requested window. If the provider supplies no confirmed dated matches, undated leads may be shown with an explicit unverified-date label; known out-of-window results remain excluded. Saved-evidence date filters remain strict.
- Guest sessions isolate saved research by signed session ownership. Palm gesture detection is browser-side interaction, not proof of a person's identity.
- Search, extraction, and AI generation depend on external provider availability, rate limits and access. Unverified answers are deliberately labeled.
- The current project is a hackathon prototype, not a production-grade fact-checking or biometric authentication system.

## What comes next

- Claim-level evidence entailment and contradiction detection across independent sources.
- Better multilingual ranking, source diversification and evaluation datasets.
- Durable background research jobs and more robust provider observability.
- Optional account-based research libraries and collaborative workspaces.

## Team Cupcake

<p align="center"><img src="docs/visuals/team-ducks.gif" alt="Animated Proofline ducks" width="220"></p>
<p align="center"><b>Manu · Abhiram · Gowri</b><br>Built for Quackathon 2026, with thanks to Produck and the open-source community.<br><sub>Illustration credits: <a href="frontend/public/illustrations/LICENSE-getillustrations.txt">asset license</a></sub></p>
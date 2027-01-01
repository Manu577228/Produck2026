<div align="center">

# Proofline

### Research with receipts — built for inspectable, evidence-first AI.

**An evidence-first AI research workspace that connects answers to inspectable source passages.**

[Live app](https://proofline-web-2026.onrender.com) · [API reference](https://proofline-api-2026.onrender.com/docs) · [Demo video](https://drive.google.com/file/d/1YJ8_EecBea0GjPmQal4BxbfK4yt40hEF/view?usp=drive_link) · [Documentation](docs/README.md)

![Proofline research workflow](docs/visuals/hero.svg)

</div>

## Produck services and integration evidence — for judges

Proofline uses **Produck hosted REST** and **local Produck MCP** as integration paths. The repository includes the following service-specific adapters or route handling. **Implemented does not mean every provider is configured, exercised in the demo, or guaranteed available.**

| Service | Implementation / use | Source |
| --- | --- | --- |
| **Tavily** | Hosted/MCP web search and source extraction | [Hosted transport](app/hosted_produck.py), [discovery](app/discovery.py) |
| **Serper** | Alternate search and freshness-aware discovery | [Adapter](app/produck_serper.py) |
| **Firecrawl** | Hosted page scraping | [Hosted transport](app/hosted_produck.py) |
| **Jina** | Alternative page extraction | [Hosted transport](app/hosted_produck.py) |
| **Exa** | Search provider adapter | [Adapter](app/produck_exa.py) |
| **Crossref** | Scholarly metadata | [Adapter](app/produck_crossref.py) |
| **OpenAlex** | Scholarly works lookup | [Hosted transport](app/hosted_produck.py) |
| **Wikipedia** | Encyclopedic information | [Adapter](app/produck_wikipedia.py) |
| **GitHub** | Repository information | [Adapter](app/produck_github.py) |
| **CoinGecko** | Market data | [Adapter](app/produck_coingecko.py) |
| **AssemblyAI** | Audio/speech integration | [Adapter](app/produck_assemblyai.py) |
| **ElevenLabs** | Text-to-speech route handling | [Hosted transport](app/hosted_produck.py) |
| **Media services** | Media-specific provider integration | [Adapter](app/produck_media.py) |

**Produck capabilities exposed:** read-only service catalog (`GET /v1/produck/catalog`), route search (`GET /v1/produck/routes`), route details (`GET /v1/produck/routes/{route_id}`), plus provider discovery and invocation. Catalog entries are not proof of working authorization.

**Saved Produck workflow variants:** `backend-regression-testing`, `backend-workflow-replay`, and `saved-workflow-verification`. The [historical audit](docs/produck-audit.md) reports **62/62 backend tests** and **4/4 targeted regression tests**, but all three journey records remained **unverified**. CLI checks requested manual judgment rather than reporting automated passes; the small replay comparison did **not** show a speedup.

## Judge's evaluation guide

*Organized by common hackathon dimensions; the event's official rubric has not been provided.*

| Judging dimension | What to assess | Direct evidence |
| --- | --- | --- |
| **Problem & impact** | AI answers need inspectable source passages, not merely fluent prose and links | [Problem statement](#why-proofline), [live workspace](https://proofline-web-2026.onrender.com) |
| **Innovation** | Passage-level provenance, quotation checks, explicit unverified states | [Evidence checker](app/evidence_check.py), [ranking](app/ranking.py) |
| **Produck utilization** | Hosted and MCP connectors, multiple provider adapters, auditable workflow reuse | [Produck services](#produck-services-and-integration-evidence--for-judges), [audit](docs/produck-audit.md) |
| **Technical complexity** | React + FastAPI + PostgreSQL + provider routing + AI synthesis | [Architecture](docs/README.md), [API](https://proofline-api-2026.onrender.com/docs) |
| **Working product / UX** | Guest onboarding, discovery, inspection, saved sources, research, verification | [New demo](https://drive.google.com/file/d/1YJ8_EecBea0GjPmQal4BxbfK4yt40hEF/view?usp=drive_link), [app](https://proofline-web-2026.onrender.com) |
| **Engineering quality** | Tests, migrations, CI, browser smoke coverage, deployment | [Tests](tests/), [Actions](https://github.com/Manu577228/Proofline/actions) |
| **Responsible AI** | Clear distinction between quote matching and factual truth | [Trust boundaries](#trust-boundaries-and-limitations) |

### Five-minute judging walkthrough

1. Watch the [new demo](https://drive.google.com/file/d/1YJ8_EecBea0GjPmQal4BxbfK4yt40hEF/view?usp=drive_link) or open the [live app](https://proofline-web-2026.onrender.com).
2. Start a guest session; search for `How does FastAPI validate request bodies?`.
3. Inspect a result, save its passage, and run an evidence-aware research query.
4. Reopen a citation with **Verify citation**; compare supported and unverified content.
5. Inspect [Produck integrations](app/) and the [historical audit](docs/produck-audit.md); check current CI independently.

## Why Proofline?

AI-generated answers can be fluent without being grounded. A list of links is not enough: you need to know **which passage supports which statement**, whether that passage was actually saved, and when the answer goes beyond available evidence.

Proofline brings discovery, extraction, evidence storage, research synthesis, and citation inspection into one workspace. It **checks quotations against saved source text** and explicitly labels output it cannot substantiate.

> **Important:** An exact quotation match establishes provenance against a saved snapshot—not the factual truth of the source, the correctness of an interpretation, or the current state of a live webpage.

## Experience

![Core capabilities](docs/visuals/features.svg)

- **Discover:** Find relevant sources through hosted Produck or a locally connected Produck MCP workflow; apply relevance, role and date filters.
- **Inspect:** Extract pages and save original passages, retaining source metadata and stable identifiers.
- **Research:** Retrieve saved evidence and optionally expand the search to the web before AI synthesis.
- **Verify:** Reopen a citation and compare its quotation with the stored passage and source association.
- **Distinguish:** Clearly identify checked quotations, insufficient evidence, and unverified general-model or provider answers.
- **Organize:** Review and delete saved sources, inspect research history, and print research reports as PDF.
- **Interact:** Use the responsive React workspace, Nova's contextual video guidance, optional browser voice input and optional palm gesture for the guest experience.

![Evidence workflow](docs/visuals/evidence-flow.svg)

## How the system works

![Architecture](docs/visuals/architecture.svg)

1. The React frontend starts a signed guest session and sends research requests to FastAPI.
2. The backend searches saved PostgreSQL passages and, when requested, invokes supported Produck-backed discovery and extraction.
3. Source content is split into preserved passages, indexed and ranked with explainable signals.
4. AI synthesis uses Groq or a configured local Ollama service.
5. The evidence checker validates generated quotation references against the stored source snapshot; unsupported material is not presented as verified.

**Failure is a first-class state:** missing sources, provider errors, insufficient evidence and uncertain publication dates are surfaced rather than concealed.

## Try it

1. Open the [live Proofline workspace](https://proofline-web-2026.onrender.com). Allow a moment for a sleeping hosted instance to wake.
2. Start a guest session; the palm gesture is optional.
3. Search for `How does FastAPI validate request bodies?`.
4. Inspect a result, save source passages, and open **Verify citation**.
5. Run a research question, compare cited and unverified portions, then print or save the report.

Live web discovery depends on provider access, quotas and availability.

## Technology

| Layer | Implementation |
| --- | --- |
| Web app | React 19, TypeScript, Vite 6, Tailwind CSS 4, Motion, Hugeicons |
| API | Python, FastAPI, Pydantic |
| Persistence | PostgreSQL, SQL migrations, indexed passages and guest ownership |
| Discovery | Produck hosted API / MCP; provider adapters for search, extraction and research sources |
| Synthesis | Groq or locally configured Ollama |
| Interaction | Nova contextual video, browser voice input, optional MediaPipe-based palm interaction |
| Quality | Python unittest, Playwright browser smoke tests, GitHub Actions |
| Deployment | Docker for backend, Render-compatible frontend and API |

Provider adapters in `app/` include Tavily-related hosted discovery, Serper, Exa, Crossref, Wikipedia, GitHub, CoinGecko, AssemblyAI and media-specific integrations. Their availability depends on configuration and provider access.

## Run locally

**Prerequisites:** Git, Docker with Compose, Node.js 20+ and npm. For direct Python development, use Python 3.12+ and a reachable PostgreSQL instance.

```bash
git clone https://github.com/Manu577228/Proofline.git
cd Proofline
cp .env.example .env
docker compose up -d --build
```

Start the frontend separately:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The local API reference is at [http://localhost:8000/docs](http://localhost:8000/docs).

To run the API without Docker, configure PostgreSQL and environment variables, then:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m app.migrate
python -m uvicorn app.main:app --reload
```

For a local Produck connector on macOS, see `scripts/produck.sh`; Windows users can inspect `scripts/produck-windows.sh`. The hosted API and local connector are alternative integration paths, not credentials to publish in the frontend.

## Configuration

Start from [`.env.example`](.env.example). Common settings:

| Variable | Use |
| --- | --- |
| `DATABASE_URL` | PostgreSQL database connection |
| `DATABASE_URL_UNPOOLED` | Optional direct migration connection |
| `CORS_ORIGINS` | Permitted frontend origins |
| `EVIDENCE_API_KEY` | API authentication for protected deployments |
| `GROQ_API_KEY`, `GROQ_MODEL` | Hosted model configuration |
| `OLLAMA_BASE_URL` | Local OpenAI-compatible Ollama endpoint |
| `PRODUCK_API_KEY` | Hosted discovery credential, when configured |
| `VITE_API_URL` | Public backend origin used by the frontend |

Additional production settings are described in [the operations guide](docs/README.md). Never commit real secrets or put backend credentials in a `VITE_` variable.

## API at a glance

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | API health |
| POST | `/v1/session` | Create guest session |
| GET | `/v1/produck/status` | Discovery connector status |
| POST | `/v1/find` | Discover and rank sources |
| POST | `/v1/inspect` | Extract and inspect evidence |
| POST | `/v1/open` | Reopen and verify citation |
| GET / POST | `/v1/sources` | List / add sources |
| DELETE | `/v1/sources/{source_id}` | Delete saved source |
| POST | `/v1/answer` | Retrieve saved evidence |
| POST | `/v1/research` | Run evidence-aware research |

See the [interactive OpenAPI docs](https://proofline-api-2026.onrender.com/docs) for the full request schemas and additional routes.

## Tests and engineering

```bash
# Backend: with a test PostgreSQL database configured
python -m pip install -r requirements-test.txt
python -m app.migrate
python -m unittest discover -s tests -v

# Frontend
cd frontend
npm ci
npm run build
npx playwright install chromium
npm run smoke
```

The repository includes integration, session isolation, citation, ranking, provider, request-limit, authentication and browser scenario tests. Check [GitHub Actions](https://github.com/Manu577228/Proofline/actions) for the **current** result; historical test counts and replay measurements are documented separately and must not be mistaken for a fresh run.

## Trust boundaries and limitations

- A checked quotation is a match to **stored text**, not independent fact-checking.
- Web pages and snippets are untrusted inputs; prompt-injection mitigations cannot guarantee safety.
- Source dates may be missing or uncertain. An undated result is not a verified in-window publication.
- A signed guest session scopes saved sources; the optional palm gesture is an interface interaction, **not biometric authentication**.
- Provider availability, permissions, model outputs and extraction quality can change.
- A print-to-PDF report is a presentation of research evidence, not a certification of truth.

## Repository map

```text
Proofline/
├── app/                 FastAPI, evidence, research and provider adapters
├── frontend/            React UI, Nova assets and browser tests
├── migrations/          PostgreSQL schema and indexing
├── scripts/             Local connector and CLI utilities
├── tests/               Backend test suite
├── docs/                Architecture, operations and historical audit
├── .github/workflows/   Continuous integration
├── Dockerfile
└── docker-compose.yml
```

## Further reading

- [Architecture, local development and operations](docs/README.md)
- [Historical Produck workflow audit](docs/produck-audit.md) — preserved as a historical measurement, **not** a claim of current platform verification or speedup.
- [Frontend design notes](frontend/DESIGN.md)
- [Source code and history](https://github.com/Manu577228/Proofline)

---

<div align="center">

**Proofline — ask questions, inspect the evidence, and know what remains unverified.**

[Launch Proofline](https://proofline-web-2026.onrender.com) · [Watch the demo](https://drive.google.com/file/d/1YJ8_EecBea0GjPmQal4BxbfK4yt40hEF/view?usp=drive_link)

</div>

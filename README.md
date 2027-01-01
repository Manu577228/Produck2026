<p align="center"><img src="docs/visuals/cream/hero.svg" alt="Proofline: ask anything, prove everything" width="100%"></p>
<p align="center">
<a href="https://proofline-web-2026.onrender.com"><img alt="Live app" src="https://img.shields.io/badge/Live_app-FFD93D?style=for-the-badge&labelColor=17151F"></a>
<a href="https://vimeo.com/1259105185?share=copy&fl=sv&fe=ci"><img alt="Watch demo" src="https://img.shields.io/badge/Watch_demo-FFB3C7?style=for-the-badge&labelColor=17151F"></a>
<a href="https://proofline-api-2026.onrender.com/docs"><img alt="API docs" src="https://img.shields.io/badge/API_docs-C7B6FF?style=for-the-badge&labelColor=17151F"></a>
<a href="docs/README.md"><img alt="Documentation" src="https://img.shields.io/badge/Documentation-A8E6C3?style=for-the-badge&labelColor=17151F"></a>
</p>

**Proofline is an evidence-first AI research workspace.** It discovers sources, saves the original passages, checks quotations against that saved text, and labels what it cannot substantiate.

<p align="center"><img src="docs/visuals/product-tour.gif" alt="Product tour: ask a question, open a checked citation, search saved evidence, keep the report" width="90%"><br><sub>Product tour recorded with UI test data</sub></p>

<p align="center"><img src="docs/visuals/cream/h-judges.svg" alt="For judges" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/walkthrough.svg" alt="Five-step judging walkthrough" width="100%"></p>
Try this question in the [live app](https://proofline-web-2026.onrender.com): `How does FastAPI validate request bodies?` A sleeping hosted instance may take a moment to wake.

| Judging dimension | What to assess | Direct evidence |
| --- | --- | --- |
| **Problem & impact** | AI answers need inspectable source passages, not merely fluent prose and links | [Problem statement](#the-problem), [live workspace](https://proofline-web-2026.onrender.com) |
| **Innovation** | Passage-level provenance, quotation checks, explicit unverified states | [Evidence checker](app/evidence_check.py), [ranking](app/ranking.py) |
| **Produck utilization** | Hosted and MCP connectors, multiple provider adapters, auditable workflow reuse | [Produck services](#powered-by-produck), [audit](docs/produck-audit.md) |
| **Technical complexity** | React + FastAPI + PostgreSQL + provider routing + AI synthesis | [Architecture](docs/README.md), [API](https://proofline-api-2026.onrender.com/docs) |
| **Working product / UX** | Guest onboarding, discovery, inspection, saved sources, research, verification | [New demo](https://vimeo.com/1259105185?share=copy&fl=sv&fe=ci), [app](https://proofline-web-2026.onrender.com) |
| **Engineering quality** | Tests, migrations, CI, browser smoke coverage, deployment | [Tests](tests/), [Actions](https://github.com/Manu577228/Proofline/actions) |
| **Responsible AI** | Clear distinction between quote matching and factual truth | [Trust boundaries](#honest-limits) |

<sub>Organized by common hackathon dimensions; the official rubric has not been provided.</sub>

## The problem

<p align="center"><img src="docs/visuals/cream/h-problem.svg" alt="The problem" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/problem.svg" alt="Typical AI answer compared with Proofline" width="100%"></p>
## How it works

<p align="center"><img src="docs/visuals/cream/h-how.svg" alt="How it works" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/pipeline.svg" alt="Discover, inspect, research, verify, organize" width="100%"></p>
The part worth opening is the [evidence checker](app/evidence_check.py). The answer and inspect endpoints use a deliberately conservative lexical screen. Passing it means a passage is worth reviewing, not that it is true.

<p align="center"><img src="docs/visuals/cream/selection-rule.svg" alt="Passage selection rule" width="100%"></p>
## Architecture

<p align="center"><img src="docs/visuals/cream/h-arch.svg" alt="Architecture" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/architecture.svg" alt="React, FastAPI, Produck, PostgreSQL, Groq or Ollama, evidence checker" width="100%"></p>
Missing sources, provider errors, insufficient evidence and uncertain publication dates are shown to the user rather than hidden.

## Powered by Produck

<p align="center"><img src="docs/visuals/cream/h-produck.svg" alt="Powered by Produck" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/produck.svg" alt="Service adapters" width="100%"></p>
Proofline uses **Produck hosted REST** and **local Produck MCP** as integration paths. The repository includes the following service-specific adapters or route handling. **Implemented does not mean every provider is configured, exercised in the demo, or guaranteed available.**

<details>
<summary><b>Service-by-service evidence table</b></summary>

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

</details>

**Produck capabilities exposed:** read-only service catalog (`GET /v1/produck/catalog`), route search (`GET /v1/produck/routes`), route details (`GET /v1/produck/routes/{route_id}`), plus provider discovery and invocation. Catalog entries are not proof of working authorization.

**Saved Produck workflow variants:** `backend-regression-testing`, `backend-workflow-replay`, and `saved-workflow-verification`. The [historical audit](docs/produck-audit.md) reports **62/62 backend tests** and **4/4 targeted regression tests**, but all three journey records remained **unverified**. CLI checks requested manual judgment rather than reporting automated passes; the small replay comparison did **not** show a speedup.

## Honest limits

<p align="center"><img src="docs/visuals/cream/h-trust.svg" alt="Honest limits" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/trust.svg" alt="What a check proves and does not prove" width="100%"></p>
<details>
<summary><b>All trust boundaries</b></summary>

- A checked quotation is a match to **stored text**, not independent fact-checking.
- Web pages and snippets are untrusted inputs; prompt-injection mitigations cannot guarantee safety.
- Source dates may be missing or uncertain. An undated result is not a verified in-window publication.
- A signed guest session scopes saved sources; the optional palm gesture is an interface interaction, **not biometric authentication**.
- Provider availability, permissions, model outputs and extraction quality can change.
- A print-to-PDF report is a presentation of research evidence, not a certification of truth.

</details>

## Stack and quality

<p align="center"><img src="docs/visuals/cream/h-stack.svg" alt="Stack and quality" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/stack.svg" alt="Technology layers" width="100%"></p>
<details>
<summary><b>Full technology table</b></summary>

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

</details>
<details>
<summary><b>Run the tests</b></summary>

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

</details>
<details>
<summary><b>API at a glance</b></summary>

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

</details>

## Run it

<p align="center"><img src="docs/visuals/cream/h-run.svg" alt="Run it" width="100%"></p>
<p align="center"><img src="docs/visuals/cream/run.svg" alt="Clone, configure, compose up, npm run dev" width="100%"></p>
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

<details>
<summary><b>Run without Docker and use the local Produck connector</b></summary>

To run the API without Docker, configure PostgreSQL and environment variables, then:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m app.migrate
python -m uvicorn app.main:app --reload
```

For a local Produck connector on macOS, see `scripts/produck.sh`; Windows users can inspect `scripts/produck-windows.sh`. The hosted API and local connector are alternative integration paths, not credentials to publish in the frontend.

</details>
<details>
<summary><b>Configuration</b></summary>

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

</details>

<details>
<summary><b>Repository map and further reading</b></summary>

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

</details>

<p align="center"><img src="docs/visuals/cream/footer.svg" alt="Ask, inspect, know what is still unverified" width="100%"></p>
<p align="center"><b>Built by Team Cupcake for Quackathon 2026</b></p>

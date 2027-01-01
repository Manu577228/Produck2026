<div align="center">

# Proofline

### Research with receipts.

**An evidence-first AI research workspace that connects answers to inspectable source passages.**

[Live app](https://proofline-web-2026.onrender.com) · [API reference](https://proofline-api-2026.onrender.com/docs) · [Demo video](https://vimeo.com/1259105185) · [Documentation](docs/README.md)

![Proofline research workflow](docs/visuals/hero.svg)

</div>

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

[Launch Proofline](https://proofline-web-2026.onrender.com) · [Watch the demo](https://vimeo.com/1259105185)

</div>

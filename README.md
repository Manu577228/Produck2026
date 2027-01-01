<p align="center"><img src="docs/visuals/v2/hero.svg" alt="Proofline: ask anything, prove everything" width="100%"></p>

<p align="center">
<a href="https://proofline-web-2026.onrender.com/"><img alt="Open the live app" src="https://img.shields.io/badge/Open_the_live_app-FFD84A?style=for-the-badge&labelColor=171614"></a>
<a href="https://drive.google.com/file/d/1YJ8_EecBea0GjPmQal4BxbfK4yt40hEF/view?usp=drive_link"><img alt="Watch the demo" src="https://img.shields.io/badge/Watch_the_demo-FFB1C9?style=for-the-badge&labelColor=171614"></a>
<a href="https://proofline-api-2026.onrender.com/docs"><img alt="API reference" src="https://img.shields.io/badge/API_reference-BEA9FF?style=for-the-badge&labelColor=171614"></a>
<a href="docs/README.md"><img alt="Operations guide" src="https://img.shields.io/badge/Operations_guide-A8EBC9?style=for-the-badge&labelColor=171614"></a>
</p>

**Proofline is an evidence-first AI research workspace.** Ask a question and it gathers sources, writes a cited answer, and lets you trace claims back to where they came from. When it cannot back something up, it says so.

<p align="center">
<a href="#proofline-command">Command</a> ·
<a href="#from-answer-to-proof">Proof</a> ·
<a href="#the-workspace">Workspace</a> ·
<a href="#powered-by-produck">Produck</a> ·
<a href="#architecture">Architecture</a> ·
<a href="#run-it-locally">Run it</a> ·
<a href="#honest-limits">Limits</a>
</p>

## Try it in one minute

1. Open the [live app](https://proofline-web-2026.onrender.com/). A sleeping instance can take a moment to wake.
2. On **Command**, ask: `How does React compare with Vue for modern frontend development?`
3. Watch each service report in, then click a citation number to jump to its source.
4. Open **Research** and ask: `How does FastAPI validate request bodies?`
5. Open a citation and compare it with the saved text.

## Proofline Command

<p align="center"><img src="docs/visuals/v2/command.svg" alt="Nine services feeding one cited answer" width="100%"></p>

Command is the home screen. One question is routed to the services that fit it. You get:

- a single answer with numbered, clickable citations
- **contradictions** shown side by side when sources disagree, and points of agreement when they align
- a confidence label and follow-up questions
- source cards you can filter by service
- a full execution trace, plus Markdown and print-to-PDF reports

### How it chooses

<p align="center"><img src="docs/visuals/v2/routing.svg" alt="Routing rules from question to services" width="100%"></p>

The rules live in [`app/orchestrator.py`](app/orchestrator.py).

### What happens during a run

<p align="center"><img src="docs/visuals/v2/run.svg" alt="Route, gather, deep read, synthesize" width="100%"></p>

Progress streams to the browser as it happens. Wikipedia, GitHub, CoinGecko, Crossref and OpenAlex have labelled public-API fallbacks. If the AI provider is unavailable, you still get the gathered sources.

## From answer to proof

Command is for breadth. **Research** is for proof: it extracts pages, saves their passages and checks citations against that saved text.

<p align="center"><img src="docs/visuals/v2/proof.svg" alt="A quotation traced to its citation record" width="100%"></p>

<p align="center"><img src="docs/visuals/v2/gate.svg" alt="Rules a passage must pass" width="100%"></p>

This gate, in [`app/evidence_check.py`](app/evidence_check.py), is deliberately conservative. Passing means a passage is worth reviewing, not that it is correct. An answer without checked citations is labelled unverified.

## The workspace

<p align="center"><img src="docs/visuals/v2/workspace.svg" alt="Command, Research, Web search and Saved" width="100%"></p>

## Powered by Produck

Proofline reaches providers through **Produck hosted REST** or a **local Produck MCP** connector.

| Service | Used for | Code |
| --- | --- | --- |
| Tavily | Web search and extraction | [discovery](app/discovery.py) |
| Serper | Alternate, freshness-aware search | [adapter](app/produck_serper.py) |
| Exa | Similar-page search | [adapter](app/produck_exa.py) |
| Firecrawl, Jina | Page reading | [transport](app/hosted_produck.py) |
| Wikipedia | Background | [adapter](app/produck_wikipedia.py) |
| Crossref, OpenAlex | Scholarly works | [Crossref](app/produck_crossref.py), [transport](app/hosted_produck.py) |
| GitHub | Repository context | [adapter](app/produck_github.py) |
| CoinGecko | Market data | [adapter](app/produck_coingecko.py) |
| AssemblyAI | Speech | [adapter](app/produck_assemblyai.py) |
| ElevenLabs, Supadata | Speech and transcript routes | [media](app/produck_media.py) |

Command also searches Hacker News through its public APIs. A route existing in the code does not mean that provider is configured or available on a given deployment.

The [workflow audit](docs/produck-audit.md) is a historical record. It reports passing backend tests, but its three journey records stayed unverified and the small replay comparison showed no speedup.

## Architecture

<p align="center"><img src="docs/visuals/v2/architecture.svg" alt="System architecture" width="100%"></p>

| Layer | Built with |
| --- | --- |
| Web | React 19, TypeScript, Vite 6, Tailwind CSS 4, Motion |
| API | Python, FastAPI, Pydantic |
| Data | PostgreSQL with SQL migrations |
| AI | Groq, or Ollama locally |
| Quality | Python unittest, Playwright smoke tests, GitHub Actions |
| Deploy | Docker backend on Render, static frontend |

## Run it locally

You need Git, Docker with Compose, and Node.js 20+.

```bash
git clone https://github.com/Manu577228/Proofline.git
cd Proofline
cp .env.example .env
docker compose up -d --build
```

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. The API reference is at <http://localhost:8000/docs>. The first start downloads a local Ollama model.

<details>
<summary><b>Without Docker</b></summary>

Use Python 3.12+ and a reachable PostgreSQL database.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m app.migrate
uvicorn app.main:app --reload
```

For the local Produck connector, see `scripts/produck.sh` (macOS) or `scripts/produck-windows.sh`.

</details>

<details>
<summary><b>Configuration</b></summary>

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `DATABASE_URL_UNPOOLED` | Optional direct connection for migrations |
| `CORS_ORIGINS` | Allowed frontend origins |
| `EVIDENCE_API_KEY` | Protects API access |
| `PRODUCK_API_KEY` | Hosted Produck access |
| `AI_PROVIDER` | `groq` or `ollama` |
| `GROQ_API_KEY`, `GROQ_MODEL` | Hosted model |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Local model |
| `VITE_API_URL` | Backend origin used by the frontend |

Never put a secret in a `VITE_` variable. It ships to the browser.

</details>

<details>
<summary><b>Tests</b></summary>

```bash
pip install -r requirements-test.txt
python -m app.migrate        # point DATABASE_URL at a test database
python -m unittest discover -s tests -v

cd frontend
npm ci && npm run build
npx playwright install chromium
npm run smoke
```

Current results are on [GitHub Actions](https://github.com/Manu577228/Proofline/actions).

</details>

<details>
<summary><b>API at a glance</b></summary>

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Health check |
| POST | `/v1/session` | Guest session |
| POST | `/v1/orchestrate` | Run Command |
| POST | `/v1/orchestrate/stream` | Run Command with live events |
| GET | `/v1/orchestrate/services` | Service catalogue |
| POST | `/v1/research` | Evidence-aware research |
| POST | `/v1/find` | Find and rank sources |
| POST | `/v1/inspect` | Extract a page |
| POST | `/v1/open` | Reopen a citation |
| GET, POST | `/v1/sources` | List or add sources |
| DELETE | `/v1/sources/{source_id}` | Delete a source |
| POST | `/v1/answer` | Search saved evidence |

</details>

<details>
<summary><b>Repository map</b></summary>

```text
app/          FastAPI, orchestration, evidence checks, provider adapters
frontend/     React app, Nova guide, browser tests
migrations/   PostgreSQL schema
scripts/      Produck connector and CLI tools
tests/        Backend tests
docs/         Operations guide, audit, visuals
```

</details>

## Honest limits

- A checked quotation matches **stored text**. It is not independent fact-checking.
- Command answers rest on search snippets and page extracts, not quote-verified evidence.
- The confidence label is the model's own rating, not a measured accuracy.
- Web content is untrusted input. Prompt-injection defences cannot guarantee safety.
- Publication dates can be missing or uncertain.
- The palm gesture is an interface interaction, **not biometric authentication**.

<p align="center"><img src="docs/visuals/v2/team.svg" alt="Built by Team Cupcake: Manu, Abhiram and Gowri" width="100%"></p>

<p align="center"><a href="LICENSE">MIT License</a></p>

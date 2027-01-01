# Proofline documentation

This guide accompanies the [main README](../README.md) and describes the current repository layout. Historical hackathon results remain in [produck-audit.md](produck-audit.md); they are not current benchmarks.

## Architecture

![System architecture](visuals/architecture.svg)

The frontend lives in `frontend/src`. `app/main.py` hosts the FastAPI application; `app/discovery.py`, `app/hosted_produck.py` and `app/transport.py` handle discovery and connector paths. `app/passages.py` and `app/ranking.py` prepare and score evidence. `app/evidence_check.py` and `app/evidence_ai.py` implement evidence validation and citation-aware AI logic. `app/guest_session.py` and `app/rate_limit.py` cover session and request controls.

![Evidence lifecycle](visuals/evidence-flow.svg)

## Local development

1. Copy `../.env.example` to `../.env` and configure a local PostgreSQL database.
2. From the repository root, run `docker compose up -d --build` for the backend stack.
3. In `frontend/`, run `npm ci && npm run dev`.
4. Open `http://localhost:5173` and use `http://localhost:8000/docs` for request schemas.
5. For Python-only development, install `requirements.txt`, run `python -m app.migrate`, and launch `python -m uvicorn app.main:app --reload`.

### Provider configuration

Live discovery requires a configured provider connection; saved-source workflows do not necessarily require new web search. Configure hosted Produck credentials on the server, or use the repository's local connector scripts where supported. AI synthesis uses configured Groq or local Ollama. Never expose API keys through frontend environment variables.

### Deployment

- Set a production PostgreSQL connection and apply migrations before starting the API.
- Configure `CORS_ORIGINS` to match the deployed frontend origin.
- Use appropriate production session-signing and API-key settings; review `app/guest_session.py`, `app/main.py` and `app/rate_limit.py`.
- Build the frontend from `frontend/` with `npm ci && npm run build`; publish `dist/` and provide a SPA fallback to `index.html`.
- Configure `VITE_API_URL` to point at the backend origin. Keep all server secrets server-side.

## Validation

Backend tests: `python -m unittest discover -s tests -v` after installing `requirements-test.txt` and preparing a test database.

Frontend checks: `npm run build`, then `npx playwright install chromium && npm run smoke` from `frontend/`.

Use [repository Actions](https://github.com/Manu577228/Proofline/actions) to confirm latest CI status. Do not infer current passing test counts from archived results.

## Citation semantics

A citation is checked against a stored passage and its associated source. This verifies that the quoted string appears in the saved extract; it **does not** verify that the source is accurate, that the model's reasoning follows from the quote, or that the live webpage is unchanged. Missing evidence and failed extraction should be represented explicitly.

## Documentation assets

The redesigned SVGs in `visuals/` illustrate the current product and its evidence flow. Historical presentation assets remain in that folder for archival compatibility, but the README no longer depends on old hackathon scorecard imagery.

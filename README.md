# LLM Studio

A single-user workbench for exploring Gemini generation parameters, comparing outputs under a
controlled experiment, and scoring responses with an LLM judge. React + Vite frontend, FastAPI
backend, bring your own Gemini API key.

![Playground](docs/screenshots/playground.png)

## Features

- **Playground** — prompt editor with system instruction and examples, every documented inference
  parameter (temperature, Top-P, Top-K, max output tokens, stop sequences, thinking budget,
  streaming), live SSE streaming with stop/cancel, and honest metadata (tokens, latency, finish
  reason, applied configuration) taken directly from the API response.
- **Parameter comparison** — vary exactly one parameter across up to 8 values, keep everything else
  fixed, and read the outputs side by side. Optional judge scores per response.
- **Evaluation Studio** — a dataset of prompts × a list of temperatures × N repetitions, scored by a
  fixed LLM judge on 1–5 metrics. Averages and standard deviations use valid rows only; failed rows
  are flagged and excluded. Includes a progress bar, cancellation, retry, a configurable delay
  between requests, score and latency charts, and a detailed table with prompt/status/temperature
  filters and per-column sorting. Export the full experiment to CSV (formula-injection guarded) or
  JSON.
- **BYOK** — your Gemini API key lives in this browser tab's memory and is sent per request in the
  `X-Gemini-API-Key` header. The backend builds a fresh client per call; the key is never stored,
  logged, echoed back or persisted.
- Light/dark themes, responsive layout, keyboard-accessible controls, parameter tooltips, explicit
  loading/error/empty states.

![Parameter comparison](docs/screenshots/comparison.png)
![Evaluation Studio](docs/screenshots/evaluation.png)

## Stack

- Frontend: React 19, Vite, JavaScript, Tailwind CSS v4, Radix-based UI primitives, Lucide icons,
  React Router, React Markdown (raw HTML disabled), Recharts for the evaluation charts.
- Backend: Python, FastAPI, Pydantic v2, `google-genai`, Uvicorn, Pytest.
- No database, auth system, LangChain, Redis or other infrastructure dependencies.

```
backend/
  app/
    routes/        health, models, generate, evaluate
    services/      gemini_service, evaluation_service
    schemas/       strict request/response models
    utils/         API-key extraction, error mapping, retry
  tests/           64 mocked tests (no network, no real key)
frontend/
  src/
    pages/         Playground, Comparison, Evaluation
    components/    ui primitives, layout, shared, evaluation
    context/       theme, API-key/connection state
    services/      typed API client incl. SSE parser
    utils/         formatting, statistics, CSV/JSON export
docs/screenshots/  real captures of the running app
```

## Getting started

Requirements: Python 3.13+ (created with 3.14 here), Node 20.19+ (tested on 24.11), npm.

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

`run.py` starts Uvicorn with auto-reload and works from any directory. If it is launched with a
different Python (for example a conda interpreter that is first on `PATH`), it re-executes inside
`backend\.venv` automatically, and it prints the exact install command if the venv is missing
dependencies. To call Uvicorn directly, run it **from the `backend` folder** (the one containing
`app/`):

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Starting Uvicorn from `.venv\Scripts` fails with `No module named 'app'`, because `app` is a package
relative to the backend folder. On macOS/Linux use `source .venv/bin/activate` and `python run.py`.

The API listens on `http://127.0.0.1:8000`; interactive docs are at `/docs`.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The dev server proxies `/api` to `http://127.0.0.1:8000`.

Then paste a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) into the
connection panel and press **Test connection**. The test performs a real one-word generation, so it
verifies the key rather than just listing models.

## Environment variables

Backend (see `backend/.env.example`; all optional):

| Variable | Default | Purpose |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS origins |
| `DEFAULT_MODEL_HINT` | `gemini-3.1-flash-lite` | Sorting hint for the default model; never required to exist |
| `MAX_PROMPT_CHARS`, `MAX_REFERENCE_CHARS` | `20000` | Input limits |
| `MAX_DATASET_PROMPTS` | `50` | Dataset size limit |
| `MAX_TEMPERATURE_VALUES` | `8` | Judge temperature sweep limit |
| `MAX_REPETITIONS` | `5` | Repetitions per prompt × temperature |
| `REQUEST_TIMEOUT_SECONDS` | `120` | Upstream timeout |
| `MAX_RETRIES` | `2` | Retries for retryable upstream errors only |

Frontend (see `frontend/.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | empty | Backend origin in production; empty uses same-origin `/api` |
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8000` | Dev-server proxy target |

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness and version |
| POST | `/api/models` | Discover available text models and capabilities |
| POST | `/api/test-connection` | Real minimal generation to verify a key |
| POST | `/api/generate` | One generation with real metadata |
| POST | `/api/generate/stream` | SSE stream (`start`, `chunk`, `usage`, `done`, `error`) |
| POST | `/api/evaluate` | LLM-as-a-Judge scoring for one response |

Every generation/evaluation call requires `X-Gemini-API-Key`. The backend maps upstream failures to
stable error codes, retries only retryable failures (rate limits, 5xx, timeouts — never 400/401/403
credential or parameter errors), and validation errors never echo request input back.

## How evaluation works

1. Each dataset prompt runs at every temperature, repeated N times.
2. Each successful response is sent to the judge model with temperature 0 and a JSON response
   schema. The judge scores every selected metric from 1 to 5 with a short rationale.
3. Averages use only rows that completed generation **and** received judge scores; failures never
   enter an average. The summary shows mean ± sample standard deviation and the valid sample count
   per temperature.
4. Judge scores are subjective model opinions, not ground truth. They can be biased by wording,
   length and the judge model itself. The UI states this wherever scores appear.

Factual accuracy requires a reference answer; the run is blocked without one.

## Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest        # 64 passed

cd ..\frontend
npm test                                    # 11 passed
npm run build                               # production build
```

Backend tests mock the Gemini client entirely; they cover key handling, model discovery, parameter
validation, stop sequences, retries, streaming, error mapping and judge parsing. Frontend tests cover
experiment expansion, statistics with failed-row exclusion, CSV formula injection, payload
construction and SSE parsing.

## Deployment

- **Frontend (Vercel):** set the project root to `frontend`. `frontend/vercel.json` builds with
  `npm run build` and rewrites all routes to `index.html`. Set `VITE_API_BASE_URL` to the deployed
  backend origin (no trailing slash).
- **Backend (Render):** `render.yaml` defines a Python web service rooted at `backend`, installing
  `requirements.txt` and running Uvicorn. Set `ALLOWED_ORIGINS` to the deployed frontend origin.

## Honest limitations

- **No live Gemini request was made while building this in an automated environment**, because no
  authorized API key was provided. The UI, backend contract, streaming protocol and error handling
  are covered by mocked tests; real provider behavior must be verified by you with your key.
- No conversation history or persistence: refreshing the page clears the key and all results. That is
  intentional for the initial version.
- Model availability changes over time. `gemini-3.1-flash-lite` is only a default-selection hint; the
  list comes from the live API and any discovered text model can be chosen. Unsupported parameters
  are disabled per model instead of being sent silently.
- Screenshots above show the disconnected/empty states, captured from the running app. Dark-theme
  captures are in `docs/screenshots/*-dark.png`.

# CareLedger – AI Health Prediction Application

A patient-records application that stores blood-test values, validates every input, persists to SQLite and asks an **external AI API (Google Gemini)** for cautious, informational health-risk observations that are saved in each patient's **Remarks** field.

> AI remarks are informational observations only. They are **never** presented as a diagnosis.

| Layer | Technology |
|---|---|
| Backend | Python 3.10+, FastAPI, SQLAlchemy 2, Pydantic v2, httpx |
| Database | SQLite (file: `backend/data/health_app.db`, created automatically) |
| Frontend | React 18, TypeScript, Tailwind CSS 4, Vite, React Router |
| AI | Google Gemini REST API (`generateContent`), key supplied through an environment variable |

## Project structure

```
backend/
  app/
    main.py            FastAPI app, CORS, global error handlers
    config.py          Settings from environment / .env
    database.py        Engine, session dependency, init_db()
    models.py          Patient ORM model + case-insensitive unique indexes
    schemas.py         Pydantic request/response models
    validators.py      Pure validation functions (dates, email, numbers, names)
    repository.py      All database queries (CRUD, search, duplicate detection, dashboard stats)
    errors.py          ApiError -> {"detail", "code", ...} JSON
    routers/           patients.py (CRUD + generate-remarks), system.py (/health, /stats)
    services/ai_service.py   Gemini integration: prompt, HTTP call, retry, parsing, error mapping
  tests/               49 pytest tests
  scripts/run_assignment_records.py   submits the 10 assignment records to a running API
  data/assignment_records.json        the 10 records exactly as written in the PDF
frontend/src/
  api/ (client + types)  lib/ (validation, formatting, hooks)
  components/ui/ (Button, Field, Toast, ConfirmDialog, primitives)  components/layout/  components/AnalysisPanel.tsx
  pages/ Dashboard, Patients, PatientForm (add + edit), PatientDetail, AIAnalysis, Settings
```

## Setup

Prerequisites: Python 3.10+, Node.js 18+.

### 1. Get an AI API key (free)
1. Open <https://aistudio.google.com/apikey> and sign in with a Google account.
2. Click **Create API key** and copy it.

### 2. Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                 # Windows: copy .env.example .env
# edit .env and set GEMINI_API_KEY=<your key>
uvicorn app.main:app --reload --port 8000
```
API docs (Swagger): <http://localhost:8000/docs>. The SQLite file and tables are created on first start.

### 3. Frontend
```bash
cd frontend
cp .env.example .env                 # optional; default API URL is http://localhost:8000
npm install
npm run dev                          # http://localhost:5173
```

### 4. Tests
```bash
cd backend && pip install -r requirements-dev.txt && python -m pytest
cd frontend && npm run build         # type-checks and builds
```

Without `GEMINI_API_KEY` everything works except AI generation, which returns a clear `503 ai_not_configured` message (the patient is still saved).

## API

All errors use `{"detail": "<message>", "code": "<machine code>"}`; validation errors add `"errors": [{"field", "message"}]`.

| Method & path | Purpose | Success | Errors |
|---|---|---|---|
| `POST /patients` | Create a patient (validated) | 201 patient | 422 validation, 409 duplicate |
| `GET /patients?q=&status=&page=&page_size=` | List / search / filter / paginate | 200 `{items,total,page,page_size,pages}` | 422 |
| `GET /patients/{id}` | One patient | 200 | 404 |
| `PUT /patients/{id}` | Update (same validation) | 200 patient (+`remarks_cleared`) | 404, 409, 422 |
| `DELETE /patients/{id}` | Delete | 200 `{message,id}` | 404 |
| `POST /patients/{id}/generate-remarks` | Call the AI API, store remarks | 200 patient | 404, 503 `ai_not_configured` / `ai_rate_limited`, 502 `ai_unreachable` / `ai_auth_error` / `ai_upstream_error` / `ai_bad_response`, 504 `ai_timeout` |
| `GET /stats` | Dashboard figures (computed from the DB) | 200 | |
| `GET /health` | DB + AI configuration status | 200 | |

## Database

Table `patients`: `id`, `full_name`, `date_of_birth` (DATE), `email`, `glucose`, `haemoglobin`, `cholesterol` (REAL), `remarks` (TEXT – the human-readable AI output shown in the Remarks column), `risk_status` (`normal|attention|inconclusive`), `analysis` (JSON – structured observations), `remarks_generated_at`, `created_at`, `updated_at`.
Two **case-insensitive unique indexes** (`lower(email)` and `lower(full_name)+date_of_birth`) back up the duplicate check made in the repository layer.

## Validation rules (frontend mirrors backend; the backend is the source of truth)

* **Date of birth** – accepts `dd.mm.yyyy` (the notation used in the supplied data), `dd/mm/yyyy` and ISO `yyyy-mm-dd`. Rejects impossible calendar dates (e.g. `31.11.2001` → "November 2001 has only 30 days"), future dates and years before 1900.
* **Email** – must contain `@` and a domain with a dot and a TLD (`hunter@gmail`, `Kris.wu.gmail.com` are rejected).
* **Blood values** – must be numeric and > 0. They are **not** rejected for being outside "typical" ranges (units and ranges are not specified in the assignment).
* **Duplicates** – same email, or same full name + date of birth (case-insensitive), returns `409` naming the existing record; nothing is saved. Updates are checked the same way.
* Test data is never altered; values are stored exactly as entered.

## AI integration

`backend/app/services/ai_service.py` calls `POST {base}/models/{model}:generateContent` with the key in the `x-goog-api-key` header (never in the URL or logs). The prompt sends only the **age** (derived from the date of birth) and the three numbers, and instructs the model to:
* give informational observations, never a diagnosis;
* **not assume units, sex, fasting status or reference ranges** – say "if this is mg/dL…" and list what extra clinical information is needed;
* return strict JSON (`summary`, per-marker `observations` with a flag, `missing_information`).

The reply is parsed and validated; unknown flags degrade to `inconclusive`; the overall `risk_status` is computed by the server from the flags (any `attention` → `attention`, else any `inconclusive` → `inconclusive`, else `normal`). Remarks text + structured JSON are saved to the database. Transient failures (429/5xx) are retried once. If the API fails the patient record is left untouched and the UI shows the message with a **Retry** action. Editing blood values or date of birth clears stale remarks so they never describe different numbers.

## Assignment test results

Produced by `python scripts/run_assignment_records.py` against a live server (and covered by `tests/test_patients_api.py`):

| # | Name | Result | Reason |
|---|---|---|---|
| 1 | Robyn Pears | ✅ Saved | |
| 2 | John Hunter | ❌ 422 | Invalid email `hunter@gmail` – no top-level domain |
| 3 | Darryl Tim | ✅ Saved | Haemoglobin 18.6 accepted (no range-based rejection) |
| 4 | Peter Larry | ❌ 422 | `31.11.2001` – November has only 30 days |
| 5 | Sam Kerr | ✅ Saved | |
| 6 | Robyn Pears | ❌ 409 | Duplicate of record #1 (same name, DOB, email); existing record id returned |
| 7 | Madison XI | ✅ Saved | Haemoglobin 7.6 accepted; AI told to interpret cautiously |
| 8 | Kris Wu | ❌ 422 | Two errors: DOB `19.10.2030` is in the future **and** `Kris.wu.gmail.com` has no `@` |
| 9 | Tenille Singh | ✅ Saved | |
| 10 | Prem Kumar | ✅ Saved | |

CRUD demonstration: **Update** – Prem Kumar's email changed to `gokul@infocare.com`; **Delete** – Darryl Tim removed; the list then shows Robyn Pears, Sam Kerr, Madison XI, Tenille Singh and Prem Kumar. Data survives a server restart (verified).

## Video

See [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md) and [`docs/INTERVIEW_NOTES.md`](docs/INTERVIEW_NOTES.md).

## Security

No secrets are committed. `.env` is git-ignored; `backend/.env.example` and `frontend/.env.example` contain only placeholders. The API key lives only in the backend environment.

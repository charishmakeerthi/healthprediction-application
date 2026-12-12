# Video demonstration script (aim for 8–10 minutes)

**Before recording:** delete `backend/data/health_app.db` for an empty start, make sure `backend/.env` has your real key (do not show the file on screen), start backend and frontend, open <http://localhost:5173>.

1. **Intro (30 s)** – "Python/FastAPI backend, React + TypeScript frontend, SQLite, Gemini AI API." Show the empty dashboard.
2. **CREATE – valid records.** Add tests 1, 3, 5, 7, 9, 10 through *Add Patient* using **Save & generate AI analysis**. Show the loading state and the AI remarks appearing; point out the "informational only" disclaimer.
3. **Errors – explain each one on screen** (type the data exactly as in the PDF):
   * Test 2 – email `hunter@gmail`: field error appears instantly (frontend) and the backend rejects it too (422, shown in Swagger or the network tab).
   * Test 4 – `31.11.2001`: "November 2001 has only 30 days" – invalid calendar date.
   * Test 6 – duplicate of Robyn Pears: passes format checks, backend returns **409** and the banner links to record #1.
   * Test 8 – two errors at once: future DOB and email without `@`.
   * Mention test 7 (haemoglobin 7.6) and test 3 (18.6) are accepted: values are never rejected for being outside typical ranges; the AI is told units/ranges are unknown.
4. **READ** – open *Patients*: show all saved records, search "robyn", filter by status, open a patient's detail page.
5. **UPDATE** – edit Prem Kumar → email `gokul@infocare.com` → Save changes. Show the success toast and the new email in the list.
6. **DELETE** – delete Darryl Tim: show the confirmation dialog with his name, confirm, then show the remaining list.
7. **AI Health Analysis page** – pick a patient, regenerate, show per-marker observations, flags and "additional information needed".
8. **Persistence** – stop and restart the backend, refresh: data is still there. (Optional: show rows in SQLite.)
9. **Code walkthrough (3–4 min)**
   * `routers/patients.py` – the six endpoints, status codes, dependency injection.
   * `validators.py` + `schemas.py` – how `31.11.2001`, future dates, emails and numbers are validated; error handler in `main.py` turning Pydantic errors into field messages.
   * `repository.py` – duplicate detection, why remarks are cleared on edit, dashboard queries.
   * `services/ai_service.py` – the Gemini request, the safeguards in the system prompt, parsing, retry, error codes.
   * Show the failure path: temporarily blank `GEMINI_API_KEY`, click Generate → clear message, patient still saved.
10. **Close** – mention `pytest` (49 tests) and that no keys are committed.

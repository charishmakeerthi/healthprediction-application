# Interview notes – be ready to explain

**Architecture.** Router → repository → SQLAlchemy model; validation in pure functions (`validators.py`) wired into Pydantic with `field_validator(mode="before")`; the AI call is isolated in `AIHealthService` and injected with `Depends(get_ai_service)`, which is why tests can swap its HTTP transport.

**Why validators take strings.** The DOB field arrives as text so I can parse `dd.mm.yyyy`, and produce a *specific* message ("November has 30 days") instead of a generic "invalid date". `date(y, m, d)` / `calendar.monthrange` detect impossible dates.

**Duplicates.** Checked in `repository._find_duplicate` for a friendly 409 that names the existing record; the two unique indexes catch race conditions (`IntegrityError` handler). Email is compared case-insensitively.

**Why no range validation.** The brief says to accept values the AI may judge unusual; units and reference ranges are unspecified, so rejecting "high" values would be inventing medical rules.

**AI safeguards.** System prompt forbids diagnoses and assumed units/ranges; the model must list missing clinical information; output is forced to JSON and re-validated; the server (not the model) derives the overall status; errors never modify the record; stale remarks are cleared when inputs change.

**Error handling.** `ApiError` carries status, machine code and message. AI errors map to 503/502/504 with codes such as `ai_timeout`, so the UI can show a precise message.

**Frontend.** `useAsync` for loading/error/reload, `useGenerate` for AI calls, reusable `ui/` components, a design-token theme in `index.css`, tables turn into cards under 768 px, toasts + confirm dialog for feedback. Client validation mirrors the backend for instant feedback; server 422/409 responses are mapped back onto fields.

**Likely questions.** What happens if Gemini is down? (retry once, then 502/504, record kept.) How would you add auth? (FastAPI security dependency + user_id column.) How would you handle units? (add unit columns, include them in the prompt.) Why SQLite? (assignment scope; SQLAlchemy lets you switch via `DATABASE_URL`.)

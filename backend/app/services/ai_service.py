"""External AI integration (Google Gemini REST API).

The service sends a patient's blood-test values to the model and turns the JSON reply into an
`AnalysisResult`. Nothing here is simulated: if the API is unreachable, misconfigured or returns
something unusable, an `AIServiceError` is raised and the caller reports it to the user.
"""
import json
import logging
import re
import time
from dataclasses import dataclass
from datetime import date

import httpx

from ..config import Settings

log = logging.getLogger("health_app.ai")

MARKERS = ("glucose", "haemoglobin", "cholesterol")
FLAGS = ("normal", "attention", "inconclusive")
FLAG_LABEL = {"normal": "Normal-looking", "attention": "Needs attention", "inconclusive": "Inconclusive"}

SYSTEM_PROMPT = """You assist with an informational patient-records demo. You receive a person's age and three blood-test numbers \
(glucose, haemoglobin, cholesterol). Write cautious, informational health-risk observations.

Hard rules:
- You are NOT diagnosing. Never state or imply a confirmed diagnosis; use wording such as "may be associated with", "could warrant follow-up".
- UNITS ARE NOT PROVIDED and neither are sex, fasting status, medications, symptoms or the lab's reference ranges. Do not assume them. \
You may say how a value would be viewed IF a commonly used unit applied (e.g. "if this is mg/dL"), but say so explicitly.
- Use flag "attention" only when a value would look clearly outside commonly used adult ranges under every commonly used unit/convention for that test. \
Use "normal" only when it looks unremarkable under the usual conventions. Use "inconclusive" whenever the missing context prevents a sensible reading.
- Do not invent other results, conditions, medications or history. Comment only on the three supplied values.
- Always list what additional clinical information is needed for a proper interpretation.
- Keep every note under 45 words, in plain language.

Reply with ONLY a JSON object, no markdown, in exactly this shape:
{"summary": "<2-3 sentence overall informational summary>",
 "observations": [{"marker": "glucose", "note": "...", "flag": "normal|attention|inconclusive"},
                  {"marker": "haemoglobin", "note": "...", "flag": "..."},
                  {"marker": "cholesterol", "note": "...", "flag": "..."}],
 "missing_information": ["<short item>", "..."]}"""


class AIServiceError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.code, self.message, self.status_code = code, message, status_code


@dataclass
class PatientProfile:
    age_years: int
    glucose: float
    haemoglobin: float
    cholesterol: float


@dataclass
class AnalysisResult:
    remarks: str
    risk_status: str
    analysis: dict


def age_in_years(dob: date, today: date | None = None) -> int:
    today = today or date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


class AIHealthService:
    def __init__(
        self,
        settings: Settings,
        transport: httpx.BaseTransport | None = None,
        retry_delay: float = 1.5,
        max_attempts: int = 2,
    ) -> None:
        self.settings = settings
        self.transport = transport
        self.retry_delay = retry_delay
        self.max_attempts = max_attempts

    # -- public ---------------------------------------------------------------------------------
    def analyse(self, profile: PatientProfile) -> AnalysisResult:
        if not self.settings.ai_configured:
            raise AIServiceError(
                "ai_not_configured",
                "AI analysis is not configured. Add GEMINI_API_KEY to backend/.env and restart the server.",
                503,
            )
        raw = self._call_api(self._build_user_prompt(profile))
        return self._to_result(self._parse_reply(raw))

    # -- request --------------------------------------------------------------------------------
    @staticmethod
    def _build_user_prompt(p: PatientProfile) -> str:
        return (
            f"Age: {p.age_years} years\n"
            f"Glucose: {p.glucose:g} (unit not supplied)\n"
            f"Haemoglobin: {p.haemoglobin:g} (unit not supplied)\n"
            f"Cholesterol: {p.cholesterol:g} (unit not supplied)\n"
            "Sex, fasting status and reference ranges: not supplied."
        )

    def _call_api(self, user_prompt: str) -> dict:
        s = self.settings
        url = f"{s.gemini_base_url}/models/{s.gemini_model}:generateContent"
        headers = {"x-goog-api-key": s.gemini_api_key, "Content-Type": "application/json"}
        body = {
            "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 4096, "responseMimeType": "application/json"},
        }
        last_error: AIServiceError | None = None
        for attempt in range(1, self.max_attempts + 1):
            try:
                with httpx.Client(timeout=s.ai_timeout_seconds, transport=self.transport) as client:
                    response = client.post(url, headers=headers, json=body)
            except httpx.TimeoutException:
                last_error = AIServiceError("ai_timeout", "The AI service took too long to respond. Please try again.", 504)
            except httpx.HTTPError as exc:
                log.warning("AI request failed: %s", type(exc).__name__)
                last_error = AIServiceError("ai_unreachable", "Could not reach the AI service. Check the internet connection and try again.", 502)
            else:
                if response.status_code == 200:
                    try:
                        return response.json()
                    except ValueError:
                        raise AIServiceError("ai_bad_response", "The AI service returned an unreadable response.") from None
                last_error = self._http_error(response)
                if response.status_code not in (429, 500, 502, 503, 504):
                    raise last_error
            if attempt < self.max_attempts:
                time.sleep(self.retry_delay)
        assert last_error is not None
        raise last_error

    @staticmethod
    def _http_error(response: httpx.Response) -> AIServiceError:
        log.warning("AI API returned HTTP %s: %s", response.status_code, response.text[:300])
        if response.status_code in (400, 401, 403):
            return AIServiceError(
                "ai_auth_error",
                "The AI service rejected the request (HTTP %d). Check that GEMINI_API_KEY is valid and the model name is correct."
                % response.status_code,
                502,
            )
        if response.status_code == 429:
            return AIServiceError("ai_rate_limited", "The AI service rate limit was reached. Wait a moment and try again.", 503)
        return AIServiceError("ai_upstream_error", f"The AI service is currently unavailable (HTTP {response.status_code}).", 502)

    # -- response -------------------------------------------------------------------------------
    @staticmethod
    def _parse_reply(data: dict) -> dict:
        candidates = data.get("candidates") or []
        if not candidates:
            reason = (data.get("promptFeedback") or {}).get("blockReason", "no candidates returned")
            raise AIServiceError("ai_bad_response", f"The AI service did not return an answer ({reason}).")
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts).strip()
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
        try:
            reply = json.loads(text)
        except ValueError:
            raise AIServiceError("ai_bad_response", "The AI answer was not in the expected format. Please try again.") from None
        if not isinstance(reply, dict):
            raise AIServiceError("ai_bad_response", "The AI answer was not in the expected format. Please try again.")
        return reply

    def _to_result(self, reply: dict) -> AnalysisResult:
        summary = str(reply.get("summary", "")).strip()
        by_marker: dict[str, dict] = {}
        for item in reply.get("observations") or []:
            if isinstance(item, dict) and item.get("marker") in MARKERS and str(item.get("note", "")).strip():
                flag = item.get("flag") if item.get("flag") in FLAGS else "inconclusive"
                by_marker.setdefault(item["marker"], {"marker": item["marker"], "note": str(item["note"]).strip(), "flag": flag})
        if not summary or not by_marker:
            raise AIServiceError("ai_bad_response", "The AI answer was incomplete. Please try again.")
        observations = [by_marker[m] for m in MARKERS if m in by_marker]
        missing = [str(m).strip() for m in (reply.get("missing_information") or []) if str(m).strip()][:8]

        flags = {o["flag"] for o in observations}
        risk_status = "attention" if "attention" in flags else "inconclusive" if "inconclusive" in flags or len(observations) < 3 else "normal"

        lines = [summary, ""]
        lines += [f"• {o['marker'].capitalize()} ({FLAG_LABEL[o['flag']]}): {o['note']}" for o in observations]
        if missing:
            lines += ["", "Information needed for a clinical interpretation: " + "; ".join(missing) + "."]
        lines += ["", "Informational only. This is not a medical diagnosis; please consult a qualified clinician."]
        analysis = {"summary": summary, "observations": observations, "missing_information": missing, "model": self.settings.gemini_model}
        return AnalysisResult(remarks="\n".join(lines), risk_status=risk_status, analysis=analysis)

"""AI integration tests use httpx.MockTransport to fake the *HTTP layer only*, never the application's logic.
They check request construction, response parsing and every failure path. The application itself has no mock mode."""
import json

import httpx

from app.routers.patients import get_ai_service
from app.main import app
from .conftest import GOOD_AI_REPLY, ai_service, gemini_envelope, record


def make_patient(client):
    return client.post("/patients", json=record(1)).json()["id"]


def override(handler, key="test-key"):
    app.dependency_overrides[get_ai_service] = lambda: ai_service(handler, key)


def test_request_is_sent_to_gemini_with_key_header_and_values(client):
    seen = {}

    def handler(request: httpx.Request):
        seen["url"], seen["key"], seen["body"] = str(request.url), request.headers.get("x-goog-api-key"), json.loads(request.content)
        return httpx.Response(200, json=gemini_envelope(GOOD_AI_REPLY))

    override(handler)
    pid = make_patient(client)
    assert client.post(f"/patients/{pid}/generate-remarks").status_code == 200
    assert seen["url"] == "https://ai.invalid/v1beta/models/test-model:generateContent"
    assert seen["key"] == "test-key" and "key=" not in seen["url"]
    prompt = seen["body"]["contents"][0]["parts"][0]["text"]
    assert "Glucose: 232" in prompt and "Haemoglobin: 13.5" in prompt and "Cholesterol: 180" in prompt
    assert "unit not supplied" in prompt


def test_json_in_code_fence_is_accepted(client):
    override(lambda r: httpx.Response(200, json=gemini_envelope("```json\n" + json.dumps(GOOD_AI_REPLY) + "\n```")))
    assert client.post(f"/patients/{make_patient(client)}/generate-remarks").json()["risk_status"] == "attention"


def test_missing_api_key_returns_503_and_leaves_record_unchanged(client):
    override(lambda r: httpx.Response(200), key="")
    pid = make_patient(client)
    r = client.post(f"/patients/{pid}/generate-remarks")
    assert r.status_code == 503 and r.json()["code"] == "ai_not_configured"
    assert client.get(f"/patients/{pid}").json()["remarks"] is None


def test_failure_modes(client):
    pid = make_patient(client)
    cases = {
        "ai_auth_error": (lambda r: httpx.Response(403, json={"error": {"message": "API key not valid"}}), 502),
        "ai_rate_limited": (lambda r: httpx.Response(429, json={}), 503),
        "ai_upstream_error": (lambda r: httpx.Response(500, text="boom"), 502),
        "ai_bad_response": (lambda r: httpx.Response(200, json=gemini_envelope("not json at all")), 502),
    }
    for code, (handler, status) in cases.items():
        override(handler)
        r = client.post(f"/patients/{pid}/generate-remarks")
        assert (r.status_code, r.json()["code"]) == (status, code), code

    def timeout(request):
        raise httpx.ReadTimeout("slow", request=request)

    def refused(request):
        raise httpx.ConnectError("down", request=request)

    for handler, status, code in ((timeout, 504, "ai_timeout"), (refused, 502, "ai_unreachable")):
        override(handler)
        r = client.post(f"/patients/{pid}/generate-remarks")
        assert (r.status_code, r.json()["code"]) == (status, code)

    blocked = {"promptFeedback": {"blockReason": "SAFETY"}}
    override(lambda r: httpx.Response(200, json=blocked))
    assert client.post(f"/patients/{pid}/generate-remarks").json()["code"] == "ai_bad_response"
    assert client.get(f"/patients/{pid}").json()["remarks"] is None


def test_retries_once_on_transient_error(client):
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(503) if len(calls) == 1 else httpx.Response(200, json=gemini_envelope(GOOD_AI_REPLY))

    override(handler)
    assert client.post(f"/patients/{make_patient(client)}/generate-remarks").status_code == 200
    assert len(calls) == 2


def test_invalid_flags_degrade_to_inconclusive_and_incomplete_reply_is_rejected(client):
    odd = {**GOOD_AI_REPLY, "observations": [{"marker": "glucose", "note": "x", "flag": "scary"},
                                             {"marker": "haemoglobin", "note": "y", "flag": "normal"},
                                             {"marker": "cholesterol", "note": "z", "flag": "normal"}]}
    override(lambda r: httpx.Response(200, json=gemini_envelope(odd)))
    pid = make_patient(client)
    assert client.post(f"/patients/{pid}/generate-remarks").json()["risk_status"] == "inconclusive"
    override(lambda r: httpx.Response(200, json=gemini_envelope({"summary": "", "observations": []})))
    assert client.post(f"/patients/{pid}/generate-remarks").json()["code"] == "ai_bad_response"

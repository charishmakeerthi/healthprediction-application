import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import Settings
from app.database import Base, get_db
from app.main import app
from app.routers.patients import get_ai_service
from app.services.ai_service import AIHealthService

RECORDS = json.loads((Path(__file__).parent.parent / "data" / "assignment_records.json").read_text())

GOOD_AI_REPLY = {
    "summary": "Informational summary only; context is missing.",
    "observations": [
        {"marker": "glucose", "note": "Would look high if mg/dL.", "flag": "attention"},
        {"marker": "haemoglobin", "note": "Looks unremarkable if g/dL.", "flag": "normal"},
        {"marker": "cholesterol", "note": "Unit unknown.", "flag": "inconclusive"},
    ],
    "missing_information": ["units", "fasting status"],
}


def make_settings(key: str = "test-key") -> Settings:
    return Settings("sqlite://", key, "test-model", "https://ai.invalid/v1beta", 5.0, [])


def gemini_envelope(reply) -> dict:
    text = reply if isinstance(reply, str) else json.dumps(reply)
    return {"candidates": [{"content": {"parts": [{"text": text}]}}]}


def ai_service(handler, key: str = "test-key") -> AIHealthService:
    return AIHealthService(make_settings(key), transport=httpx.MockTransport(handler), retry_delay=0)


@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_ai_service] = lambda: ai_service(lambda r: httpx.Response(200, json=gemini_envelope(GOOD_AI_REPLY)))
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def record(n: int) -> dict:
    r = next(x for x in RECORDS if x["test"] == n)
    return {k: v for k, v in r.items() if k != "test"}

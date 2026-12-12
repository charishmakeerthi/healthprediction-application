"""Runtime configuration, read from environment variables (and an optional .env file)."""
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env", override=True)


@dataclass(frozen=True)
class Settings:
    database_url: str
    gemini_api_key: str
    gemini_model: str
    gemini_base_url: str
    ai_timeout_seconds: float
    cors_origins: list[str]

    @property
    def ai_configured(self) -> bool:
        return bool(self.gemini_api_key)


def get_settings() -> Settings:
    """Read settings fresh each call so tests can override environment variables."""
    default_db = f"sqlite:///{(BASE_DIR / 'data' / 'health_app.db').as_posix()}"
    origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    return Settings(
        database_url=os.getenv("DATABASE_URL") or default_db,
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip(),
        gemini_base_url=os.getenv(
            "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta"
        ).rstrip("/"),
        ai_timeout_seconds=float(os.getenv("AI_TIMEOUT_SECONDS", "45")),
        cors_origins=[o.strip() for o in origins.split(",") if o.strip()],
    )

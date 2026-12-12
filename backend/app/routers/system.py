"""Health check, dashboard statistics."""
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import repository
from ..config import get_settings
from ..database import get_db
from ..schemas import DashboardStats

router = APIRouter(tags=["system"])


@router.get("/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    settings = get_settings()
    return {
        "status": "ok",
        "database": "connected",
        "ai_configured": settings.ai_configured,
        "ai_provider": "Google Gemini",
        "ai_model": settings.gemini_model,
    }


@router.get("/stats", response_model=DashboardStats)
def stats(db: Session = Depends(get_db)):
    return repository.dashboard_stats(db)

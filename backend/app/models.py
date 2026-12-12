"""ORM models."""
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)  # stored as naive UTC


class Patient(Base):
    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120))
    date_of_birth: Mapped[date]
    email: Mapped[str] = mapped_column(String(254))
    glucose: Mapped[float]
    haemoglobin: Mapped[float]
    cholesterol: Mapped[float]

    # AI output ("Remarks"). `remarks` is the human readable text shown in the Remarks column,
    # `analysis` keeps the structured version and `risk_status` the overall indicator.
    remarks: Mapped[str | None] = mapped_column(Text, default=None)
    risk_status: Mapped[str | None] = mapped_column(String(20), default=None, index=True)
    analysis: Mapped[dict | None] = mapped_column(JSON, default=None)
    remarks_generated_at: Mapped[datetime | None] = mapped_column(default=None)

    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)


# Database-level safety net for duplicates (case-insensitive), in addition to the friendly
# check done in the repository layer.
Index("uq_patients_email_ci", func.lower(Patient.email), unique=True)
Index("uq_patients_name_dob_ci", func.lower(Patient.full_name), Patient.date_of_birth, unique=True)

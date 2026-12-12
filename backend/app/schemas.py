"""Pydantic request/response models."""
from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_serializer, field_validator

from . import validators

FIELD_LABELS = {
    "full_name": "Full name",
    "date_of_birth": "Date of birth",
    "email": "Email address",
    "glucose": "Glucose",
    "haemoglobin": "Haemoglobin",
    "cholesterol": "Cholesterol",
}
RiskStatus = Literal["normal", "attention", "inconclusive"]


class PatientInput(BaseModel):
    """Payload for POST /patients and PUT /patients/{id}. Validation lives in `validators`."""

    full_name: str
    date_of_birth: date
    email: str
    glucose: float
    haemoglobin: float
    cholesterol: float

    @field_validator("full_name", mode="before")
    @classmethod
    def _name(cls, v):
        return validators.validate_full_name(v)

    @field_validator("date_of_birth", mode="before")
    @classmethod
    def _dob(cls, v):
        return validators.parse_date_of_birth(v)

    @field_validator("email", mode="before")
    @classmethod
    def _email(cls, v):
        return validators.validate_email(v)

    @field_validator("glucose", "haemoglobin", "cholesterol", mode="before")
    @classmethod
    def _number(cls, v, info):
        return validators.parse_number(v, FIELD_LABELS[info.field_name])


class Observation(BaseModel):
    marker: Literal["glucose", "haemoglobin", "cholesterol"]
    note: str
    flag: RiskStatus


class Analysis(BaseModel):
    summary: str
    observations: list[Observation]
    missing_information: list[str]
    model: str


def _as_utc_iso(value: datetime | None) -> str | None:
    return value.replace(tzinfo=timezone.utc).isoformat() if value else None


class PatientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    date_of_birth: date
    email: str
    glucose: float
    haemoglobin: float
    cholesterol: float
    remarks: str | None
    risk_status: RiskStatus | None
    analysis: Analysis | None
    remarks_generated_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @field_serializer("remarks_generated_at", "created_at", "updated_at")
    def _utc(self, value):
        return _as_utc_iso(value)


class PatientUpdateResult(PatientOut):
    remarks_cleared: bool = False


class PatientPage(BaseModel):
    items: list[PatientOut]
    total: int
    page: int
    page_size: int
    pages: int


class ActivityItem(BaseModel):
    type: Literal["created", "analysed", "updated"]
    patient_id: int
    patient_name: str
    timestamp: str


class DashboardStats(BaseModel):
    total_patients: int
    added_last_7_days: int
    analyses_generated: int
    pending_analysis: int
    requiring_attention: int
    status_breakdown: dict[str, int]
    recent_patients: list[PatientOut]
    attention_patients: list[PatientOut]
    recent_activity: list[ActivityItem]

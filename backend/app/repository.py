"""Database access for patients. Routers never build queries themselves."""
import math
from datetime import timedelta

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .errors import ApiError
from .models import Patient, utcnow
from .schemas import ActivityItem, DashboardStats, PatientInput, PatientOut

STATUSES = ("normal", "attention", "inconclusive")
BLOOD_FIELDS = ("glucose", "haemoglobin", "cholesterol")


def _fmt_dob(p: Patient) -> str:
    return p.date_of_birth.strftime("%d.%m.%Y")


def _duplicate_error(existing: Patient, data: PatientInput) -> ApiError:
    same_email = existing.email.lower() == data.email.lower()
    same_identity = (
        existing.full_name.lower() == data.full_name.lower() and existing.date_of_birth == data.date_of_birth
    )
    matched = (["full_name", "date_of_birth"] if same_identity else []) + (["email"] if same_email else [])
    if same_email and same_identity:
        reason = "the same full name, date of birth and email address"
    elif same_email:
        reason = "the same email address"
    else:
        reason = "the same full name and date of birth"
    return ApiError(
        409,
        "duplicate_patient",
        f"Not saved: record #{existing.id} ({existing.full_name}, born {_fmt_dob(existing)}) "
        f"already exists with {reason}.",
        existing_patient_id=existing.id,
        matched_fields=matched,
    )


def _find_duplicate(db: Session, data: PatientInput, exclude_id: int | None = None) -> Patient | None:
    query = select(Patient).where(
        or_(
            func.lower(Patient.email) == data.email.lower(),
            and_(func.lower(Patient.full_name) == data.full_name.lower(), Patient.date_of_birth == data.date_of_birth),
        )
    )
    if exclude_id is not None:
        query = query.where(Patient.id != exclude_id)
    return db.scalars(query.order_by(Patient.id)).first()


def get_patient(db: Session, patient_id: int) -> Patient:
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise ApiError(404, "not_found", f"Patient record #{patient_id} was not found.")
    return patient


def create_patient(db: Session, data: PatientInput) -> Patient:
    if existing := _find_duplicate(db, data):
        raise _duplicate_error(existing, data)
    patient = Patient(**data.model_dump())
    db.add(patient)
    try:
        db.commit()
    except IntegrityError:  # lost a race with a concurrent request; the unique indexes caught it
        db.rollback()
        existing = _find_duplicate(db, data)
        if existing:
            raise _duplicate_error(existing, data) from None
        raise
    return patient


def update_patient(db: Session, patient_id: int, data: PatientInput) -> tuple[Patient, bool]:
    """Returns (patient, remarks_cleared). Remarks are cleared when the values they describe change."""
    patient = get_patient(db, patient_id)
    if existing := _find_duplicate(db, data, exclude_id=patient_id):
        raise _duplicate_error(existing, data)

    changed_inputs = any(getattr(patient, f) != getattr(data, f) for f in (*BLOOD_FIELDS, "date_of_birth"))
    cleared = changed_inputs and patient.remarks is not None
    for field, value in data.model_dump().items():
        setattr(patient, field, value)
    if cleared:
        patient.remarks = patient.risk_status = patient.analysis = patient.remarks_generated_at = None
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "duplicate_patient", "Not saved: another record already uses these details.") from None
    return patient, cleared


def delete_patient(db: Session, patient_id: int) -> Patient:
    patient = get_patient(db, patient_id)
    db.delete(patient)
    db.commit()
    return patient


def save_remarks(db: Session, patient: Patient, remarks: str, risk_status: str, analysis: dict) -> Patient:
    patient.remarks, patient.risk_status, patient.analysis = remarks, risk_status, analysis
    patient.remarks_generated_at = utcnow()
    db.commit()
    return patient


def _patient_filter_query(q: str | None, status: str | None):
    query = select(Patient)
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(Patient.full_name).like(like),
                func.lower(Patient.email).like(like),
                func.lower(func.coalesce(Patient.remarks, "")).like(like),
            )
        )
    if status == "unanalysed":
        query = query.where(Patient.risk_status.is_(None))
    elif status in STATUSES:
        query = query.where(Patient.risk_status == status)
    return query


def list_patients(db: Session, q: str | None, status: str | None, page: int, page_size: int) -> dict:
    query = _patient_filter_query(q, status)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(Patient.created_at.desc(), Patient.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": max(1, math.ceil(total / page_size)),
    }


def list_all_patients(db: Session, q: str | None = None, status: str | None = None) -> list[Patient]:
    """Return all matching patients (unpaginated) for CSV export."""
    query = _patient_filter_query(q, status)
    return list(db.scalars(query.order_by(Patient.created_at.desc(), Patient.id.desc())).all())


def dashboard_stats(db: Session) -> DashboardStats:
    total = db.scalar(select(func.count(Patient.id))) or 0
    week_ago = utcnow() - timedelta(days=7)
    added_week = db.scalar(select(func.count(Patient.id)).where(Patient.created_at >= week_ago)) or 0

    counts = dict(db.execute(select(Patient.risk_status, func.count()).group_by(Patient.risk_status)).all())
    breakdown = {s: counts.get(s, 0) for s in STATUSES}
    breakdown["unanalysed"] = counts.get(None, 0)

    recent = db.scalars(select(Patient).order_by(Patient.created_at.desc(), Patient.id.desc()).limit(5)).all()
    attention = db.scalars(
        select(Patient).where(Patient.risk_status == "attention").order_by(Patient.updated_at.desc()).limit(5)
    ).all()

    events: list[tuple] = []
    for p in db.scalars(select(Patient).order_by(Patient.updated_at.desc()).limit(40)):
        events.append((p.created_at, "created", p))
        if p.remarks_generated_at:
            events.append((p.remarks_generated_at, "analysed", p))
        reference = p.remarks_generated_at or p.created_at
        if abs((p.updated_at - reference).total_seconds()) > 2:
            events.append((p.updated_at, "updated", p))
    events.sort(key=lambda e: e[0], reverse=True)
    activity = [
        ActivityItem(
            type=kind, patient_id=p.id, patient_name=p.full_name, timestamp=ts.isoformat() + "+00:00"
        )
        for ts, kind, p in events[:8]
    ]
    return DashboardStats(
        total_patients=total,
        added_last_7_days=added_week,
        analyses_generated=sum(breakdown[s] for s in STATUSES),
        pending_analysis=breakdown["unanalysed"],
        requiring_attention=breakdown["attention"],
        status_breakdown=breakdown,
        recent_patients=[PatientOut.model_validate(p) for p in recent],
        attention_patients=[PatientOut.model_validate(p) for p in attention],
        recent_activity=activity,
    )

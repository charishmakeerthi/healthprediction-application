"""CRUD + AI remarks endpoints."""
import csv
import io
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from .. import repository
from ..config import get_settings
from ..database import get_db
from ..errors import ApiError
from ..schemas import PatientInput, PatientOut, PatientPage, PatientUpdateResult
from ..services.ai_service import AIHealthService, AIServiceError, PatientProfile, age_in_years

router = APIRouter(prefix="/patients", tags=["patients"])


def get_ai_service() -> AIHealthService:
    return AIHealthService(get_settings())


@router.post("", response_model=PatientOut, status_code=201, responses={409: {"description": "Duplicate record"}})
def create_patient(payload: PatientInput, db: Session = Depends(get_db)):
    return repository.create_patient(db, payload)


@router.get("", response_model=PatientPage)
def list_patients(
    q: str | None = Query(None, description="Search name, email or remarks"),
    status: Literal["normal", "attention", "inconclusive", "unanalysed"] | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return repository.list_patients(db, q, status, page, page_size)


@router.get("/export.csv")
def export_patients_csv(
    q: str | None = Query(None, description="Search name, email or remarks"),
    status: Literal["normal", "attention", "inconclusive", "unanalysed"] | None = None,
    db: Session = Depends(get_db),
):
    """Stream matching patient records as a downloadable CSV file."""
    rows = repository.list_all_patients(db, q, status)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "ID", "Full Name", "Date of Birth", "Email",
        "Glucose", "Haemoglobin", "Cholesterol", "Risk Status", "Remarks", "Remarks Generated At",
    ])
    for p in rows:
        writer.writerow([
            p.id,
            p.full_name,
            p.date_of_birth.strftime("%d.%m.%Y"),
            p.email,
            f"{p.glucose:g}",
            f"{p.haemoglobin:g}",
            f"{p.cholesterol:g}",
            p.risk_status or "unanalysed",
            (p.remarks or "").replace("\r\n", " ").replace("\n", " "),
            p.remarks_generated_at.isoformat() if p.remarks_generated_at else "",
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="careledger-patients.csv"'},
    )


@router.get("/{patient_id}", response_model=PatientOut)
def read_patient(patient_id: int, db: Session = Depends(get_db)):
    return repository.get_patient(db, patient_id)


@router.put("/{patient_id}", response_model=PatientUpdateResult)
def update_patient(patient_id: int, payload: PatientInput, db: Session = Depends(get_db)):
    patient, cleared = repository.update_patient(db, patient_id, payload)
    result = PatientUpdateResult.model_validate(patient)
    result.remarks_cleared = cleared
    return result


@router.delete("/{patient_id}")
def delete_patient(patient_id: int, db: Session = Depends(get_db)):
    patient = repository.delete_patient(db, patient_id)
    return {"message": f"Patient record #{patient.id} ({patient.full_name}) was deleted.", "id": patient.id}


@router.post("/{patient_id}/generate-remarks", response_model=PatientOut)
def generate_remarks(patient_id: int, db: Session = Depends(get_db), ai: AIHealthService = Depends(get_ai_service)):
    patient = repository.get_patient(db, patient_id)
    profile = PatientProfile(
        age_years=age_in_years(patient.date_of_birth),
        glucose=patient.glucose,
        haemoglobin=patient.haemoglobin,
        cholesterol=patient.cholesterol,
    )
    try:
        result = ai.analyse(profile)
    except AIServiceError as exc:
        # The patient record is left untouched on failure.
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    return repository.save_remarks(db, patient, result.remarks, result.risk_status, result.analysis)

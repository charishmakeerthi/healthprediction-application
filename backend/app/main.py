"""FastAPI application entry point."""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import get_settings
from .database import init_db
from .errors import ApiError
from .routers import patients, system
from .schemas import FIELD_LABELS


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Health Prediction API",
    version="1.0.0",
    description="Patient records with validation, SQLite persistence and AI-generated informational remarks.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ApiError)
async def api_error_handler(_: Request, exc: ApiError):
    return JSONResponse(status_code=exc.status_code, content=exc.payload())


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError):
    errors = []
    for err in exc.errors():
        field = str(err["loc"][-1]) if err["loc"] else "body"
        label = FIELD_LABELS.get(field, field)
        if err["type"] == "missing":
            message = f"{label} is required."
        elif err["type"] == "value_error" and "ctx" in err:
            message = str(err["ctx"]["error"])
        elif err["type"] == "json_invalid":
            message = "The request body is not valid JSON."
        else:
            message = f"{label}: {err['msg']}"
        errors.append({"field": field, "message": message})
    return JSONResponse(
        status_code=422,
        content={"detail": "Validation failed. Nothing was saved.", "code": "validation_error", "errors": errors},
    )


app.include_router(system.router)
app.include_router(patients.router)

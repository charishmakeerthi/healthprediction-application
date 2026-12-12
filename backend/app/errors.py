"""Application error type and the structured error payload used by every endpoint."""
from typing import Any


class ApiError(Exception):
    def __init__(self, status_code: int, code: str, detail: str, **extra: Any) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.code = code
        self.detail = detail
        self.extra = extra

    def payload(self) -> dict[str, Any]:
        return {"detail": self.detail, "code": self.code, **self.extra}

"""Pure validation helpers (no FastAPI/Pydantic dependency) so they are easy to unit test."""
import calendar
import math
import re
from datetime import date, datetime

MONTH_NAMES = [m for m in calendar.month_name][1:]
DOB_DMY = re.compile(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})")
DOB_ISO = re.compile(r"(\d{4})-(\d{2})-(\d{2})")
EMAIL = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}")
MIN_DOB = date(1900, 1, 1)


def parse_date_of_birth(value: object, today: date | None = None) -> date:
    """Accept dd.mm.yyyy, dd/mm/yyyy, dd-mm-yyyy or ISO yyyy-mm-dd and return a real, past date."""
    today = today or date.today()
    if isinstance(value, datetime):
        parsed = value.date()
    elif isinstance(value, date):
        parsed = value
    elif isinstance(value, str):
        text = value.strip()
        if not text:
            raise ValueError("Date of birth is required.")
        if match := DOB_DMY.fullmatch(text):
            day, month, year = (int(g) for g in match.groups())
        elif match := DOB_ISO.fullmatch(text):
            year, month, day = (int(g) for g in match.groups())
        else:
            raise ValueError("Date of birth must be in dd.mm.yyyy or dd/mm/yyyy format.")
        if not 1 <= month <= 12:
            raise ValueError(f"'{text}' is not a real date: month must be between 01 and 12.")
        days_in_month = calendar.monthrange(year, month)[1]
        if not 1 <= day <= days_in_month:
            raise ValueError(
                f"'{text}' is not a real calendar date: {MONTH_NAMES[month - 1]} {year} "
                f"has only {days_in_month} days."
            )
        parsed = date(year, month, day)
    else:
        raise ValueError("Date of birth is required.")

    if parsed > today:
        raise ValueError("Date of birth cannot be in the future.")
    if parsed < MIN_DOB:
        raise ValueError("Date of birth must be on or after 01.01.1900.")
    return parsed


def validate_email(value: object) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Email address is required.")
    email = value.strip()
    if len(email) > 254 or ".." in email or not EMAIL.fullmatch(email):
        raise ValueError(
            "Enter a valid email address in the form name@domain.com "
            "(it needs an '@' and a domain such as 'gmail.com')."
        )
    return email


def validate_full_name(value: object) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Full name is required.")
    name = " ".join(value.split())
    if not 2 <= len(name) <= 120:
        raise ValueError("Full name must be between 2 and 120 characters.")
    if not any(c.isalpha() for c in name) or any(not (c.isalpha() or c in " .'-") for c in name):
        raise ValueError("Full name may contain only letters, spaces, hyphens, apostrophes and full stops.")
    return name


def parse_number(value: object, label: str) -> float:
    """Blood-test values: any finite number > 0. Reference ranges are deliberately NOT enforced."""
    if isinstance(value, bool) or value is None:
        raise ValueError(f"{label} is required and must be a number.")
    if isinstance(value, (int, float)):
        number = float(value)
    elif isinstance(value, str):
        text = value.strip()
        if not text:
            raise ValueError(f"{label} is required and must be a number.")
        try:
            number = float(text)
        except ValueError:
            raise ValueError(f"{label} must be a number (for example 5.4); '{text}' is not numeric.") from None
    else:
        raise ValueError(f"{label} must be a number.")
    if not math.isfinite(number):
        raise ValueError(f"{label} must be a finite number.")
    if number <= 0:
        raise ValueError(f"{label} must be greater than 0.")
    return number

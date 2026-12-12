from datetime import date

import pytest

from app import validators as v


@pytest.mark.parametrize("text,expected", [
    ("28.01.1960", date(1960, 1, 28)),
    ("28/01/1960", date(1960, 1, 28)),
    ("1960-01-28", date(1960, 1, 28)),
    ("29.02.2000", date(2000, 2, 29)),
])
def test_valid_dates(text, expected):
    assert v.parse_date_of_birth(text) == expected


@pytest.mark.parametrize("text,fragment", [
    ("31.11.2001", "November 2001 has only 30 days"),
    ("29.02.2001", "February 2001 has only 28 days"),
    ("10.13.1990", "month must be between 01 and 12"),
    ("19.10.2030", "cannot be in the future"),
    ("1990", "dd.mm.yyyy"),
    ("", "required"),
    ("01.01.1800", "1900"),
])
def test_invalid_dates(text, fragment):
    with pytest.raises(ValueError, match=fragment):
        v.parse_date_of_birth(text)


@pytest.mark.parametrize("email", ["robyn@gmail.com", "timd@smh.com.au", "Larry@hotmail.com", "a.b+c@x-y.co"])
def test_valid_emails(email):
    assert v.validate_email(email) == email


@pytest.mark.parametrize("email", ["hunter@gmail", "Kris.wu.gmail.com", "@x.com", "a@.com", "a b@x.com", "a@x..com", ""])
def test_invalid_emails(email):
    with pytest.raises(ValueError):
        v.validate_email(email)


@pytest.mark.parametrize("raw,expected", [("232", 232.0), ("13.5", 13.5), (7.6, 7.6), (" 18.6 ", 18.6)])
def test_numbers_accept_any_positive_value(raw, expected):
    assert v.parse_number(raw, "Glucose") == expected


@pytest.mark.parametrize("raw", ["abc", "", "nan", "inf", "-5", "0", True, None, "12,5"])
def test_numbers_reject(raw):
    with pytest.raises(ValueError):
        v.parse_number(raw, "Glucose")


def test_names():
    assert v.validate_full_name("  Madison   XI ") == "Madison XI"
    with pytest.raises(ValueError):
        v.validate_full_name("R2D2!")

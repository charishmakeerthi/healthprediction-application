/** Client-side mirror of backend/app/validators.py. The backend remains the source of truth. */
import type { PatientPayload } from "../api/types";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export type FormErrors = Partial<Record<keyof PatientPayload, string>>;

export function validateName(v: string): string | null {
  const name = v.trim().replace(/\s+/g, " ");
  if (!name) return "Full name is required.";
  if (name.length < 2 || name.length > 120) return "Full name must be between 2 and 120 characters.";
  if (!/^[\p{L} .'-]+$/u.test(name)) return "Full name may contain only letters, spaces, hyphens, apostrophes and full stops.";
  return null;
}

export function validateDob(v: string): string | null {
  const text = v.trim();
  if (!text) return "Date of birth is required.";
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text);
  if (!m) return "Date of birth must be in dd.mm.yyyy or dd/mm/yyyy format.";
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12) return `'${text}' is not a real date: month must be between 01 and 12.`;
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day < 1 || day > daysInMonth) return `'${text}' is not a real calendar date: ${MONTHS[month - 1]} ${year} has only ${daysInMonth} days.`;
  const dob = new Date(year, month - 1, day);
  if (dob > new Date()) return "Date of birth cannot be in the future.";
  if (year < 1900) return "Date of birth must be on or after 01.01.1900.";
  return null;
}

export function validateEmail(v: string): string | null {
  const email = v.trim();
  if (!email) return "Email address is required.";
  if (email.length > 254 || email.includes("..") || !EMAIL.test(email))
    return "Enter a valid email address in the form name@domain.com (it needs an '@' and a domain such as 'gmail.com').";
  return null;
}

export function validateNumber(v: string, label: string): string | null {
  const text = v.trim();
  if (!text) return `${label} is required and must be a number.`;
  const n = Number(text);
  if (!Number.isFinite(n)) return `${label} must be a number (for example 5.4); '${text}' is not numeric.`;
  if (n <= 0) return `${label} must be greater than 0.`;
  return null;
}

export function validateForm(f: PatientPayload): FormErrors {
  const errors: FormErrors = {};
  const checks: [keyof PatientPayload, string | null][] = [
    ["full_name", validateName(f.full_name)],
    ["date_of_birth", validateDob(f.date_of_birth)],
    ["email", validateEmail(f.email)],
    ["glucose", validateNumber(f.glucose, "Glucose")],
    ["haemoglobin", validateNumber(f.haemoglobin, "Haemoglobin")],
    ["cholesterol", validateNumber(f.cholesterol, "Cholesterol")],
  ];
  for (const [k, msg] of checks) if (msg) errors[k] = msg;
  return errors;
}

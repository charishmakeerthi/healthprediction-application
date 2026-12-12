import type { DashboardStats, HealthInfo, Patient, PatientPage, PatientPayload, PatientUpdateResult, StatusFilter } from "./types";

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "http://localhost:8000";

export interface FieldError { field: string; message: string }

/** Error thrown for every non-2xx response; carries the backend's structured payload. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = "error",
    public fieldErrors: FieldError[] = [],
    public existingPatientId?: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(0, `Cannot reach the backend at ${API_URL}. Is the API server running?`, "network_error");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      res.status,
      body?.detail && typeof body.detail === "string" ? body.detail : `Request failed (HTTP ${res.status}).`,
      body?.code,
      body?.errors ?? [],
      body?.existing_patient_id,
    );
  }
  return body as T;
}

const json = (method: string, data?: unknown): RequestInit => ({ method, body: data ? JSON.stringify(data) : undefined });

export const api = {
  health: () => request<HealthInfo>("/health"),
  stats: () => request<DashboardStats>("/stats"),
  listPatients: (p: { q?: string; status?: StatusFilter; page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (p.q) qs.set("q", p.q);
    if (p.status) qs.set("status", p.status);
    qs.set("page", String(p.page ?? 1));
    qs.set("page_size", String(p.page_size ?? 10));
    return request<PatientPage>(`/patients?${qs}`);
  },
  getPatient: (id: number | string) => request<Patient>(`/patients/${id}`),
  createPatient: (d: PatientPayload) => request<Patient>("/patients", json("POST", d)),
  updatePatient: (id: number, d: PatientPayload) => request<PatientUpdateResult>(`/patients/${id}`, json("PUT", d)),
  deletePatient: (id: number) => request<{ message: string; id: number }>(`/patients/${id}`, json("DELETE")),
  generateRemarks: (id: number) => request<Patient>(`/patients/${id}/generate-remarks`, json("POST")),
  exportCsvUrl: (p: { q?: string; status?: StatusFilter } = {}) => {
    const qs = new URLSearchParams();
    if (p.q) qs.set("q", p.q);
    if (p.status) qs.set("status", p.status);
    const query = qs.toString();
    return `${API_URL}/patients/export.csv${query ? `?${query}` : ""}`;
  },
};

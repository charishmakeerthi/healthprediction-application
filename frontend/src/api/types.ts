export type RiskStatus = "normal" | "attention" | "inconclusive";
export type StatusFilter = RiskStatus | "unanalysed" | "";

export interface Observation { marker: "glucose" | "haemoglobin" | "cholesterol"; note: string; flag: RiskStatus }
export interface Analysis { summary: string; observations: Observation[]; missing_information: string[]; model: string }

export interface Patient {
  id: number;
  full_name: string;
  date_of_birth: string; // ISO yyyy-mm-dd
  email: string;
  glucose: number;
  haemoglobin: number;
  cholesterol: number;
  remarks: string | null;
  risk_status: RiskStatus | null;
  analysis: Analysis | null;
  remarks_generated_at: string | null;
  created_at: string;
  updated_at: string;
}
export type PatientUpdateResult = Patient & { remarks_cleared: boolean };

export interface PatientPage { items: Patient[]; total: number; page: number; page_size: number; pages: number }
export interface PatientPayload { full_name: string; date_of_birth: string; email: string; glucose: string; haemoglobin: string; cholesterol: string }

export interface ActivityItem { type: "created" | "analysed" | "updated"; patient_id: number; patient_name: string; timestamp: string }
export interface DashboardStats {
  total_patients: number; added_last_7_days: number; analyses_generated: number; pending_analysis: number; requiring_attention: number;
  status_breakdown: Record<RiskStatus | "unanalysed", number>;
  recent_patients: Patient[]; attention_patients: Patient[]; recent_activity: ActivityItem[];
}
export interface HealthInfo { status: string; database: string; ai_configured: boolean; ai_provider: string; ai_model: string }

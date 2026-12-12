import { useState } from "react";
import { api, ApiError } from "../api/client";
import type { Patient } from "../api/types";
import { useToast } from "../components/ui/Toast";

/** Calls POST /patients/{id}/generate-remarks and tracks loading/error state for the UI. */
export function useGenerate() {
  const toast = useToast();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(id: number): Promise<Patient | null> {
    setGenerating(true);
    setError(null);
    try {
      const patient = await api.generateRemarks(id);
      toast("success", "AI analysis generated and saved to Remarks.");
      return patient;
    } catch (e) {
      const message = e instanceof ApiError ? e.message : "Unexpected error while generating the analysis.";
      setError(message);
      toast("error", message);
      return null;
    } finally {
      setGenerating(false);
    }
  }
  return { generating, error, run, clearError: () => setError(null) };
}

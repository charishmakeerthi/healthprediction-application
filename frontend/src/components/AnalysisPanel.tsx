import type { Patient } from "../api/types";
import { formatDateTime, num } from "../lib/format";
import { Button } from "./ui/Button";
import { Icon } from "./ui/Icon";
import { ErrorState, Skeleton, STATUS_META } from "./ui/primitives";

const LABEL = { glucose: "Glucose", haemoglobin: "Haemoglobin", cholesterol: "Cholesterol" } as const;

interface Props { patient: Patient; generating: boolean; error: string | null; onGenerate: () => void }

export function AnalysisPanel({ patient, generating, error, onGenerate }: Props) {
  const a = patient.analysis;
  const meta = patient.risk_status ? STATUS_META[patient.risk_status] : null;

  if (generating) {
    return (
      <div className="space-y-3 p-5" aria-busy="true" aria-live="polite">
        <div className="flex items-center gap-2 text-sm font-medium text-brand-700"><Icon name="sparkles" />Sending blood-test values to the AI service…</div>
        <Skeleton className="h-16 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-4/5" />
      </div>
    );
  }

  return (
    <div className="space-y-4 p-5">
      {error && <ErrorState message={error} onRetry={onGenerate} />}
      {!a || !meta ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line bg-canvas/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">No AI analysis yet</p>
            <p className="mt-0.5 text-sm text-ink-3">Generate informational observations from the saved blood-test values.</p>
          </div>
          <Button icon="sparkles" onClick={onGenerate}>Generate AI analysis</Button>
        </div>
      ) : (
        <>
          <div className={`flex items-start gap-3 rounded-lg p-4 ${meta.cls}`}>
            <Icon name={meta.icon} className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-sm font-semibold">{meta.label}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink">{a.summary}</p>
            </div>
          </div>

          <ul className="divide-y divide-line rounded-lg border border-line">
            {a.observations.map((o) => {
              const m = STATUS_META[o.flag];
              return (
                <li key={o.marker} className="grid gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[150px_1fr]">
                  <div>
                    <p className="text-sm font-semibold">{LABEL[o.marker]} <span className="font-normal text-ink-3">· {num(patient[o.marker])}</span></p>
                    <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${m.cls}`}><span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />{m.label}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-ink-2">{o.note}</p>
                </li>
              );
            })}
          </ul>

          {a.missing_information.length > 0 && (
            <div className="rounded-lg bg-canvas p-4">
              <p className="text-sm font-semibold">Additional information needed for a clinical interpretation</p>
              <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm text-ink-2 sm:grid-cols-2">
                {a.missing_information.map((m) => <li key={m} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-3" />{m}</li>)}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-ink-3">
              Informational only — not a medical diagnosis. Generated {formatDateTime(patient.remarks_generated_at)} by {a.model}.
              Units and reference ranges were not supplied, so values are not judged against assumed ranges.
            </p>
            <Button variant="secondary" icon="sparkles" onClick={onGenerate}>Regenerate</Button>
          </div>
        </>
      )}
    </div>
  );
}

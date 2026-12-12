import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Patient } from "../api/types";
import { AnalysisPanel } from "../components/AnalysisPanel";
import { Button, LinkButton } from "../components/ui/Button";
import { Avatar, Card, CardHeader, EmptyState, ErrorState, PageHeading, Skeleton, STATUS_META } from "../components/ui/primitives";
import { Icon } from "../components/ui/Icon";
import { useToast } from "../components/ui/Toast";
import { formatDob, num } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useGenerate } from "../lib/useGenerate";

export default function AIAnalysis() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState("");
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const { data, error, loading, reload } = useAsync(() => api.listPatients({ page_size: 100 }), []);
  const gen = useGenerate();
  const toast = useToast();

  const items = data?.items ?? [];
  const pending = items.filter((p) => !p.analysis);
  const selectedId = Number(params.get("id")) || items[0]?.id;
  const selected: Patient | undefined = items.find((p) => p.id === selectedId);
  const shown = items.filter((p) => p.full_name.toLowerCase().includes(filter.trim().toLowerCase()));

  async function analyseAllPending() {
    if (pending.length === 0 || batchProgress) return;
    let succeeded = 0;
    let failed = 0;
    for (let i = 0; i < pending.length; i++) {
      const p = pending[i];
      setBatchProgress({ done: i, total: pending.length, current: p.full_name });
      try {
        await api.generateRemarks(p.id);
        succeeded++;
      } catch (e) {
        failed++;
        if (e instanceof ApiError && e.code === "ai_not_configured") {
          toast("error", e.message);
          break;
        }
      }
    }
    setBatchProgress(null);
    if (succeeded > 0) toast("success", `Generated AI analysis for ${succeeded} ${succeeded === 1 ? "patient" : "patients"}.`);
    if (failed > 0 && succeeded > 0) toast("info", `${failed} ${failed === 1 ? "record" : "records"} could not be analysed.`);
    reload();
  }

  return (
    <>
      <PageHeading
        title="AI Health Analysis"
        description="Select a patient to view or generate informational observations. Results come from the external AI service and are never confirmed diagnoses."
        actions={
          pending.length > 0 ? (
            <Button icon="sparkles" loading={!!batchProgress} disabled={gen.generating || !!batchProgress} onClick={analyseAllPending}>
              {batchProgress ? `Analysing ${batchProgress.done + 1}/${batchProgress.total}…` : `Analyse all pending (${pending.length})`}
            </Button>
          ) : undefined
        }
      />
      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96 w-full" /> : items.length === 0 ? (
        <Card><EmptyState icon="sparkles" title="No patients to analyse" text="Add a patient record first; the AI analysis uses the saved blood-test values." action={<LinkButton to="/patients/new" icon="plus">Add patient</LinkButton>} /></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <Card className="self-start">
            <div className="border-b border-line p-3">
              <div className="relative">
                <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" aria-label="Filter patients"
                  className="h-9 w-full rounded-lg border border-line pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
              </div>
            </div>
            <ul className="max-h-[260px] divide-y divide-line overflow-y-auto lg:max-h-[560px]">
              {shown.map((p) => (
                <li key={p.id}>
                  <button onClick={() => setParams({ id: String(p.id) })} aria-current={p.id === selectedId}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${p.id === selectedId ? "bg-brand-50" : "hover:bg-canvas"}`}>
                    <Avatar name={p.full_name} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.full_name}</span>
                      <span className="block text-xs text-ink-3">{p.risk_status ? STATUS_META[p.risk_status].label : "Not analysed"}</span></span>
                    <span className={`h-2 w-2 shrink-0 rounded-full ${p.risk_status ? STATUS_META[p.risk_status].dot : "border border-ink-3"}`} />
                  </button>
                </li>
              ))}
              {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-3">No matches.</li>}
            </ul>
          </Card>

          {selected && (
            <div className="space-y-6">
              <Card>
                <CardHeader title={selected.full_name} subtitle={`Born ${formatDob(selected.date_of_birth)} · ${selected.email}`}
                  action={<LinkButton to={`/patients/${selected.id}`} variant="secondary" icon="eye">Open record</LinkButton>} />
                <dl className="grid grid-cols-3 divide-x divide-line">
                  {([["Glucose", selected.glucose], ["Haemoglobin", selected.haemoglobin], ["Cholesterol", selected.cholesterol]] as const).map(([l, v]) => (
                    <div key={l} className="px-3 py-4 text-center sm:px-5 sm:text-left"><dt className="text-xs font-medium text-ink-3">Submitted {l.toLowerCase()}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{num(v)}</dd></div>
                  ))}
                </dl>
              </Card>
              <Card>
                <CardHeader title="AI-generated remarks" subtitle="Informational risk observations" />
                <AnalysisPanel patient={selected} generating={gen.generating} error={gen.error} onGenerate={() => gen.run(selected.id).then((u) => u && reload())} />
              </Card>
            </div>
          )}
        </div>
      )}
    </>
  );
}

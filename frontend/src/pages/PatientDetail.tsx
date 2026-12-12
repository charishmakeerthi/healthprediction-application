import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { AnalysisPanel } from "../components/AnalysisPanel";
import { Button, LinkButton } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Avatar, Card, CardHeader, Crumbs, ErrorState, Skeleton, StatusBadge } from "../components/ui/primitives";
import { useToast } from "../components/ui/Toast";
import { ageFromIso, formatDateTime, formatDob, num } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useGenerate } from "../lib/useGenerate";

const UNIT_GUIDES = {
  conventional: [
    { key: "glucose" as const, label: "Glucose", unit: "mg/dL (fasting adult)", low: 70, high: 99, max: 260 },
    { key: "haemoglobin" as const, label: "Haemoglobin", unit: "g/dL (adult)", low: 12.0, high: 17.5, max: 22 },
    { key: "cholesterol" as const, label: "Cholesterol", unit: "mg/dL (desirable <200)", low: 100, high: 200, max: 350 },
  ],
  si: [
    { key: "glucose" as const, label: "Glucose", unit: "mmol/L (fasting adult)", low: 3.9, high: 5.5, max: 15 },
    { key: "haemoglobin" as const, label: "Haemoglobin", unit: "g/L (adult)", low: 120, high: 175, max: 220 },
    { key: "cholesterol" as const, label: "Cholesterol", unit: "mmol/L (desirable <5.2)", low: 2.5, high: 5.2, max: 10 },
  ],
};

function UnitReferenceCard({ glucose, haemoglobin, cholesterol }: { glucose: number; haemoglobin: number; cholesterol: number }) {
  const [system, setSystem] = useState<"conventional" | "si">("conventional");
  const values = { glucose, haemoglobin, cholesterol };
  const items = UNIT_GUIDES[system];
  return (
    <Card>
      <CardHeader
        title="Informational unit reference guide"
        subtitle="Compare stored numbers against common reference bands (units are not recorded)"
        action={
          <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5 text-xs font-semibold">
            <button type="button" onClick={() => setSystem("conventional")}
              className={`rounded-md px-2.5 py-1 transition-colors ${system === "conventional" ? "bg-white text-ink shadow-xs" : "text-ink-3 hover:text-ink"}`}>
              mg/dL · g/dL
            </button>
            <button type="button" onClick={() => setSystem("si")}
              className={`rounded-md px-2.5 py-1 transition-colors ${system === "si" ? "bg-white text-ink shadow-xs" : "text-ink-3 hover:text-ink"}`}>
              SI (mmol/L · g/L)
            </button>
          </div>
        }
      />
      <div className="space-y-4 p-5">
        {items.map((item) => {
          const val = values[item.key];
          const pct = Math.min(100, Math.max(0, (val / item.max) * 100));
          const lowPct = (item.low / item.max) * 100;
          const highPct = (item.high / item.max) * 100;
          const inBand = val >= item.low && val <= item.high;
          return (
            <div key={item.key}>
              <div className="mb-1.5 flex items-baseline justify-between text-sm">
                <span className="font-semibold">{item.label} <span className="font-normal text-ink-3">({item.unit})</span></span>
                <span className={`text-xs font-semibold ${inBand ? "text-ok-fg" : "text-warn-fg"}`}>
                  {num(val)} · {inBand ? `Within ${item.low}–${item.high}` : val < item.low ? `Below ${item.low}` : `Above ${item.high}`}
                </span>
              </div>
              <div className="relative h-2.5 overflow-hidden rounded-full bg-mute-bg">
                <div className="absolute inset-y-0 bg-ok-bg" style={{ left: `${lowPct}%`, width: `${highPct - lowPct}%` }} />
                <div className={`absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${inBand ? "bg-ok-fg" : "bg-warn-fg"}`} style={{ left: `${pct}%` }} />
              </div>
            </div>
          );
        })}
        <p className="text-xs text-ink-3">Informational visualization only — does not alter stored values or represent a clinical diagnosis.</p>
      </div>
    </Card>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-xs font-medium text-ink-3">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{children}</dd></div>;
}

export default function PatientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: p, error, loading, reload } = useAsync(() => api.getPatient(id!), [id]);
  const gen = useGenerate();
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !p) return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-32 w-full" /><Skeleton className="h-64 w-full" /></div>;

  async function remove() {
    setDeleting(true);
    try { await api.deletePatient(p!.id); toast("success", `${p!.full_name} was deleted.`); navigate("/patients"); }
    catch (e) { toast("error", e instanceof ApiError ? e.message : "Delete failed."); setDeleting(false); }
  }

  const blood = [["Glucose", p.glucose], ["Haemoglobin", p.haemoglobin], ["Cholesterol", p.cholesterol]] as const;
  return (
    <>
      <div className="mb-3"><Crumbs items={[{ label: "Patients", to: "/patients" }, { label: p.full_name }]} /></div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={p.full_name} size="lg" />
          <div><h1 className="text-2xl font-bold tracking-tight">{p.full_name}</h1><div className="mt-1.5"><StatusBadge status={p.risk_status} /></div></div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="secondary" icon="printer" onClick={() => window.print()}>Print report</Button>
          <LinkButton to={`/patients/${p.id}/edit`} variant="secondary" icon="pencil">Edit</LinkButton>
          <Button variant="secondary" icon="trash" className="text-danger" onClick={() => setConfirm(true)}>Delete</Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Blood test values" subtitle="As entered. Units were not recorded." />
            <dl className="grid grid-cols-3 divide-x divide-line">
              {blood.map(([label, v]) => (
                <div key={label} className="px-3 py-5 text-center sm:px-5 sm:text-left">
                  <dt className="text-xs font-medium text-ink-3">{label}</dt>
                  <dd className="mt-1.5 text-2xl font-bold tabular-nums sm:text-[28px]">{num(v)}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <UnitReferenceCard glucose={p.glucose} haemoglobin={p.haemoglobin} cholesterol={p.cholesterol} />
          <Card>
            <CardHeader title="AI remarks" subtitle="Informational observations — not a diagnosis" />
            <AnalysisPanel patient={p} generating={gen.generating} error={gen.error} onGenerate={() => gen.run(p.id).then((u) => u && reload())} />
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Personal information" />
            <dl className="space-y-4 p-5">
              <Info label="Date of birth">{formatDob(p.date_of_birth)} <span className="font-normal text-ink-3">· {ageFromIso(p.date_of_birth)} years</span></Info>
              <Info label="Email"><a href={`mailto:${p.email}`} className="text-brand-700 hover:underline">{p.email}</a></Info>
            </dl>
          </Card>
          <Card>
            <CardHeader title="Record history" />
            <dl className="space-y-4 p-5">
              <Info label="Record ID">#{p.id}</Info>
              <Info label="Created">{formatDateTime(p.created_at)}</Info>
              <Info label="Last updated">{formatDateTime(p.updated_at)}</Info>
              <Info label="AI analysis generated">{formatDateTime(p.remarks_generated_at)}</Info>
            </dl>
          </Card>
        </div>
      </div>

      <ConfirmDialog open={confirm} title="Delete patient record?" confirmLabel="Confirm delete" busy={deleting} onConfirm={remove} onCancel={() => setConfirm(false)}>
        You are about to permanently delete <strong className="text-ink">{p.full_name}</strong> ({p.email}), including any saved AI remarks. This cannot be undone.
      </ConfirmDialog>
    </>
  );
}

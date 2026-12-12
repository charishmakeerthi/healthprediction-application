import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Patient, PatientPayload } from "../api/types";
import { AnalysisPanel } from "../components/AnalysisPanel";
import { Button, LinkButton } from "../components/ui/Button";
import { Field, Notice } from "../components/ui/Field";
import { Icon } from "../components/ui/Icon";
import { Card, Crumbs, ErrorState, PageHeading, Skeleton } from "../components/ui/primitives";
import { useToast } from "../components/ui/Toast";
import { isoToDobInput } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useGenerate } from "../lib/useGenerate";
import { validateForm, type FormErrors } from "../lib/validate";

const EMPTY: PatientPayload = { full_name: "", date_of_birth: "", email: "", glucose: "", haemoglobin: "", cholesterol: "" };

function Section({ n, title, text, children }: { n: number; title: string; text: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 border-b border-line p-5 last:border-b-0 lg:grid-cols-[220px_1fr] lg:gap-8">
      <div>
        <h2 className="text-[15px] font-semibold"><span className="mr-2 inline-grid h-5 w-5 place-items-center rounded-full bg-brand-50 text-xs text-brand-700">{n}</span>{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{text}</p>
      </div>
      <div>{children}</div>
    </div>
  );
}

export default function PatientForm() {
  const { id } = useParams();
  const parsedId = id ? Number(id) : null;
  const invalidId = id !== undefined && (!Number.isInteger(parsedId) || (parsedId ?? 0) <= 0);
  const editId = invalidId ? null : parsedId;
  const navigate = useNavigate();
  const toast = useToast();
  const gen = useGenerate();

  const existing = useAsync(() => (editId ? api.getPatient(editId) : Promise.resolve(null)), [editId]);
  const [form, setForm] = useState<PatientPayload>(EMPTY);
  const [errors, setErrors] = useState<FormErrors>({});
  const [banner, setBanner] = useState<{ message: string; existingId?: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Patient | null>(null); // add-mode result

  useEffect(() => {
    const p = existing.data;
    if (p) setForm({ full_name: p.full_name, date_of_birth: isoToDobInput(p.date_of_birth), email: p.email, glucose: String(p.glucose), haemoglobin: String(p.haemoglobin), cholesterol: String(p.cholesterol) });
  }, [existing.data]);

  const set = (k: keyof PatientPayload) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
    setBanner(null);
  };

  async function submit(withAi: boolean, e?: FormEvent) {
    e?.preventDefault();
    setBanner(null);
    const found = validateForm(form);
    if (Object.keys(found).length) {
      setErrors(found);
      toast("error", `Please fix ${Object.keys(found).length} highlighted ${Object.keys(found).length === 1 ? "field" : "fields"}.`);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (editId) {
        const updated = await api.updatePatient(editId, form);
        toast("success", `${updated.full_name} was updated.`);
        if (updated.remarks_cleared) toast("info", "Blood values or date of birth changed, so the previous AI remarks were cleared.");
        if (withAi) await gen.run(updated.id);
        navigate(`/patients/${updated.id}`);
      } else {
        const created = await api.createPatient(form);
        toast("success", `${created.full_name} was saved.`);
        setSaved(created);
        if (withAi) { const analysed = await gen.run(created.id); if (analysed) setSaved(analysed); }
      }
    } catch (err) {
      if (!(err instanceof ApiError)) { toast("error", "Unexpected error."); }
      else if (err.status === 422) {
        const map: FormErrors = {};
        err.fieldErrors.forEach((fe) => (map[fe.field as keyof PatientPayload] = fe.message));
        setErrors(map);
        toast("error", "The server rejected some fields. Nothing was saved.");
      } else if (err.status === 409) { setBanner({ message: err.message, existingId: err.existingPatientId }); toast("error", "Duplicate record — nothing was saved."); }
      else { setBanner({ message: err.message }); toast("error", err.message); }
    } finally { setBusy(false); }
  }

  function reset() { setForm(EMPTY); setErrors({}); setBanner(null); setSaved(null); gen.clearError(); }

  const title = editId ? "Edit patient" : "Add patient";
  if (invalidId) return <ErrorState message="Invalid patient record ID." />;
  if (editId && existing.error) return <ErrorState message={existing.error} onRetry={existing.reload} />;
  if (editId && existing.loading && !existing.data) return <><PageHeading title={title} /><Skeleton className="h-96 w-full" /></>;

  const locked = !!saved;
  const dis = busy || locked;
  const panelPatient = saved ?? (editId ? existing.data : null);

  return (
    <>
      <div className="mb-3"><Crumbs items={[{ label: "Patients", to: "/patients" }, ...(editId ? [{ label: existing.data?.full_name ?? "", to: `/patients/${editId}` }] : []), { label: editId ? "Edit" : "Add patient" }]} /></div>
      <PageHeading title={title} description={editId ? "Update the stored details. Changing blood values or date of birth clears the previous AI remarks." : "Enter the patient details. The record is validated before it is saved."}
        actions={editId ? <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-warn-bg px-3 text-xs font-semibold text-warn-fg"><Icon name="pencil" className="h-3.5 w-3.5" />Editing record #{editId}</span> : undefined} />

      {saved && (
        <div className="anim-pop mb-5 flex flex-col gap-3 rounded-xl border border-[#bfe3d1] bg-ok-bg p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm font-semibold text-ok-fg"><Icon name="checkCircle" className="h-5 w-5" />{saved.full_name} was saved as record #{saved.id}.</p>
          <div className="flex gap-2"><Button variant="secondary" onClick={reset} icon="plus">Add another</Button><LinkButton to={`/patients/${saved.id}`} variant="secondary" icon="eye">View record</LinkButton></div>
        </div>
      )}
      {banner && (
        <div className="mb-5"><Notice tone="error">
          <p className="font-semibold">{banner.message}</p>
          {banner.existingId && <p className="mt-1">Duplicates are never saved twice. <Link to={`/patients/${banner.existingId}`} className="font-semibold underline">Open the existing record</Link>.</p>}
        </Notice></div>
      )}

      <form onSubmit={(e) => submit(true, e)} noValidate>
        <Card>
          <fieldset disabled={dis} className="contents">
            <Section n={1} title="Personal information" text="Name, date of birth and contact email.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" required className="sm:col-span-2" value={form.full_name} onChange={set("full_name")} error={errors.full_name} placeholder="e.g. Amelia Hart" autoComplete="off" />
                <Field label="Date of birth" required value={form.date_of_birth} onChange={set("date_of_birth")} error={errors.date_of_birth} placeholder="dd.mm.yyyy" hint="dd.mm.yyyy or dd/mm/yyyy" inputMode="numeric" autoComplete="off" />
                <Field label="Email address" required type="email" value={form.email} onChange={set("email")} error={errors.email} placeholder="name@example.com" autoComplete="off" />
              </div>
            </Section>
            <Section n={2} title="Blood test information" text="Enter the numbers as reported. Units are not recorded, and values outside typical ranges are accepted.">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Glucose" required inputMode="decimal" value={form.glucose} onChange={set("glucose")} error={errors.glucose} placeholder="e.g. 95" />
                <Field label="Haemoglobin" required inputMode="decimal" value={form.haemoglobin} onChange={set("haemoglobin")} error={errors.haemoglobin} placeholder="e.g. 14.2" />
                <Field label="Cholesterol" required inputMode="decimal" value={form.cholesterol} onChange={set("cholesterol")} error={errors.cholesterol} placeholder="e.g. 180" />
              </div>
            </Section>
          </fieldset>

          <Section n={3} title="AI remarks" text="Informational observations from an external AI service. Not a diagnosis.">
            {panelPatient ? (
              <div className="overflow-hidden rounded-lg border border-line">
                <AnalysisPanel patient={panelPatient} generating={gen.generating} error={gen.error}
                  onGenerate={() => gen.run(panelPatient.id).then((u) => { if (!u) return; if (saved) setSaved(u); else existing.reload(); })} />
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-line bg-canvas/60 p-4 text-sm text-ink-2">
                <p className="flex items-center gap-2 font-semibold text-ink"><Icon name="sparkles" className="text-brand-600" />Generated after the record is saved</p>
                <p className="mt-1 text-ink-3">The AI service receives only the age and the three blood-test numbers, and only once the data passes validation. If the AI service is unavailable the patient is still saved and you can retry later.</p>
              </div>
            )}
          </Section>
        </Card>

        {!saved && (
          <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-col-reverse gap-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
            <LinkButton to={editId ? `/patients/${editId}` : "/patients"} variant="ghost">Cancel</LinkButton>
            <Button type="button" variant="secondary" disabled={busy} loading={busy && !gen.generating} onClick={() => submit(false)}>{editId ? "Save changes" : "Save patient"}</Button>
            <Button type="submit" icon="sparkles" loading={busy} disabled={busy}>{gen.generating ? "Analysing…" : editId ? "Save & regenerate analysis" : "Save & generate AI analysis"}</Button>
          </div>
        )}
      </form>
    </>
  );
}

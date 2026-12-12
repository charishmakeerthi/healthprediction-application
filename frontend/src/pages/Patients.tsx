import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Patient, StatusFilter } from "../api/types";
import { formatDob, num } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { Button, IconButton, LinkButton } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Icon } from "../components/ui/Icon";
import { Avatar, Card, EmptyState, ErrorState, PageHeading, Skeleton, StatusBadge } from "../components/ui/primitives";
import { useToast } from "../components/ui/Toast";

const PAGE_SIZE = 8;
const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "", label: "All statuses" }, { value: "attention", label: "Needs attention" }, { value: "normal", label: "Normal-looking" },
  { value: "inconclusive", label: "Inconclusive" }, { value: "unanalysed", label: "Not analysed" },
];

function Remarks({ p }: { p: Patient }) {
  if (!p.analysis) return <StatusBadge status={null} />;
  return (
    <div className="max-w-[260px]">
      <StatusBadge status={p.risk_status} />
      <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-ink-3" title={p.remarks ?? undefined}>{p.analysis.summary}</p>
    </div>
  );
}

export default function Patients() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const q = params.get("q") ?? "";
  const status = (params.get("status") ?? "") as StatusFilter;
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const [search, setSearch] = useState(q);
  const [target, setTarget] = useState<Patient | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => setSearch(q), [q]);
  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => update({ q: search.trim(), page: "" }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const { data, error, loading, reload } = useAsync(() => api.listPatients({ q, status, page, page_size: PAGE_SIZE }), [q, status, page]);
  const filtered = !!(q || status);

  async function confirmDelete() {
    if (!target) return;
    setDeleting(true);
    try {
      await api.deletePatient(target.id);
      toast("success", `${target.full_name} was deleted.`);
      setTarget(null);
      if (data && data.items.length === 1 && page > 1) update({ page: String(page - 1) }); else reload();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Delete failed.");
    } finally { setDeleting(false); }
  }

  const rows = data?.items ?? [];
  return (
    <>
      <PageHeading title="Patients" description={data ? `${data.total} ${data.total === 1 ? "record" : "records"}${filtered ? " match your filters" : " in total"}` : "Manage patient records and blood-test values."}
        actions={
          <div className="flex items-center gap-2">
            {data && data.total > 0 && (
              <a href={api.exportCsvUrl({ q, status })} download="careledger-patients.csv"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-canvas">
                <Icon name="download" />Export CSV
              </a>
            )}
            <LinkButton to="/patients/new" icon="plus">Add patient</LinkButton>
          </div>
        } />

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-sm">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email or remarks" aria-label="Search patients"
              className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm placeholder:text-ink-3/70 hover:border-brand-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
          </div>
          <select value={status} onChange={(e) => update({ status: e.target.value, page: "" })} aria-label="Filter by AI status"
            className="h-10 rounded-lg border border-line bg-white px-3 text-sm hover:border-brand-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
            {FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          {filtered && <button onClick={() => { setSearch(""); setParams({}, { replace: true }); }} className="text-sm font-semibold text-brand-700 hover:underline">Clear filters</button>}
        </div>

        {error ? <div className="p-5"><ErrorState message={error} onRetry={reload} /></div> : loading && !data ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : rows.length === 0 ? (
          filtered
            ? <EmptyState icon="search" title="No matching patients" text="Try a different search term or clear the filters." />
            : <EmptyState icon="users" title="No patient records yet" text="Add a patient to store their details and generate an informational AI analysis." action={<LinkButton to="/patients/new" icon="plus">Add patient</LinkButton>} />
        ) : (
          <>
            {/* Desktop table */}
            <div className={`hidden overflow-x-auto md:block ${loading ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[960px] text-sm">
                <thead><tr className="border-b border-line bg-canvas/60 text-left text-xs font-semibold text-ink-3">
                  <th className="px-5 py-3">Patient name</th><th className="px-3 py-3">Date of birth</th><th className="px-3 py-3">Email</th>
                  <th className="px-3 py-3 text-right">Glucose</th><th className="px-3 py-3 text-right">Haemoglobin</th><th className="px-3 py-3 text-right">Cholesterol</th>
                  <th className="px-5 py-3">AI remarks</th><th className="px-3 py-3 text-right">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((p) => (
                    <tr key={p.id} className="align-middle transition-colors hover:bg-canvas/70">
                      <td className="px-5 py-3.5"><Link to={`/patients/${p.id}`} className="flex items-center gap-3 whitespace-nowrap font-semibold hover:text-brand-700"><Avatar name={p.full_name} />{p.full_name}</Link></td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-ink-2">{formatDob(p.date_of_birth)}</td>
                      <td className="px-3 py-3.5 text-ink-2"><span className="block max-w-[190px] truncate" title={p.email}>{p.email}</span></td>
                      <td className="px-3 py-3.5 text-right tabular-nums">{num(p.glucose)}</td>
                      <td className="px-3 py-3.5 text-right tabular-nums">{num(p.haemoglobin)}</td>
                      <td className="px-3 py-3.5 text-right tabular-nums">{num(p.cholesterol)}</td>
                      <td className="px-5 py-3"><Remarks p={p} /></td>
                      <td className="px-3 py-2.5"><div className="flex justify-end">
                        <IconButton label={`View ${p.full_name}`} icon="eye" onClick={() => navigate(`/patients/${p.id}`)} />
                        <IconButton label={`Edit ${p.full_name}`} icon="pencil" onClick={() => navigate(`/patients/${p.id}/edit`)} />
                        <IconButton label={`Delete ${p.full_name}`} icon="trash" tone="danger" onClick={() => setTarget(p)} />
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-line md:hidden">
              {rows.map((p) => (
                <li key={p.id} className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={p.full_name} />
                    <div className="min-w-0 flex-1">
                      <Link to={`/patients/${p.id}`} className="font-semibold">{p.full_name}</Link>
                      <p className="truncate text-[13px] text-ink-3">{p.email}</p>
                      <p className="text-[13px] text-ink-3">Born {formatDob(p.date_of_birth)}</p>
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 rounded-lg bg-canvas p-3 text-center text-xs">
                    {[["Glucose", p.glucose], ["Haemoglobin", p.haemoglobin], ["Cholesterol", p.cholesterol]].map(([l, v]) => (
                      <div key={l as string}><dt className="text-ink-3">{l}</dt><dd className="mt-0.5 text-sm font-semibold tabular-nums">{num(v as number)}</dd></div>
                    ))}
                  </dl>
                  <Remarks p={p} />
                  <div className="flex gap-2">
                    <LinkButton to={`/patients/${p.id}`} variant="secondary" icon="eye" className="flex-1">View</LinkButton>
                    <LinkButton to={`/patients/${p.id}/edit`} variant="secondary" icon="pencil" className="flex-1">Edit</LinkButton>
                    <Button variant="secondary" icon="trash" onClick={() => setTarget(p)} aria-label={`Delete ${p.full_name}`} className="text-danger" />
                  </div>
                </li>
              ))}
            </ul>

            {data && data.pages > 1 && (
              <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-ink-2">
                <span>Page {data.page} of {data.pages}</span>
                <div className="flex gap-2">
                  <Button variant="secondary" icon="chevronLeft" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</Button>
                  <Button variant="secondary" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) })}>Next<Icon name="chevronRight" /></Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <ConfirmDialog open={!!target} title="Delete patient record?" confirmLabel="Confirm delete" busy={deleting} onConfirm={confirmDelete} onCancel={() => setTarget(null)}>
        You are about to permanently delete <strong className="text-ink">{target?.full_name}</strong> ({target?.email}), including any saved AI remarks. This cannot be undone.
      </ConfirmDialog>
    </>
  );
}

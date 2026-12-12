import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { ActivityItem, Patient } from "../api/types";
import { formatDob, num, timeAgo } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { LinkButton } from "../components/ui/Button";
import { Icon, type IconName } from "../components/ui/Icon";
import { Avatar, Card, CardHeader, EmptyState, ErrorState, PageHeading, Skeleton, StatusBadge, STATUS_META } from "../components/ui/primitives";

function StatCard({ title, value, note, icon }: { title: string; value: number; note: string; icon: IconName }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink-2">{title}</p>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon name={icon} className="h-[18px] w-[18px]" /></span>
      </div>
      <p className="mt-3 text-[32px] font-bold leading-none tracking-tight">{value}</p>
      <p className="mt-2 text-[13px] text-ink-3">{note}</p>
    </Card>
  );
}

const ACTIVITY: Record<ActivityItem["type"], { icon: IconName; text: string }> = {
  created: { icon: "plus", text: "was added" },
  analysed: { icon: "sparkles", text: "received an AI analysis" },
  updated: { icon: "pencil", text: "was updated" },
};

function RecentTable({ rows }: { rows: Patient[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead><tr className="border-b border-line text-left text-xs font-semibold text-ink-3">
          <th className="px-5 py-2.5">Patient</th><th className="px-3 py-2.5">Date of birth</th><th className="px-3 py-2.5">Added</th><th className="px-5 py-2.5">AI status</th>
        </tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((p) => (
            <tr key={p.id} className="transition-colors hover:bg-canvas/70">
              <td className="px-5 py-3"><Link to={`/patients/${p.id}`} className="flex items-center gap-3 whitespace-nowrap font-semibold hover:text-brand-700"><Avatar name={p.full_name} />{p.full_name}</Link></td>
              <td className="px-3 py-3 text-ink-2">{formatDob(p.date_of_birth)}</td>
              <td className="px-3 py-3 text-ink-3">{timeAgo(p.created_at)}</td>
              <td className="px-5 py-3"><StatusBadge status={p.risk_status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Dashboard() {
  const { data: s, error, loading, reload } = useAsync(api.stats, []);

  const actions = <LinkButton to="/patients/new" icon="plus">Add patient</LinkButton>;
  if (error) return <><PageHeading title="Dashboard" actions={actions} /><ErrorState message={error} onRetry={reload} /></>;
  if (loading || !s) {
    return (
      <>
        <PageHeading title="Dashboard" actions={actions} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[136px]" />)}</div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      </>
    );
  }

  const b = s.status_breakdown;
  const order = ["normal", "attention", "inconclusive"] as const;
  return (
    <>
      <PageHeading title="Dashboard" description="Overview of patient records and AI-generated informational remarks." actions={actions} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total patients" value={s.total_patients} icon="users" note={`${s.total_patients === 1 ? "record" : "records"} stored in the database`} />
        <StatCard title="Patients added" value={s.added_last_7_days} icon="plus" note="in the last 7 days" />
        <StatCard title="AI analyses generated" value={s.analyses_generated} icon="sparkles" note={`${s.pending_analysis} awaiting analysis`} />
        <StatCard title="Requiring attention" value={s.requiring_attention} icon="alert" note={`${b.inconclusive} more inconclusive`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Recent patients" subtitle="Most recently added records" action={<Link to="/patients" className="text-sm font-semibold text-brand-700 hover:underline">View all</Link>} />
            {s.recent_patients.length === 0
              ? <EmptyState icon="users" title="No patients yet" text="Add the first patient record to start tracking blood-test values." action={<LinkButton to="/patients/new" icon="plus">Add patient</LinkButton>} />
              : <RecentTable rows={s.recent_patients} />}
          </Card>

          <Card>
            <CardHeader title="Records requiring attention" subtitle="AI observations flagged for follow-up — not diagnoses" />
            {s.attention_patients.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-3">No records are currently flagged.</p>
            ) : (
              <ul className="divide-y divide-line">
                {s.attention_patients.map((p) => (
                  <li key={p.id}>
                    <Link to={`/patients/${p.id}`} className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-canvas/70">
                      <Avatar name={p.full_name} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{p.full_name}</p>
                        <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-3">{p.analysis?.summary}</p>
                      </div>
                      <span className="hidden text-xs text-ink-3 sm:block">G {num(p.glucose)} · Hb {num(p.haemoglobin)} · C {num(p.cholesterol)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="AI status breakdown" subtitle="Share of records by latest analysis" />
            <div className="p-5">
              {s.total_patients === 0 ? <p className="text-sm text-ink-3">No data yet.</p> : (
                <>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-mute-bg" role="img" aria-label="Status distribution">
                    {order.map((k) => b[k] > 0 && <div key={k} className={STATUS_META[k].dot} style={{ width: `${(b[k] / s.total_patients) * 100}%` }} />)}
                  </div>
                  <ul className="mt-4 space-y-2.5 text-sm">
                    {[...order, "unanalysed" as const].map((k) => (
                      <li key={k} className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-ink-2"><span className={`h-2 w-2 rounded-full ${k === "unanalysed" ? "border border-ink-3" : STATUS_META[k].dot}`} />{k === "unanalysed" ? "Not analysed" : STATUS_META[k].label}</span>
                        <span className="font-semibold">{b[k]}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Recent activity" />
            {s.recent_activity.length === 0 ? <p className="px-5 py-8 text-center text-sm text-ink-3">Activity will appear here.</p> : (
              <ul className="divide-y divide-line">
                {s.recent_activity.map((a, i) => (
                  <li key={i} className="flex items-start gap-3 px-5 py-3">
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon name={ACTIVITY[a.type].icon} className="h-3.5 w-3.5" /></span>
                    <p className="min-w-0 flex-1 text-[13px] text-ink-2"><Link to={`/patients/${a.patient_id}`} className="font-semibold text-ink hover:text-brand-700">{a.patient_name}</Link> {ACTIVITY[a.type].text}</p>
                    <time className="shrink-0 text-xs text-ink-3">{timeAgo(a.timestamp)}</time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

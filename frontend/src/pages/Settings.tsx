import { api, API_URL } from "../api/client";
import { useAsync } from "../lib/useAsync";
import { Card, CardHeader, ErrorState, PageHeading, Skeleton } from "../components/ui/primitives";

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
      <span className="text-ink-2">{label}</span>
      <span className={`flex items-center gap-2 text-right font-semibold ${ok === false ? "text-warn-fg" : ""}`}>
        {ok !== undefined && <span className={`h-2 w-2 rounded-full ${ok ? "bg-ok-fg" : "bg-warn-fg"}`} />}{value}
      </span>
    </div>
  );
}

export default function Settings() {
  const { data, error, loading, reload } = useAsync(api.health, []);
  return (
    <>
      <PageHeading title="Settings" description="System status and configuration details for this installation." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="System status" subtitle="Live data from the backend /health endpoint" />
          {error ? <div className="p-5"><ErrorState message={error} onRetry={reload} /></div> : loading || !data ? <div className="space-y-3 p-5"><Skeleton className="h-6" /><Skeleton className="h-6" /><Skeleton className="h-6" /></div> : (
            <div className="divide-y divide-line">
              <Row label="API server" value={API_URL} ok />
              <Row label="Database (SQLite)" value={data.database} ok={data.database === "connected"} />
              <Row label="AI provider" value={`${data.ai_provider} · ${data.ai_model}`} />
              <Row label="AI API key" value={data.ai_configured ? "Configured" : "Not configured"} ok={data.ai_configured} />
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Configuring the AI service" />
          <div className="space-y-3 p-5 text-sm leading-relaxed text-ink-2">
            <p>The API key is read from the <code className="rounded bg-mute-bg px-1.5 py-0.5 text-[13px]">GEMINI_API_KEY</code> environment variable in <code className="rounded bg-mute-bg px-1.5 py-0.5 text-[13px]">backend/.env</code>. It is never stored in the browser or the database.</p>
            <p>Create a free key at <a className="font-semibold text-brand-700 hover:underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>, add it to <code className="rounded bg-mute-bg px-1.5 py-0.5 text-[13px]">.env</code> and restart the backend.</p>
            <p>Interactive API documentation: <a className="font-semibold text-brand-700 hover:underline" href={`${API_URL}/docs`} target="_blank" rel="noreferrer">{API_URL}/docs</a></p>
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Data conventions" />
          <ul className="space-y-2 p-5 text-sm text-ink-2">
            <li>Dates of birth are entered as <strong>dd.mm.yyyy</strong> (dd/mm/yyyy is also accepted) and stored as ISO dates.</li>
            <li>Blood-test values are stored exactly as entered. Units are not recorded and no reference ranges are enforced.</li>
            <li>AI remarks are informational observations, never confirmed diagnoses.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}

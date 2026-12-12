import type { InputHTMLAttributes, ReactNode } from "react";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  label: string; error?: string | null; hint?: string; suffix?: string; onChange: (v: string) => void;
}

export function Field({ label, error, hint, suffix, onChange, id, required, className = "", ...rest }: Props) {
  const fid = id ?? `f-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className={className}>
      <label htmlFor={fid} className="mb-1.5 block text-[13px] font-semibold text-ink">
        {label}{required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
      </label>
      <div className="relative">
        <input
          id={fid} required={required} aria-invalid={!!error} aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className={`h-10 w-full rounded-lg border bg-white px-3 text-sm text-ink placeholder:text-ink-3/70 transition-colors disabled:bg-canvas disabled:text-ink-3 focus:outline-none focus:ring-2 ${suffix ? "pr-14" : ""} ${error ? "border-danger focus:ring-danger/25" : "border-line hover:border-brand-200 focus:border-brand-500 focus:ring-brand-500/20"}`}
          {...rest}
        />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-ink-3">{suffix}</span>}
      </div>
      {error ? <p id={`${fid}-err`} className="mt-1.5 text-[13px] text-danger">{error}</p>
        : hint ? <p id={`${fid}-hint`} className="mt-1.5 text-[13px] text-ink-3">{hint}</p> : null}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "warn"; children: ReactNode }) {
  const cls = { info: "bg-brand-50 text-brand-800 border-brand-100", error: "bg-danger-bg text-danger border-[#f0c9ce]", warn: "bg-warn-bg text-warn-fg border-[#f3dcb4]" }[tone];
  return <div role={tone === "error" ? "alert" : undefined} className={`rounded-lg border px-3.5 py-2.5 text-sm ${cls}`}>{children}</div>;
}

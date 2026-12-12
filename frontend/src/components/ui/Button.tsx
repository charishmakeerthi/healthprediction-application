import { Link } from "react-router-dom";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 shadow-card",
  secondary: "bg-white text-ink border border-line hover:bg-canvas hover:border-brand-200",
  ghost: "text-ink-2 hover:bg-mute-bg",
  danger: "bg-danger text-white hover:bg-[#962432] shadow-card",
};
const base =
  "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 h-9 text-sm font-semibold transition-colors disabled:opacity-55 disabled:cursor-not-allowed select-none whitespace-nowrap";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; icon?: IconName; loading?: boolean; children?: ReactNode }

export function Button({ variant = "primary", icon, loading, children, className = "", disabled, ...rest }: Props) {
  return (
    <button className={`${base} ${VARIANTS[variant]} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <Spinner /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function LinkButton({ to, variant = "primary", icon, children, className = "" }: { to: string; variant?: Variant; icon?: IconName; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={`${base} ${VARIANTS[variant]} ${className}`}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  );
}

export function IconButton({ label, icon, onClick, tone = "default" }: { label: string; icon: IconName; onClick?: () => void; tone?: "default" | "danger" }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={`grid h-8 w-8 place-items-center rounded-lg text-ink-3 transition-colors ${tone === "danger" ? "hover:bg-danger-bg hover:text-danger" : "hover:bg-brand-50 hover:text-brand-700"}`}>
      <Icon name={icon} />
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`${className} animate-spin`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

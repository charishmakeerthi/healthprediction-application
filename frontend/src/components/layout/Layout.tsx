import { useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { Icon, type IconName } from "../ui/Icon";

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: "/", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/patients", label: "Patients", icon: "users", end: true },
  { to: "/patients/new", label: "Add Patient", icon: "plus" },
  { to: "/analysis", label: "AI Health Analysis", icon: "sparkles" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white"><Icon name="activity" className="h-[18px] w-[18px]" /></span>
      <span className="text-[17px] font-bold tracking-tight">CareLedger</span>
    </Link>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 px-3 py-4" aria-label="Main">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate}
          className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? "bg-brand-50 text-brand-700" : "text-ink-2 hover:bg-mute-bg hover:text-ink"}`}>
          <Icon name={n.icon} className="h-[18px] w-[18px]" />{n.label}
        </NavLink>
      ))}
    </nav>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const [attention, setAttention] = useState(0);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => { api.stats().then((s) => setAttention(s.requiring_attention)).catch(() => setAttention(0)); }, [pathname]);

  const submit = (e: FormEvent) => { e.preventDefault(); navigate(`/patients?q=${encodeURIComponent(q.trim())}`); };

  return (
    <div className="min-h-full lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-white lg:flex">
        <div className="flex h-16 items-center px-6"><Logo /></div>
        <SidebarNav />
        <p className="border-t border-line px-6 py-4 text-xs leading-relaxed text-ink-3">AI remarks are informational only and are not a medical diagnosis.</p>
      </aside>

      {open && (
        <div className="anim-fade fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="anim-slide flex h-full w-72 max-w-[85%] flex-col bg-white shadow-pop" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-16 items-center justify-between px-5"><Logo />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-lg text-ink-2 hover:bg-mute-bg"><Icon name="x" /></button>
            </div>
            <SidebarNav onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="grid h-9 w-9 place-items-center rounded-lg text-ink-2 hover:bg-mute-bg lg:hidden"><Icon name="menu" className="h-5 w-5" /></button>
          <form onSubmit={submit} className="relative max-w-md flex-1" role="search">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patients by name, email or remarks" aria-label="Search patients"
              className="h-10 w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-sm placeholder:text-ink-3 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
          </form>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link to="/patients?status=attention" aria-label={`${attention} records requiring attention`} title={`${attention} record(s) requiring attention`}
              className="relative grid h-9 w-9 place-items-center rounded-lg text-ink-2 hover:bg-mute-bg">
              <Icon name="bell" className="h-[18px] w-[18px]" />
              {attention > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-warn-fg px-1 text-[10px] font-bold text-white">{attention}</span>}
            </Link>
            <div className="flex items-center gap-2.5 border-l border-line pl-3 sm:pl-4">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white">CT</span>
              <div className="hidden leading-tight sm:block"><p className="text-sm font-semibold">Care Team</p><p className="text-xs text-ink-3">Records desk</p></div>
            </div>
          </div>
        </header>
        <main className="page-enter mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><Outlet /></main>
      </div>
    </div>
  );
}

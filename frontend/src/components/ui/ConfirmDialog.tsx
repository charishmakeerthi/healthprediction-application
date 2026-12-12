import { useEffect, useRef } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";

interface Props { open: boolean; title: string; children: React.ReactNode; confirmLabel: string; busy?: boolean; onConfirm: () => void; onCancel: () => void }

export function ConfirmDialog({ open, title, children, confirmLabel, busy, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);
  if (!open) return null;
  return (
    <div className="anim-fade fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" className="anim-pop w-full max-w-md rounded-2xl bg-white p-6 shadow-pop">
        <div className="flex gap-4">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-danger-bg text-danger"><Icon name="trash" className="h-5 w-5" /></div>
          <div>
            <h2 id="dlg-title" className="text-base font-semibold">{title}</h2>
            <div className="mt-1.5 text-sm text-ink-2">{children}</div>
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button ref={cancelRef} onClick={onCancel} disabled={busy} className="inline-flex h-9 items-center justify-center rounded-lg border border-line px-4 text-sm font-semibold hover:bg-canvas disabled:opacity-50">Cancel</button>
          <Button variant="danger" onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

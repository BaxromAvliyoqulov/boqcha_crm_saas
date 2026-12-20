"use client";

import { createContext, useCallback, useEffect, useState } from "react";

export const ModalCloseContext = createContext<(() => void) | null>(null);

export function CreateModal({
  triggerLabel,
  title,
  subtitle,
  children,
  buttonClass = "btn",
}: {
  triggerLabel: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  buttonClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)}>
        {triggerLabel}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="grid max-h-[90vh] w-full max-w-md animate-[pop-in_0.18s_ease-out] gap-4 overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">{title}</h2>
                {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
              </div>
              <button
                type="button"
                aria-label="Yopish"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                ✕
              </button>
            </div>
            <ModalCloseContext.Provider value={close}>{children}</ModalCloseContext.Provider>
          </div>
        </div>
      )}
    </>
  );
}


"use client";

import { createContext, useCallback, useContext, useState } from "react";

type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; message: string; kind: ToastKind };

const ToastContext = createContext<{ toast: (message: string, kind?: ToastKind) => void }>({
  toast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

const STYLE: Record<ToastKind, string> = {
  success: "border-emerald-200 bg-white/95 text-emerald-800 shadow-emerald-900/5",
  error: "border-red-200 bg-white/95 text-red-700 shadow-red-900/5",
  info: "border-indigo-200 bg-white/95 text-indigo-800 shadow-indigo-900/5",
};

const DOT: Record<ToastKind, string> = {
  success: "bg-emerald-500",
  error: "bg-red-500",
  info: "bg-indigo-500",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, kind: ToastKind = "info") => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev.slice(-3), { id, message, kind }]);
      window.setTimeout(() => dismiss(id), 3400);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 top-3 z-[60] grid justify-items-center gap-2 md:inset-x-auto md:top-5 md:right-5 md:justify-items-end print:hidden"
      >
        {items.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => dismiss(t.id)}
            className={`pointer-events-auto flex max-w-sm animate-[pop-in_0.22s_ease-out] items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-left text-sm font-medium shadow-lg backdrop-blur-xl transition hover:opacity-90 ${STYLE[t.kind]}`}
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[t.kind]}`} />
            <span>{t.message}</span>
          </button>
        ))}
      </div>
    </ToastContext.Provider>
  );
}


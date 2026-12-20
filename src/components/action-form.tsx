"use client";

import { startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import type { ActionState } from "@/lib/action";
import { useToast } from "./toast";
import { ModalCloseContext } from "./create-modal";

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4Z" />
    </svg>
  );
}

export function ActionForm({
  action,
  submit,
  children,
  className = "card grid gap-3",
  confirm,
  buttonClass = "btn",
  reset,
  closeOnSuccess,
}: {
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  confirm?: string;
  buttonClass?: string;
  /** Muvaffaqiyatdan keyin formani tozalash. */
  reset?: boolean;
  closeOnSuccess?: boolean;
}) {
  const [state, run, pending] = useActionState(action, null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const pendingData = useRef<FormData | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const { toast } = useToast();
  const closeModal = useContext(ModalCloseContext);

  useEffect(() => {
    if (reset && state?.ok) ref.current?.reset();
    if (state?.ok) {
      toast(state.ok, "success");
      if (closeOnSuccess) closeModal?.();
    }
    if (state?.error) toast(state.error, "error");
  }, [state, reset, toast, closeOnSuccess, closeModal]);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen]);

  const execute = (data: FormData) => {
    startTransition(() => run(data));
  };

  return (
    <>
      <form
        ref={ref}
        method="post"
        className={className}
        // action={run} ishlatilmaydi: React 19 xatoda ham formani tozalab yuboradi.
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (confirm) {
            pendingData.current = data;
            setConfirmOpen(true);
            return;
          }
          execute(data);
        }}
      >
        {children}
        <button className={buttonClass} disabled={pending}>
          {pending && <Spinner />}
          <span>{pending ? "Kuting..." : submit}</span>
        </button>
      </form>

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="grid w-full max-w-xs animate-[pop-in_0.18s_ease-out] gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid gap-1">
              <h2 className="text-base font-bold text-slate-900">Tasdiqlang</h2>
              <p className="text-sm text-slate-600">{confirm}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-light" onClick={() => setConfirmOpen(false)}>
                Bekor
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  const data = pendingData.current;
                  setConfirmOpen(false);
                  if (data) execute(data);
                }}
              >
                Tasdiqlash
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

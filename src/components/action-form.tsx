"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/lib/action";

export function ActionForm({
  action,
  submit,
  children,
  className = "card grid gap-3",
  confirm,
  buttonClass = "btn",
  reset,
}: {
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  confirm?: string;
  buttonClass?: string;
  /** Muvaffaqiyatdan keyin formani tozalash. */
  reset?: boolean;
}) {
  const [state, run, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (reset && state?.ok) ref.current?.reset();
  }, [state, reset]);
  return (
    <form
      ref={ref}
      method="post"
      className={className}
      // action={run} ishlatilmaydi: React 19 xatoda ham formani tozalab yuboradi.
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {children}
      <button className={buttonClass} disabled={pending}>
        {pending ? "Kuting..." : submit}
      </button>
      {state?.error && <p className="error">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
    </form>
  );
}

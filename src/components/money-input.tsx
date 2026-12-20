"use client";

import { useState, type InputHTMLAttributes } from "react";
import { formatAmount } from "@/lib/format";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange"> & {
  defaultValue?: string | number;
  suffix?: string;
};

export function MoneyInput({ defaultValue = "", suffix = "so'm", className = "", ...props }: Props) {
  const [value, setValue] = useState(() => (defaultValue === "" || defaultValue === 0 ? "" : formatAmount(defaultValue)));

  return (
    <div className="relative">
      <input
        {...props}
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(formatAmount(e.target.value))}
        placeholder={props.placeholder ?? "0"}
        className={`input tabular-nums ${suffix ? "pr-14" : ""} ${className}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-medium text-slate-400">
          {suffix}
        </span>
      )}
    </div>
  );
}


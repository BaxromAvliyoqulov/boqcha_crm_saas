"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange"> & {
  defaultValue?: string;
};

function sanitize(raw: string): string {
  const cleaned = raw.replace(/[^\p{L}'’`ʻ\- ]/gu, "").replace(/\s{2,}/g, " ");
  return cleaned
    .split(" ")
    .map((w) => (w ? w[0].toLocaleUpperCase("uz-UZ") + w.slice(1) : ""))
    .join(" ");
}

export function NameInput({ defaultValue = "", className = "", ...props }: Props) {
  const [value, setValue] = useState(defaultValue);

  return (
    <input
      {...props}
      type="text"
      autoCapitalize="words"
      minLength={2}
      maxLength={50}
      value={value}
      onChange={(e) => setValue(sanitize(e.target.value))}
      onBlur={() => setValue((v) => v.trim())}
      className={`input ${className}`}
    />
  );
}


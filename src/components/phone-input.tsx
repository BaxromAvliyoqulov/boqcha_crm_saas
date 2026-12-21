"use client";

import { useState, type InputHTMLAttributes } from "react";
import { formatUzPhone, normalizeUzPhone } from "@/lib/format";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange"> & {
  defaultValue?: string;
};

export function PhoneInput({ defaultValue = "", className = "", ...props }: Props) {
  const [value, setValue] = useState(() => (defaultValue ? formatUzPhone(defaultValue) : ""));

  return (
    <input
      {...props}
      type="tel"
      inputMode="tel"
      value={value}
      onPaste={(event) => {
        const phone = normalizeUzPhone(event.clipboardData.getData("text"));
        if (phone) {
          event.preventDefault();
          setValue(phone);
        }
      }}
      onBlur={() => {
        if (value.replace(/\D/g, "") === "998") setValue("");
      }}
      onChange={(e) => setValue(formatUzPhone(e.target.value))}
      placeholder="+998 90 123 45 67"
      pattern="\+998 \d{2} \d{3} \d{2} \d{2}"
      title="O'zbekiston raqami: +998 90 123 45 67"
      maxLength={17}
      className={`input tabular-nums ${className}`}
    />
  );
}


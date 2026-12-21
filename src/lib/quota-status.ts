import type { Quota } from "./plan-quota";

export function quotaStatus({ used, limit }: Quota) {
  if (limit === null) return { full: false, warning: false, percent: 0, label: "" };
  const full = used >= limit;
  const percent = limit === 0 ? 100 : Math.floor(used * 100 / limit);
  const warning = percent >= 80;
  const label = used > limit ? "Limitdan oshgan" : full ? "Limit to'lgan" :
    (warning ? percent + "% band · " : "") + (limit - used) + " ta joy qoldi";
  return { full, warning, percent, label };
}

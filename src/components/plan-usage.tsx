import { QUOTA_LABELS, type PlanUsage } from "@/lib/plan-features";

export function PlanUsageCards({ usage }: { usage: PlanUsage }) {
  return <div className="grid gap-3 sm:grid-cols-3">{(Object.keys(QUOTA_LABELS) as (keyof typeof QUOTA_LABELS)[]).map((key) => {
    const quota = usage[key], full = quota.limit !== null && quota.used >= quota.limit;
    const pct = quota.limit === null ? 0 : quota.limit === 0 ? 100 : Math.min(100, quota.used / quota.limit * 100);
    return <div className={"rounded-xl border p-4 " + (full ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-white")} key={key}>
      <p className="text-sm font-medium text-slate-600">{QUOTA_LABELS[key]}</p>
      <p className="mt-2 text-xl font-bold">{quota.used} <span className="text-sm font-medium text-slate-500">/ {quota.limit ?? "Cheklanmagan"}</span></p>
      {quota.limit !== null && <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"><div className={"h-full rounded-full " + (full ? "bg-amber-500" : "bg-indigo-500")} style={{ width: pct + "%" }} /></div>}
      {full && <p className="mt-2 text-xs font-medium text-amber-800">{quota.used > (quota.limit ?? 0) ? "Limitdan oshgan" : "Limit to'lgan"}</p>}
    </div>;
  })}</div>;
}

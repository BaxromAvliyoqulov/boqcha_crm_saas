import { getSession } from "@/lib/auth";
import type { Quota } from "@/lib/plan-quota";
import { quotaStatus } from "@/lib/quota-status";
import { QUOTA_LABELS, type PlanUsage } from "@/lib/plan-features";
import { Upgrade } from "./upgrade";

export function quotaFull(quota: Quota | null) {
  return quota != null && quotaStatus(quota).full;
}

export function QuotaNotice({ quota, owner }: { quota: Quota | null; owner: boolean }) {
  if (quota?.limit == null) return null;
  const { full, warning, label } = quotaStatus(quota);
  return <div role="status" className={"flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm " +
    (full ? "border-rose-200 bg-rose-50 text-rose-900" : warning ? "border-amber-200 bg-amber-50 text-amber-900" : "border-indigo-100 bg-indigo-50 text-indigo-800")}>
    <div><strong>Tarif limiti {quota.used} / {quota.limit}</strong> · {label}
      {full && <p className="mt-1">Yangi yozuv uchun joy bo‘shating yoki {owner ? "tarifni yangilang." : "bog‘cha egasiga murojaat qiling."}</p>}
    </div>
    {warning && owner && <Upgrade />}
  </div>;
}

export async function DashboardWarnings() {
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc("my_plan_usage");
  if (error || !data) return <p role="status">Limitlarni tekshirib bo‘lmadi.</p>;
  const usage = data as PlanUsage;
  const keys = (Object.keys(QUOTA_LABELS) as (keyof typeof QUOTA_LABELS)[]).filter(k => quotaStatus(usage[k]).warning);
  if (!keys.length) return null;
  return <aside role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 print:hidden">
    <div><strong>{usage.name} · Tarif limitlari</strong>
      {keys.map(k => <p className="mt-1" key={k}>{QUOTA_LABELS[k]} · {usage[k].used} / {usage[k].limit} · {quotaStatus(usage[k]).label}</p>)}
    </div><Upgrade />
  </aside>;
}

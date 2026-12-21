import type { Quota } from "@/lib/plan-quota";

export function quotaFull(quota: Quota | null) {
  return quota?.limit != null && quota.used >= quota.limit;
}
export function QuotaNotice({ quota }: { quota: Quota | null }) {
  if (quota?.limit == null) return null;
  const full = quotaFull(quota);
  return <div className={"flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm " + (full ? "border-amber-200 bg-amber-50 text-amber-800" : "border-indigo-100 bg-indigo-50 text-indigo-800")}>
    <span className="font-medium">Tarif limiti {quota.used} / {quota.limit}</span>
    <span>{full ? "Yangi yozuv qo'shish uchun joy bo'shating yoki tarifni yangilang." : (quota.limit - quota.used) + " ta joy mavjud"}</span>
  </div>;
}

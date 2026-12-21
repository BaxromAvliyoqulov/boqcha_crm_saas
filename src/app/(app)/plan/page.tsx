import { Upgrade } from "@/components/upgrade";
import { requireOwner } from "@/lib/auth";
import { PlanUsageCards } from "@/components/plan-usage";
import { PLAN_FEATURE_SECTIONS, type PlanUsage } from "@/lib/plan-features";
import { date } from "@/lib/format";

export default async function TenantPlanPage() {
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.rpc("my_plan_usage");
  if (error || !data) throw new Error("Tarif ma'lumotlarini yuklab bo'lmadi");
  const usage = data as PlanUsage;
  return <div className="grid gap-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Mening tarifim</h1><p className="mt-1 text-sm text-slate-500">Amaldagi obuna va foydalanish limitlari</p></div><Upgrade /></header>
    <div className="card flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="text-xs text-slate-500">Tarif</p><h2 className="text-xl">{usage.name}</h2></div><div><p className="text-xs text-slate-500">Obuna muddati</p><p className="font-semibold">{usage.ends_on ? date(usage.ends_on) : "Muddatsiz"}</p></div></div>
    <PlanUsageCards usage={usage} />
    <section className="card grid gap-4 p-5"><h2>Tarifdagi funksiyalar</h2><div className="grid gap-3 md:grid-cols-2">{PLAN_FEATURE_SECTIONS.map((section) => <div key={section.page} className="rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between gap-2"><p className="font-semibold">{section.title}</p><span className={"rounded-full px-2 py-1 text-xs font-semibold " + (usage.features.includes(section.page) ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>{usage.features.includes(section.page) ? "Mavjud" : "Yopiq"}</span></div>{section.actions.map((action) => <p className="mt-2 text-sm text-slate-600" key={action.key}>{usage.features.includes(action.key) ? "✓ " : "— "}{action.label}</p>)}</div>)}</div></section>
  </div>;
}

import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { money, today } from "@/lib/format";
import { monthReport } from "@/lib/report";

export default async function Dashboard() {
  const { supabase } = await requireOwner();
  const [report, present] = await Promise.all([
    monthReport(supabase),
    supabase.from("attendance").select("child_id", { count: "exact", head: true }).eq("date", today()),
  ]);
  const active = report.rows.filter((r) => r.active).length;
  const debtors = report.rows.filter((r) => r.debt > 0).sort((a, b) => b.debt - a.debt);
  const debt = debtors.reduce((s, r) => s + r.debt, 0);
  const stats = [
    { name: "Bugun keldi", value: `${present.count ?? 0} / ${active}`, tone: "border-indigo-100 bg-indigo-50/50 text-indigo-700" },
    { name: "Jami qarz", value: money(debt), tone: debt > 0 ? "border-red-100 bg-red-50/50 text-red-700" : "border-slate-200/80 bg-white text-slate-900" },
    { name: "Shu oy tushum", value: money(report.income), tone: "border-emerald-100 bg-emerald-50/50 text-emerald-700" },
    { name: "Shu oy xarajat", value: money(report.expense), tone: "border-amber-100 bg-amber-50/50 text-amber-700" },
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1>Bosh sahifa</h1>
        <Link href="/attendance" className="btn px-3.5 py-2 text-xs md:text-sm">Davomat olish</Link>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <div key={s.name} className={`rounded-2xl border p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${s.tone}`}>
            <p className="text-xs font-medium text-slate-500">{s.name}</p>
            <p className="mt-1 text-lg font-bold tracking-tight sm:text-xl">{s.value}</p>
          </div>
        ))}
      </div>
      <section className="card">
        <div className="mb-2 flex items-center justify-between">
          <h2>Qarzdorlar ({debtors.length})</h2>
          <Link href="/reports" className="text-xs font-medium text-indigo-600 hover:underline">Hisobot →</Link>
        </div>
        {debtors.map((r) => (
          <div key={r.id} className="flex items-center gap-2 border-t border-slate-100 py-2.5 text-sm">
            <Link href={`/children/${r.id}`} className="min-w-0 flex-1 truncate font-medium text-slate-800 hover:text-indigo-600 hover:underline">{r.name}</Link>
            <a href={`tel:${r.phone}`} className="rounded-lg bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">{r.phone}</a>
            <b className="text-red-700 whitespace-nowrap">{money(r.debt)}</b>
          </div>
        ))}
        {!debtors.length && <p className="text-sm text-slate-500">Qarzdor yo&apos;q.</p>}
      </section>
    </>
  );
}

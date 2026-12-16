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
    ["Bugun keldi", `${present.count ?? 0} / ${active}`],
    ["Jami qarz", money(debt)],
    ["Shu oy tushum", money(report.income)],
    ["Shu oy xarajat", money(report.expense)],
  ];

  return (
    <>
      <h1>Bosh sahifa</h1>
      <div className="grid grid-cols-2 gap-3">
        {stats.map(([name, value]) => (
          <div key={name} className="card">
            <p className="text-sm text-slate-500">{name}</p>
            <p className="text-xl font-bold">{value}</p>
          </div>
        ))}
      </div>
      <section className="card">
        <h2>Qarzdorlar ({debtors.length})</h2>
        {debtors.map((r) => (
          <div key={r.id} className="flex items-center gap-2 border-t border-slate-100 py-2 text-sm">
            <Link href={`/children/${r.id}`} className="flex-1 font-medium hover:underline">{r.name}</Link>
            <a href={`tel:${r.phone}`} className="text-indigo-700">{r.phone}</a>
            <b className="text-red-700">{money(r.debt)}</b>
          </div>
        ))}
        {!debtors.length && <p className="text-sm text-slate-500">Qarzdor yo&apos;q.</p>}
      </section>
    </>
  );
}

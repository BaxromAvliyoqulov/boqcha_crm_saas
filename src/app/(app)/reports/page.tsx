import { requireOwner } from "@/lib/auth";
import { money } from "@/lib/format";
import { monthReport } from "@/lib/report";

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const { supabase } = await requireOwner();
  const r = await monthReport(supabase, (await searchParams).month as string | undefined);

  return (
    <>
      <h1>Hisobot, {r.month}</h1>
      <div className="flex flex-wrap gap-2 print:hidden">
        <form className="flex gap-2">
          <input className="input" type="month" name="month" defaultValue={r.month} aria-label="Oy" />
          <button className="btn-light">Ko&apos;rsatish</button>
        </form>
        <a className="btn" href={`/reports/export?month=${r.month}`}>Excel (CSV) yuklab olish</a>
      </div>
      <section className="card grid grid-cols-3 gap-2 text-center text-sm">
        <div>Tushum<br /><b>{money(r.income)}</b></div>
        <div>Xarajat<br /><b>{money(r.expense)}</b></div>
        <div>Farq<br /><b className={r.income < r.expense ? "text-red-700" : "text-green-700"}>{money(r.income - r.expense)}</b></div>
      </section>
      {r.byCategory.length > 0 && (
        <section className="card">
          <h2>Xarajat turlari</h2>
          <table className="table">
            <tbody>
              {r.byCategory.map(([name, sum]) => <tr key={name}><td>{name}</td><td className="text-right">{money(sum)}</td></tr>)}
            </tbody>
          </table>
        </section>
      )}
      <section className="card overflow-x-auto">
        <h2>Bolalar: davomat va qarz</h2>
        <p className="text-sm text-slate-500">O&apos;qish kunlari: {r.studyDays}. Qarz ustuni bugungi holat.</p>
        <table className="table">
          <thead><tr><th>Bola</th><th>Guruh</th><th>Keldi</th><th>Davomat</th><th>Qarz</th></tr></thead>
          <tbody>
            {r.rows.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.group}</td>
                <td>{row.days}</td>
                <td>{r.studyDays ? Math.round((row.days / r.studyDays) * 100) : 0}%</td>
                <td className={row.debt ? "text-red-700" : ""}>{money(row.debt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

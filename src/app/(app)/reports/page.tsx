import { Upgrade } from "@/components/upgrade";
import Link from "next/link";
import { CashflowDonut } from "@/components/dashboard-charts";
import { PrintButton } from "@/components/print-button";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { money } from "@/lib/format";
import { monthReport } from "@/lib/report";
import { listExpenseDues } from "@/lib/expense-management";

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const { supabase, access, profile } = await requirePermission("reports.view");
  const r = await monthReport(supabase, (await searchParams).month as string | undefined);
  const net = r.income - r.expense;
  const financialDues = await listExpenseDues(supabase, r.month);

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <h1>Hisobot</h1>
          <p className="mt-0.5 text-sm text-slate-500">{r.month} oyi · O&apos;qish kunlari: {r.studyDays}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <form className="flex items-center gap-2">
            <input className="input w-auto" type="month" name="month" defaultValue={r.month} aria-label="Oy" />
            <button className="btn-light">Ko&apos;rsatish</button>
          </form>
          {profile.role === "owner" && !hasPermission(access, "reports.export") && <Upgrade feature="reports.export" label="Excel eksport" hint="Hisobotni Excel formatida olish va chop etish uchun tarifni yangilang." />}
          {hasPermission(access, "reports.export") && <><PrintButton label="Chop etish" />
          <a className="btn" href={`/reports/export?month=${r.month}`}>Excel (.xlsx) yuklab olish</a></>}
        </div>
      </header>

      {/* test.me-style watermark KPI cards */}
      <section className="grid grid-cols-3 gap-3">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(16,185,129,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-6 text-emerald-500/10" fill="none" stroke="currentColor" strokeWidth="1.8">
            <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1"><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-emerald-600">Tushum</p>
            <p className="text-lg font-bold text-emerald-700 tabular-nums sm:text-2xl">{money(r.income)}</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-amber-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(245,158,11,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-6 text-amber-500/10" fill="none" stroke="currentColor" strokeWidth="1.8">
            <polyline points="22 17 13.5 8.5 8.5 13.5 2 7" /><polyline points="16 17 22 17 22 11" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-md shadow-amber-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1"><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-amber-600">Xarajat</p>
            <p className="text-lg font-bold text-amber-700 tabular-nums sm:text-2xl">{money(r.expense)}</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-indigo-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(79,70,229,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-indigo-500/10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-indigo-600">Farq (Sof)</p>
            <p className={`text-lg font-bold tabular-nums sm:text-2xl ${net < 0 ? "text-red-700" : "text-slate-900"}`}>{money(net)}</p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ["Maosh hisoblangan", financialDues.filter((d) => d.employee_id).reduce((s, d) => s + d.expected, 0)],
          ["Maosh qoldig'i", financialDues.filter((d) => d.employee_id).reduce((s, d) => s + d.remaining, 0)],
          ["Doimiy to'lov qoldig'i", financialDues.filter((d) => d.recurring_id).reduce((s, d) => s + d.remaining, 0)],
        ].map(([label, amount]) => (
          <div key={label} className="card p-4">
            <p className="text-xs font-semibold text-slate-500">{label}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{money(Number(amount))}</p>
          </div>
        ))}
        <Link href={`/expenses?month=${r.month}&tab=salary`} className="text-sm font-semibold text-indigo-600 sm:col-span-3">Maosh va doimiy to&apos;lovlar hisob-kitobi →</Link>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <section className="card overflow-x-auto p-2 xl:col-span-8">
          <div className="flex items-center justify-between px-2.5 pt-2 pb-3">
            <div>
              <h2>Bolalar: davomat va qarz</h2>
              <p className="text-xs text-slate-500">O&apos;qish kunlari: {r.studyDays}. Qarz va qoldiq tanlangan oy bo‘yicha.</p>
            </div>
          </div>
          {r.rows.length > 0 ? (
            <div className="overflow-x-auto"><table className="table">
              <thead>
                <tr>
                  <th>Bola</th>
                  <th>Guruh</th>
                  <th>Keldi</th>
                  <th>Davomat</th>
                  <th className="text-right">Qarz</th>
                  <th className="text-right">Oy qoldig‘i</th><th className="text-right">Avans</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row) => {
                  const pct = r.studyDays ? Math.round((row.days / r.studyDays) * 100) : 0;
                  return (
                    <tr key={row.id} className="transition hover:bg-slate-50/70">
                      <td>
                        <Link href={`/children/${row.id}`} className="font-medium text-slate-900 hover:text-indigo-600 hover:underline">
                          {row.name}
                        </Link>
                      </td>
                      <td className="text-slate-500">{row.group}</td>
                      <td className="tabular-nums">{row.days}</td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${pct >= 80 ? "bg-emerald-50 text-emerald-700" : pct >= 50 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"}`}>
                          {pct}%
                        </span>
                      </td>
                      <td className={`text-right font-semibold tabular-nums whitespace-nowrap ${row.debt ? "text-red-700" : "text-slate-400"}`}>
                        {row.debt ? money(row.debt) : "0 so'm"}
                      </td>
                      <td className="text-right whitespace-nowrap">{money(row.currentDue)}</td>
                      <td className="text-right whitespace-nowrap text-emerald-700">{money(row.advance)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          ) : (
            <p className="py-8 text-center text-sm text-slate-500">Bu oy uchun ma&apos;lumot yo&apos;q.</p>
          )}
        </section>

        <div className="grid gap-5 xl:col-span-4">
          <CashflowDonut
            income={r.income}
            expense={r.expense}
            incomeLabel={money(r.income)}
            expenseLabel={money(r.expense)}
          />

          <section className="card grid gap-3">
            <h2>Xarajat turlari</h2>
            {r.byCategory.length > 0 ? (
              r.byCategory.map(([name, sum]) => {
                const pct = r.expense > 0 ? Math.round((sum / r.expense) * 100) : 0;
                return (
                  <div key={name} className="grid gap-1 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-700">{name}</span>
                      <b className="text-xs text-slate-900 tabular-nums whitespace-nowrap">{money(sum)}</b>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-slate-500">Xarajat kiritilmagan.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

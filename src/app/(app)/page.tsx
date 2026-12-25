import { BillingNotice } from "@/components/billing-notice";
import { DashboardWarnings } from "@/components/quota-notice";
import Link from "next/link";
import { AttendanceChart, CashflowDonut, type DayStat } from "@/components/dashboard-charts";
import { requirePermission } from "@/lib/auth";
import { hasPermission, type Permission } from "@/lib/permissions";
import { fetchAll } from "@/lib/data";
import { activeWorkWeek, dayInfo } from "@/lib/calendar";
import { date, money, today } from "@/lib/format";
import { monthReport } from "@/lib/report";

const MAX_DEBTORS_PREVIEW = 8;

function KpiIcon({ kind }: { kind: "attendance" | "debt" | "income" | "expense" }) {
  const props = { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "attendance":
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m17 11 2 2 4-4" /></svg>;
    case "debt":
      return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M12 8v4" /><path d="M12 16h.01" /></svg>;
    case "income":
      return <svg {...props}><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></svg>;
    case "expense":
      return <svg {...props}><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></svg>;
  }
}

function ActionIcon({ kind }: { kind: "child" | "scan" | "expense" | "report" }) {
  const props = { viewBox: "0 0 24 24", className: "h-4 w-4", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "child":
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" /></svg>;
    case "scan":
      return <svg {...props}><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="10" r="3" /></svg>;
    case "expense":
      return <svg {...props}><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>;
    case "report":
      return <svg {...props}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>;
  }
}

const QUICK_ACTIONS: { href: string; label: string; short: string; kind: "child" | "scan" | "expense" | "report"; style: string }[] = [
  { href: "/children/new", label: "Yangi bola", short: "+ Bola", kind: "child", style: "border-indigo-200/80 bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100" },
  { href: "/attendance", label: "Davomat olish", short: "Davomat", kind: "scan", style: "border-emerald-200/80 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100" },
  { href: "/expenses", label: "Xarajat qo'shish", short: "Xarajat", kind: "expense", style: "border-amber-200/80 bg-amber-50/80 text-amber-700 hover:bg-amber-100" },
  { href: "/reports", label: "Hisobotlar", short: "Hisobot", kind: "report", style: "border-sky-200/80 bg-sky-50/80 text-sky-700 hover:bg-sky-100" },
];

export default async function Dashboard() {
  const { supabase, profile, access } = await requirePermission("dashboard.view");
  const can = (permission: Permission) => hasPermission(access, permission);
  const quickActions = QUICK_ACTIONS.filter(({ kind }) => can(({ child: "children.create", scan: "attendance.manage", expense: "expenses.add", report: "reports.view" } as const)[kind]));
  const now = today();
  const { dates: workDates, isNextWeek } = activeWorkWeek();
  const weekLabel = isNextWeek ? "Keyingi hafta" : "Joriy hafta";
  const [report, weekMarks, todayMarksRes, recentPaymentsRes] = await Promise.all([
    monthReport(supabase),
    fetchAll<{child_id:string;date:string}>((a,b)=>supabase.from("attendance").select("child_id, date").gte("date", workDates[0]).lte("date", workDates[workDates.length - 1]).order("date").order("child_id").range(a,b)),
    fetchAll<{child_id:string}>((a,b)=>supabase.from("attendance").select("child_id").eq("date", now).order("child_id").range(a,b)),
    supabase
      .from("payments")
      .select("id, child_id, amount, paid_on, note")
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  if (recentPaymentsRes.error) throw Error("To‘lovlarni yuklab bo‘lmadi");
  const countByDate = new Map<string, number>();
  for (const m of weekMarks) {
    countByDate.set(m.date, (countByDate.get(m.date) ?? 0) + 1);
  }
  const presentIds = new Set(todayMarksRes.map((m) => m.child_id));
  const dayStats: DayStat[] = workDates.map((d) => {
    const info = dayInfo(d);
    return {
      date: d,
      label: `${d.slice(8, 10)}.${d.slice(5, 7)}`,
      shortDay: info.shortDay,
      kind: info.kind,
      dayLabel: info.label,
      count: countByDate.get(d) ?? 0,
      isToday: d === now,
    };
  });
  const activeRows = report.rows.filter((r) => r.active);
  const active = activeRows.length;
  const presentCount = presentIds.size;
  const attendancePct = active > 0 ? Math.min(100, Math.round((presentCount / active) * 100)) : 0;
  const debtors = report.rows.filter((r) => r.debt > 0).sort((a, b) => b.debt - a.debt);
  const visibleDebtors = debtors.slice(0, MAX_DEBTORS_PREVIEW);
  const extraDebtors = Math.max(0, debtors.length - visibleDebtors.length);
  const debt = debtors.reduce((s, r) => s + r.debt, 0);
  const netBalance = report.income - report.expense;
  const totalCashflow = report.income + report.expense;
  const incomeShare = totalCashflow > 0 ? Math.round((report.income / totalCashflow) * 100) : 50;

  const nameById = new Map(report.rows.map((r) => [r.id, r.name]));
  const recentPayments = (recentPaymentsRes.data ?? []).map((p) => ({
    ...p,
    childName: nameById.get(p.child_id) ?? "Bola",
  }));

  const groupMap = new Map<string, { name: string; total: number; present: number; debtors: number }>();
  for (const r of activeRows) {
    const key = r.group || "Guruhsiz";
    const entry = groupMap.get(key) ?? { name: key, total: 0, present: 0, debtors: 0 };
    entry.total += 1;
    if (presentIds.has(r.id)) entry.present += 1;
    if (r.debt > 0) entry.debtors += 1;
    groupMap.set(key, entry);
  }
  const groupStats = [...groupMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  const kpiCards = [
    {
      label: "Bugun keldi",
      value: `${presentCount} / ${active}`,
      meta: `${attendancePct}% davomat`,
      badge: attendancePct >= 80 ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700",
      kind: "attendance" as const,
      progress: attendancePct,
    },
    {
      label: "Jami qarz",
      value: money(debt),
      meta: `${debtors.length} ta qarzdor`,
      badge: debt > 0 ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-600",
      kind: "debt" as const,
    },
    {
      label: "Shu oy tushum",
      value: money(report.income),
      meta: `${recentPayments.length > 0 ? "Oxirgi to'lov bor" : "To'lov kutilmoqda"}`,
      badge: "bg-emerald-50 text-emerald-700",
      kind: "income" as const,
    },
    {
      label: "Shu oy xarajat",
      value: money(report.expense),
      meta: `${report.byCategory.length} ta toifa`,
      badge: "bg-amber-50 text-amber-700",
      kind: "expense" as const,
    },
  ];

  return (
    <>
      {profile.role === "owner" && <><BillingNotice org={profile.org_id} /><DashboardWarnings /></>}
      {/* ================= MOBILE LAYOUT (< 768px) ================= */}
      <div className="grid gap-4 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="leading-tight">
            <h1 className="text-xl">Salom, {profile.full_name}</h1>
            <p className="text-xs text-slate-500">{date(now)} · Bugungi holat</p>
          </div>
          {can("attendance.view") && <Link href="/attendance" className="btn px-3.5 py-2 text-xs">Davomat</Link>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {kpiCards.map((k) => (
            <div key={k.label} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-medium text-slate-500">{k.label}</p>
                <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200/70 bg-slate-50 text-slate-600">
                  <KpiIcon kind={k.kind} />
                </span>
              </div>
              <p className="mt-1.5 text-base font-bold tracking-tight text-slate-900 tabular-nums">{k.value}</p>
              {k.progress !== undefined && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-indigo-600" style={{ width: `${k.progress}%` }} />
                </div>
              )}
              <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${k.badge}`}>{k.meta}</span>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Sof qoldiq (shu oy)</p>
              <p className={`mt-0.5 text-lg font-bold tabular-nums ${netBalance > 0 ? "text-emerald-700" : netBalance < 0 ? "text-red-700" : "text-slate-900"}`}>{money(netBalance)}</p>
            </div>
            {can("reports.view") && <Link href="/reports" className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">Hisobot →</Link>}
          </div>
          <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            {totalCashflow > 0 && (
              <>
                <div className="h-full bg-emerald-500" style={{ width: `${incomeShare}%` }} />
                <div className="h-full bg-amber-400" style={{ width: `${100 - incomeShare}%` }} />
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {quickActions.map((a) => (
            <Link key={a.href} href={a.href} className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border px-1 text-[11px] font-semibold shadow-xs transition active:scale-95 ${a.style}`}>
              <ActionIcon kind={a.kind} />
              <span>{a.short}</span>
            </Link>
          ))}
        </div>

        <AttendanceChart days={dayStats} totalActive={active} weekLabel={weekLabel} />

        <section className="card">
          <div className="mb-2 flex items-center justify-between">
            <h2>Guruhlar ({groupStats.length})</h2>
            {can("groups.view") && <Link href="/groups" className="text-xs font-medium text-indigo-600">Barchasi →</Link>}
          </div>
          <div className="grid max-h-[260px] gap-2 overflow-y-auto pr-0.5">
            {groupStats.map((g) => {
              const pct = g.total > 0 ? Math.round((g.present / g.total) * 100) : 0;
              return (
                <Link key={g.name} href="/attendance" className="grid gap-1.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-800">{g.name}</span>
                    <span className="text-xs font-medium text-slate-500 tabular-nums">{g.present}/{g.total} · {pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
                  </div>
                </Link>
              );
            })}
            {!groupStats.length && <p className="text-sm text-slate-500">Hali guruh qo&apos;shilmagan.</p>}
          </div>
        </section>

        <section className="card">
          <div className="mb-2 flex items-center justify-between">
            <h2>Qarzdorlar ({debtors.length})</h2>
            {can("reports.view") && <Link href="/reports" className="text-xs font-medium text-indigo-600">Hisobot →</Link>}
          </div>
          <div className="max-h-[300px] overflow-y-auto">
            {visibleDebtors.map((r) => (
              <div key={r.id} className="flex items-center gap-2.5 border-t border-slate-100 py-2.5 text-sm">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                  {r.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/children/${r.id}`} className="block truncate font-medium text-slate-900">{r.name}</Link>
                  <p className="truncate text-[11px] text-slate-500">{r.group}</p>
                </div>
                <div className="grid justify-items-end gap-0.5">
                  <b className="text-xs text-red-700 tabular-nums whitespace-nowrap">{money(r.debt)}</b>
                  <a href={`tel:${r.phone}`} className="text-[11px] font-medium text-indigo-600">Qo&apos;ng&apos;iroq</a>
                </div>
              </div>
            ))}
          </div>
          {!debtors.length && <p className="text-sm text-slate-500">Hozircha qarzdor yo&apos;q.</p>}
          {extraDebtors > 0 && (
            <Link href="/reports" className="mt-2 block text-center text-xs font-semibold text-indigo-600">
              Yana {extraDebtors} ta qarzdorni ko&apos;rish →
            </Link>
          )}
        </section>
      </div>

      {/* ================= DESKTOP LAYOUT (>= 768px) ================= */}
      <div className="hidden gap-6 md:grid">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/70 pb-5">
          <div>
            <h1>Salom, {profile.full_name}</h1>
            <p className="mt-0.5 text-sm text-slate-500">{date(now)} · {groupStats.length} ta guruh · {active} ta faol bola</p>
          </div>
          <div className="flex items-center gap-2.5">
            {can("children.create") && <Link href="/children/new" className="btn-light">+ Yangi bola</Link>}
            {can("attendance.view") && <Link href="/attendance" className="btn">Davomat olish</Link>}
          </div>
        </header>

        {/* Fluid KPI Row */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((k) => (
            <div
              key={k.label}
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:shadow-[0_6px_18px_rgba(15,23,42,0.05)]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{k.label}</p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/70 bg-slate-50 text-slate-600 transition group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600">
                  <KpiIcon kind={k.kind} />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{k.value}</p>
              {k.progress !== undefined && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${k.progress}%` }} />
                </div>
              )}
              <div className="mt-3 flex items-center justify-between">
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${k.badge}`}>{k.meta}</span>
              </div>
            </div>
          ))}
        </section>

        {/* Scalable Bento Workspace */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="grid gap-5 xl:col-span-8">
            <AttendanceChart days={dayStats} totalActive={active} weekLabel={weekLabel} />

            {/* Auto-fill Group Grid: works cleanly for 1 or 50 groups */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2>Guruhlar davomati</h2>
                  <p className="text-xs text-slate-500">{groupStats.length} ta faol guruh bo&apos;yicha bugungi holat</p>
                </div>
                {can("groups.view") && <Link href="/groups" className="btn-light px-3 py-1.5 text-xs">Barcha guruhlar →</Link>}
              </div>
              {groupStats.length > 0 ? (
                <div className="grid max-h-[340px] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3 overflow-y-auto pr-1">
                  {groupStats.map((g) => {
                    const pct = g.total > 0 ? Math.round((g.present / g.total) * 100) : 0;
                    return (
                      <Link
                        key={g.name}
                        href="/attendance"
                        className="group grid gap-2.5 rounded-xl border border-slate-200/75 bg-slate-50/40 p-4 transition hover:border-indigo-200 hover:bg-white hover:shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-700">{g.name}</span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70 tabular-nums">
                            {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                          <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                          <span>Keldi: {g.present} / {g.total}</span>
                          {g.debtors > 0 ? (
                            <span className="font-medium text-red-600">{g.debtors} qarzdor</span>
                          ) : (
                            <span className="text-emerald-600">Qarz yo&apos;q</span>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-sm text-slate-500">
                  <span>Hali guruh yoki faol bola qo&apos;shilmagan.</span>
                  {can("groups.view") && <Link href="/groups" className="font-semibold text-indigo-600 hover:underline">Guruh qo&apos;shish →</Link>}
                </div>
              )}
            </section>

            {/* Scalable Debtors Table with preview cap + scroll */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2>Qarzdorlar ({debtors.length})</h2>
                  <p className="text-xs text-slate-500">Eng katta qarzlar yuqorida ko&apos;rsatiladi</p>
                </div>
                {can("reports.view") && <Link href="/reports" className="text-xs font-semibold text-indigo-600 hover:underline">To&apos;liq hisobot →</Link>}
              </div>
              {debtors.length > 0 ? (
                <>
                  <div className="max-h-[380px] overflow-auto">
                    <table className="table">
                      <thead className="sticky top-0 bg-white">
                        <tr>
                          <th>Bola</th>
                          <th>Guruh</th>
                          <th>Telefon</th>
                          <th className="text-right">Qarz</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleDebtors.map((r) => (
                          <tr key={r.id} className="transition hover:bg-slate-50/70">
                            <td>
                              <Link href={`/children/${r.id}`} className="font-medium text-slate-900 hover:text-indigo-600 hover:underline">
                                {r.name}
                              </Link>
                            </td>
                            <td className="text-slate-500">{r.group}</td>
                            <td>
                              <a href={`tel:${r.phone}`} className="text-slate-600 hover:text-indigo-600 tabular-nums">{r.phone}</a>
                            </td>
                            <td className="text-right font-semibold text-red-700 tabular-nums whitespace-nowrap">{money(r.debt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {extraDebtors > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-3 text-center">
                      <Link href="/reports" className="text-xs font-semibold text-indigo-600 hover:underline">
                        Yana {extraDebtors} ta qarzdor bor — barchasini hisobotda ko&apos;rish →
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/60 px-4 py-4 text-sm text-slate-600">
                  <span>Hozircha muddati o&apos;tgan qarz yo&apos;q.</span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Toza</span>
                </div>
              )}
            </section>
          </div>

          <aside className="grid gap-5 xl:col-span-4">
            {/* Light Unified Balance Card */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Moliyaviy qoldiq (shu oy)</p>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 tabular-nums">{report.month}</span>
              </div>
              <p className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${netBalance > 0 ? "text-emerald-700" : netBalance < 0 ? "text-red-700" : "text-slate-900"}`}>
                {money(netBalance)}
              </p>
              <div className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                {totalCashflow > 0 && (
                  <>
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${incomeShare}%` }} />
                    <div className="h-full bg-amber-400 transition-all" style={{ width: `${100 - incomeShare}%` }} />
                  </>
                )}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                  <span className="text-[11px] font-medium text-emerald-700/80">Tushum</span>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">{money(report.income)}</p>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
                  <span className="text-[11px] font-medium text-amber-700/80">Xarajat</span>
                  <p className="mt-0.5 text-sm font-bold text-amber-700 tabular-nums">{money(report.expense)}</p>
                </div>
              </div>
            </section>

            {/* Crisp Neutral Quick Actions */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <h2 className="mb-3">Tezkor amallar</h2>
              <div className="grid grid-cols-2 gap-2.5">
                {quickActions.map((a) => (
                  <Link
                    key={a.href}
                    href={a.href}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${a.style}`}
                  >
                    <ActionIcon kind={a.kind} />
                    <span className="truncate">{a.label}</span>
                  </Link>
                ))}
              </div>
            </section>

            {/* Donut Chart */}
            <CashflowDonut
              income={report.income}
              expense={report.expense}
              incomeLabel={money(report.income)}
              expenseLabel={money(report.expense)}
            />

            {/* Recent Payments */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="mb-2 flex items-center justify-between">
                <h2>So&apos;nggi to&apos;lovlar</h2>
                {can("children.view") && <Link href="/children" className="text-xs font-semibold text-indigo-600 hover:underline">Bolalar →</Link>}
              </div>
              {recentPayments.length > 0 ? (
                <div className="max-h-[280px] overflow-y-auto">
                  {recentPayments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2.5 text-sm">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">
                          {p.childName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <Link href={`/children/${p.child_id}`} className="block truncate font-medium text-slate-800 hover:text-indigo-600">
                            {p.childName}
                          </Link>
                          <p className="truncate text-[11px] text-slate-500">{date(p.paid_on)}{p.note ? ` · ${p.note}` : ""}</p>
                        </div>
                      </div>
                      <b className="text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">{money(p.amount)}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Hali to&apos;lov kiritilmagan.</p>
              )}
            </section>

            {/* Expenses Breakdown */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="mb-3 flex items-center justify-between">
                <h2>Xarajatlar tarkibi</h2>
                {can("expenses.view") && <Link href="/expenses" className="text-xs font-semibold text-indigo-600 hover:underline">Barchasi →</Link>}
              </div>
              {report.byCategory.length > 0 ? (
                <div className="grid max-h-[240px] gap-2.5 overflow-y-auto pr-1">
                  {report.byCategory.map(([cat, amount]) => {
                    const pct = report.expense > 0 ? Math.round((amount / report.expense) * 100) : 0;
                    return (
                      <div key={cat} className="grid gap-1 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-slate-700">{cat}</span>
                          <b className="text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">{money(amount)}</b>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-slate-800" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Shu oyda xarajat kiritilmagan.</p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}

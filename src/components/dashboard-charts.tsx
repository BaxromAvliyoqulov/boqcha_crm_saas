import type { DayKind } from "@/lib/calendar";

export type DayStat = {
  date: string;
  label: string;
  shortDay: string;
  kind: DayKind;
  dayLabel?: string;
  count: number;
  isToday: boolean;
};

export function AttendanceChart({
  days,
  totalActive,
  weekLabel,
}: {
  days: DayStat[];
  totalActive: number;
  weekLabel?: string;
}) {
  const max = Math.max(totalActive, ...days.map((d) => d.count), 1);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2>Oxirgi {days.length} ish kuni davomati</h2>
            {weekLabel && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                {weekLabel}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">Dushanba – Juma (bayram kunlari &quot;Bayram&quot; deb belgilanadi)</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
          Jami: {totalActive} ta
        </span>
      </div>

      <div className={`grid h-44 items-end gap-3 pt-3 ${days.length === 5 ? "grid-cols-5" : "grid-cols-7"}`}>
        {days.map((d) => {
          const isOff = d.kind !== "work" && d.count === 0;
          const pct = Math.max(d.count > 0 ? 14 : 4, Math.round((d.count / max) * 100));
          return (
            <div key={d.date} className="flex h-full flex-col items-center justify-end gap-1">
              {isOff ? (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${d.kind === "holiday" ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-500"}`}>
                  {d.kind === "holiday" ? "Bayram" : "Dam"}
                </span>
              ) : (
                <span className={`text-[11px] font-semibold tabular-nums ${d.isToday ? "text-indigo-700" : "text-slate-600"}`}>
                  {d.count}
                </span>
              )}

              <div
                className={`flex h-24 w-full items-end justify-center rounded-lg p-1 ${
                  isOff
                    ? d.kind === "holiday"
                      ? "border border-dashed border-rose-200 bg-rose-50/40"
                      : "border border-dashed border-slate-200 bg-slate-50/70"
                    : "bg-slate-50"
                }`}
                title={d.dayLabel ? `${d.label} (${d.dayLabel}): ${d.count} bola` : `${d.label}: ${d.count} bola`}
              >
                {!isOff && (
                  <div
                    className={`w-full max-w-[34px] rounded-md transition-all ${
                      d.isToday
                        ? "bg-indigo-600"
                        : d.kind !== "work"
                          ? "bg-emerald-500"
                          : d.count > 0
                            ? "bg-indigo-300"
                            : "bg-slate-200/70"
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                )}
              </div>

              <span className={`text-[10px] font-semibold ${d.isToday ? "text-indigo-700" : d.kind !== "work" ? "text-slate-400" : "text-slate-500"}`}>
                {d.shortDay}
              </span>
              <span className={`text-[10px] tabular-nums ${d.isToday ? "font-semibold text-slate-900" : "text-slate-400"}`}>
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CashflowDonut({
  income,
  expense,
  incomeLabel,
  expenseLabel,
}: {
  income: number;
  expense: number;
  incomeLabel: string;
  expenseLabel: string;
}) {
  const total = income + expense;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const incomeFrac = total > 0 ? income / total : 0;
  const expenseFrac = total > 0 ? expense / total : 0;
  const incomeDash = incomeFrac * circumference;
  const expenseDash = expenseFrac * circumference;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="mb-3">
        <h2>Tushum / Xarajat nisbati</h2>
        <p className="text-xs text-slate-500">Shu oygi pul oqimi</p>
      </div>
      <div className="flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="12" />
            {total > 0 && (
              <>
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="12"
                  strokeDasharray={`${incomeDash} ${circumference}`}
                  strokeLinecap="butt"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="12"
                  strokeDasharray={`${expenseDash} ${circumference}`}
                  strokeDashoffset={-incomeDash}
                  strokeLinecap="butt"
                />
              </>
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-sm font-bold text-slate-900 tabular-nums">
              {total > 0 ? `${Math.round(incomeFrac * 100)}%` : "0%"}
            </span>
            <span className="text-[10px] text-slate-400">tushum</span>
          </div>
        </div>

        <div className="grid flex-1 gap-2.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Tushum
            </span>
            <b className="text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">{incomeLabel}</b>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Xarajat
            </span>
            <b className="text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">{expenseLabel}</b>
          </div>
          <p className="text-[11px] text-slate-400">
            {total > 0 ? "Jonli ma'lumotlar asosida hisoblangan" : "To'lov yoki xarajat kiritilgach diagramma to'ladi"}
          </p>
        </div>
      </div>
    </section>
  );
}

import { dayInfo } from "@/lib/calendar";

const HEADERS = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

export function AttendanceCalendar({
  month,
  todayIso,
  attendedDates,
}: {
  month: string;
  todayIso: string;
  attendedDates: string[];
}) {
  const [year, mon] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, mon - 1, 1)).getUTCDay();
  const leadingBlanks = (firstDow + 6) % 7;
  const attendedSet = new Set(attendedDates);

  const cells: { day: number; iso: string }[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${month}-${String(d).padStart(2, "0")}`;
    cells.push({ day: d, iso });
  }

  return (
    <div className="grid gap-3 print:gap-1.5">
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-400 print:gap-1">
        {HEADERS.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 print:gap-1">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {cells.map(({ day, iso }) => {
          const info = dayInfo(iso);
          const came = attendedSet.has(iso);
          const isToday = iso === todayIso;
          const isOff = info.kind !== "work";

          let cls = "border-slate-200/70 bg-slate-50/50 text-slate-600";
          if (came) {
            cls = "border-emerald-200 bg-emerald-500 font-bold text-white shadow-xs";
          } else if (info.kind === "holiday") {
            cls = "border-rose-200 bg-rose-50/60 text-rose-600";
          } else if (isOff) {
            cls = "border-dashed border-slate-200 bg-slate-50 text-slate-400";
          }

          return (
            <div
              key={iso}
              title={
                came
                  ? `${iso}: kelgan`
                  : info.label
                    ? `${iso}: ${info.label}`
                    : iso
              }
              className={`flex aspect-square items-center justify-center rounded-xl border text-xs tabular-nums transition print:aspect-auto print:h-8 print:rounded-lg print:text-[11px] ${cls} ${
                isToday ? "ring-2 ring-indigo-600 ring-offset-1" : ""
              }`}
            >
              {day}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Keldi ({attendedDates.length})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-300 bg-slate-50" /> Dam
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-rose-200 bg-rose-50" /> Bayram
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm ring-2 ring-indigo-600" /> Bugun
        </span>
      </div>
    </div>
  );
}


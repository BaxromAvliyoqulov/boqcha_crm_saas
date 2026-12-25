"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { CustomSelect } from "@/components/custom-select";
import { date, money } from "@/lib/format";

export type ChildRow = {
  id: string;
  name: string;
  phone: string;
  secondPhone: string;
  groupId: string;
  groupName: string;
  status: "active" | "left";
  monthlyFee: number;
  photo?: string;
  debt: number;
  currentDue: number;
  advance: number;
  hasFace: boolean;
  arrivedAt: string | null;
  enrolledOn: string | null;
};

type FilterTab = "active" | "debt" | "no_face" | "left";
type ViewMode = "grid" | "list";
type SortKey = "name" | "group" | "phone" | "enrolled" | "arrived" | "face" | "payment";
type SortDir = "asc" | "desc";

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  return (
    <span className={`ml-1 inline-flex flex-col text-[9px] leading-none ${active ? "text-indigo-600" : "text-slate-300"}`}>
      {active ? (dir === "asc" ? "▲" : "▼") : "⇅"}
    </span>
  );
}

export function ChildrenList({
  rows,
  canCreate,
  groups,
  initialFilter = "active",
  initialGroup = "",
  initialQuery = "",
}: {
  rows: ChildRow[];
  canCreate: boolean;
  groups: { id: string; name: string }[];
  initialFilter?: FilterTab;
  initialGroup?: string;
  initialQuery?: string;
}) {
  const [filter, setFilter] = useState<FilterTab>(initialFilter);
  const [group, setGroup] = useState(initialGroup);
  const [query, setQuery] = useState(initialQuery);
  const [view, setView] = useState<ViewMode>("grid");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "payment" ? "desc" : "asc");
    }
  };

  const paymentScore = (r: ChildRow) => (r.debt > 0 ? r.debt : r.currentDue > 0 ? r.currentDue * 0.5 : -r.advance);

  const activeCount = rows.filter((r) => r.status === "active").length;
  const debtCount = rows.filter((r) => r.debt > 0).length;
  const noFaceCount = rows.filter((r) => r.status === "active" && !r.hasFace).length;
  const leftCount = rows.filter((r) => r.status === "left").length;

  const q = query.trim().toLowerCase();
  const filtered = rows
    .filter((r) => {
      if (filter === "active" && r.status !== "active") return false;
      if (filter === "debt" && r.debt <= 0) return false;
      if (filter === "no_face" && !(r.status === "active" && !r.hasFace)) return false;
      if (filter === "left" && r.status !== "left") return false;
      if (group && r.groupId !== group) return false;
      if (q && !`${r.name} ${r.phone} ${r.secondPhone} ${r.groupName}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name, "uz");
      else if (sortKey === "group") cmp = a.groupName.localeCompare(b.groupName, "uz");
      else if (sortKey === "phone") cmp = a.phone.localeCompare(b.phone);
      else if (sortKey === "enrolled") cmp = (a.enrolledOn ?? "").localeCompare(b.enrolledOn ?? "");
      else if (sortKey === "arrived") cmp = (a.arrivedAt ?? "99:99").localeCompare(b.arrivedAt ?? "99:99");
      else if (sortKey === "face") cmp = Number(b.hasFace) - Number(a.hasFace);
      else if (sortKey === "payment") cmp = paymentScore(a) - paymentScore(b);
      return sortDir === "asc" ? cmp : -cmp;
    });

  const kpi = [
    {
      key: "active" as const,
      label: "Faol",
      count: activeCount,
      badge: "Barchasi",
      border: filter === "active" ? "border-indigo-400 ring-2 ring-indigo-500/20" : "border-indigo-200/70",
      text: "text-indigo-600",
      num: "text-slate-900",
      pill: "bg-indigo-50 text-indigo-700",
      iconBg: "from-indigo-500 to-indigo-600 shadow-indigo-500/25",
      barBg: "bg-indigo-100",
      barFill: "bg-indigo-500",
      wm: "text-indigo-500/10",
      pct: rows.length > 0 ? Math.round((activeCount / rows.length) * 100) : 0,
      icon: (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      ),
    },
    {
      key: "debt" as const,
      label: "Qarzdorlar",
      count: debtCount,
      badge: "Qarz bor",
      border: filter === "debt" ? "border-red-400 ring-2 ring-red-500/20" : "border-red-200/70",
      text: "text-red-600",
      num: "text-red-700",
      pill: "bg-red-50 text-red-700",
      iconBg: "from-red-500 to-red-600 shadow-red-500/25",
      barBg: "bg-red-100",
      barFill: "bg-red-500",
      wm: "text-red-500/10",
      pct: activeCount > 0 ? Math.min(100, Math.round((debtCount / activeCount) * 100)) : 0,
      icon: (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </>
      ),
    },
    {
      key: "no_face" as const,
      label: "Rasm yo'q",
      count: noFaceCount,
      badge: "Yuz kerak",
      border: filter === "no_face" ? "border-amber-400 ring-2 ring-amber-500/20" : "border-amber-200/70",
      text: "text-amber-600",
      num: "text-amber-700",
      pill: "bg-amber-50 text-amber-700",
      iconBg: "from-amber-500 to-amber-600 shadow-amber-500/25",
      barBg: "bg-amber-100",
      barFill: "bg-amber-500",
      wm: "text-amber-500/10",
      pct: activeCount > 0 ? Math.min(100, Math.round((noFaceCount / activeCount) * 100)) : 0,
      icon: (
        <>
          <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
          <circle cx="12" cy="10" r="3" />
        </>
      ),
    },
    {
      key: "left" as const,
      label: "Chiqarilgan",
      count: leftCount,
      badge: "Arxiv",
      border: filter === "left" ? "border-slate-400 ring-2 ring-slate-400/25" : "border-slate-200/80",
      text: "text-slate-600",
      num: "text-slate-700",
      pill: "bg-slate-100 text-slate-600",
      iconBg: "from-slate-500 to-slate-600 shadow-slate-500/20",
      barBg: "bg-slate-100",
      barFill: "bg-slate-400",
      wm: "text-slate-400/15",
      pct: rows.length > 0 ? Math.round((leftCount / rows.length) * 100) : 0,
      icon: (
        <>
          <rect x="3" y="4" width="18" height="4" rx="1" />
          <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
          <path d="M10 12h4" />
        </>
      ),
    },
  ];

  const payBadge = (r: ChildRow) => {
    if (r.debt > 0) return <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 tabular-nums whitespace-nowrap">Qarz: {money(r.debt)}</span>;
    if (r.currentDue > 0) return <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 tabular-nums whitespace-nowrap">Shu oy: {money(r.currentDue)}</span>;
    if (r.advance > 0) return <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 tabular-nums whitespace-nowrap">Avans: {money(r.advance)}</span>;
    return <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">To&apos;langan</span>;
  };

  return (
    <div className="grid gap-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <h1>Bolalar</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {filtered.length} ta ko&apos;rsatilmoqda · {groups.length} ta guruh
          </p>
        </div>
        {canCreate && <Link href="/children/new" className="btn">+ Yangi bola</Link>}
      </header>

      {/* Interactive test.me-style watermark KPI filter cards */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpi.map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={() => setFilter(k.key)}
            className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition hover:shadow-md ${k.border}`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={`pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 ${k.wm}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {k.icon}
            </svg>
            <div className="relative z-10 flex w-full items-center justify-between gap-2">
              <span className={`flex h-9 w-9 shrink-0 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${k.iconBg}`}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {k.icon}
                </svg>
              </span>
              <span className={`hidden rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${k.pill}`}>
                {k.badge}
              </span>
            </div>
            <div className="relative z-10 mt-3 w-full">
              <p className={`text-xs font-semibold ${k.text}`}>{k.label}</p>
              <p className={`text-xl font-bold tabular-nums sm:text-2xl ${k.num}`}>{k.count}</p>
              <div className={`mt-2 h-1.5 w-full overflow-hidden rounded-full ${k.barBg}`}>
                <div className={`h-full rounded-full transition-all ${k.barFill}`} style={{ width: `${k.pct}%` }} />
              </div>
            </div>
          </button>
        ))}
      </section>

      {/* Instant Search + Group Filter + View Switcher */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ism, familiya yoki telefon..."
            className="input sm:max-w-xs"
            aria-label="Qidirish"
          />
          {groups.length > 0 && (
            <CustomSelect
              value={group}
              onChange={setGroup}
              ariaLabel="Guruh"
              className="sm:max-w-[220px]"
              options={[
                { value: "", label: "Barcha guruhlar" },
                ...groups.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          )}
        </div>
        <div className="inline-flex self-start rounded-xl border border-slate-200/80 bg-white p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setView("grid")}
            className={`rounded-lg px-3 py-1.5 transition ${view === "grid" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}
          >
            Kartalar
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            className={`rounded-lg px-3 py-1.5 transition ${view === "list" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}
          >
            Ro&apos;yxat
          </button>
        </div>
      </div>

      {/* Scalable Fluid Grid or Compact Table */}
      {filtered.length > 0 ? (
        view === "grid" ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3">
            {filtered.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/children/${c.id}`}
                  className="group flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-indigo-200 hover:shadow-[0_6px_18px_rgba(15,23,42,0.05)]"
                >
                  <div className="flex items-center gap-3">
                    <Avatar url={c.photo} name={c.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-700">{c.name}</p>
                      <p className="truncate text-xs text-slate-500">{c.groupName || "Guruhsiz"} · {c.phone}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.hasFace ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>
                        {c.hasFace ? "Yuz tayyor" : "Rasm yo'q"}
                      </span>
                      {c.arrivedAt && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                          {c.arrivedAt}
                        </span>
                      )}
                    </div>
                    {payBadge(c)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="card overflow-x-auto p-2">
            <table className="table">
              <thead>
                <tr>
                  {(
                    [
                      ["name", "Bola", "text-left"],
                      ["group", "Guruh", "text-left"],
                      ["phone", "Telefon", "text-left"],
                      ["enrolled", "Ro'yxatga olingan", "text-left"],
                      ["arrived", "Bugun kelgan", "text-left"],
                      ["face", "Yuz", "text-left"],
                      ["payment", "To'lov holati", "text-right"],
                    ] as [SortKey, string, string][]
                  ).map(([key, label, align]) => (
                    <th key={key} className={align}>
                      <button
                        type="button"
                        onClick={() => toggleSort(key)}
                        className={`inline-flex items-center gap-0.5 uppercase tracking-wider transition hover:text-indigo-600 ${
                          sortKey === key ? "text-indigo-600" : ""
                        }`}
                      >
                        {label}
                        <SortIcon active={sortKey === key} dir={sortDir} />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className="transition hover:bg-slate-50/70">
                    <td>
                      <Link href={`/children/${c.id}`} className="font-medium text-slate-900 hover:text-indigo-600 hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="text-slate-500">{c.groupName}</td>
                    <td className="tabular-nums text-slate-600">{c.phone}</td>
                    <td className="tabular-nums text-slate-600">
                      {c.enrolledOn ? date(c.enrolledOn) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="tabular-nums">
                      {c.arrivedAt ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{c.arrivedAt}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.hasFace ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>
                        {c.hasFace ? "Tayyor" : "Yo'q"}
                      </span>
                    </td>
                    <td className="text-right">{payBadge(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="card grid justify-items-center gap-2 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">
            {rows.length === 0 ? "Hali birorta bola qo'shilmagan." : "Tanlangan filtr bo'yicha bola topilmadi."}
          </p>
          {rows.length === 0 ? (
            canCreate && <Link href="/children/new" className="btn">+ Yangi bola qo&apos;shish</Link>
          ) : (
            <button
              type="button"
              className="btn-light"
              onClick={() => {
                setFilter("active");
                setGroup("");
                setQuery("");
              }}
            >
              Filtrni tozalash
            </button>
          )}
        </div>
      )}
    </div>
  );
}


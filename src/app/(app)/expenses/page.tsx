import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { CustomSelect } from "@/components/custom-select";
import { MoneyInput } from "@/components/money-input";
import { requireOwner } from "@/lib/auth";
import { fetchAll } from "@/lib/data";
import { date, money, monthRange, today } from "@/lib/format";
import { addExpense, deleteExpense } from "./actions";

const CATEGORIES = ["Oziq-ovqat", "Oylik maosh", "Kommunal", "Ijara", "Jihoz va o'yinchoq", "Boshqa"];

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const { supabase } = await requireOwner();
  const { month, start, end } = monthRange((await searchParams).month as string | undefined);
  const list = await fetchAll<{ id: string; amount: number; spent_on: string; category: string; note: string }>((a, b) =>
    supabase.from("expenses").select("id, amount, spent_on, category, note")
      .gte("spent_on", start).lt("spent_on", end).order("spent_on", { ascending: false }).order("id").range(a, b));

  const total = list.reduce((s, e) => s + e.amount, 0);
  const byCategory = new Map<string, number>();
  for (const e of list) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
  const sortedCategories = [...byCategory].sort((a, b) => b[1] - a[1]);
  const topCat = sortedCategories[0]?.[0] ?? "—";

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <h1>Xarajatlar</h1>
          <p className="mt-0.5 text-sm text-slate-500">{month} oyi bo&apos;yicha bog&apos;cha chiqimlari</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2">
            <input className="input w-auto" type="month" name="month" defaultValue={month} aria-label="Oy" />
            <button className="btn-light">Ko&apos;rsatish</button>
          </form>
          <CreateModal
            triggerLabel="+ Yangi xarajat"
            title="Yangi xarajat qo'shish"
            subtitle="Chiqim summasi, toifasi va sanasini kiriting"
          >
            <ActionForm action={addExpense} submit="Xarajatni saqlash" reset className="grid gap-3">
              <label className="label">Summa<MoneyInput name="amount" placeholder="150 000" required /></label>
              <div className="label">
                Toifa
                <CustomSelect
                  name="category"
                  defaultValue={CATEGORIES[0]}
                  ariaLabel="Turi"
                  options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <label className="label">Sana<input className="input" name="spent_on" type="date" defaultValue={today()} /></label>
              <label className="label">Izoh<input className="input" name="note" placeholder="Qisqa tavsif..." /></label>
            </ActionForm>
          </CreateModal>
        </div>
      </header>

      {/* test.me-style watermark KPI cards */}
      <section className="grid grid-cols-3 gap-3">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-amber-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(245,158,11,0.07)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-amber-500/10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-md shadow-amber-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-amber-600">Shu oy jami</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums sm:text-2xl">{money(total)}</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-indigo-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(79,70,229,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-indigo-500/10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-indigo-600">Yozuvlar</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums sm:text-2xl">{list.length} ta</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-sky-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(14,165,233,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-sky-500/10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-md shadow-sky-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-sky-600">Eng katta toifa</p>
            <p className="truncate text-base font-bold text-slate-900 sm:text-lg">{topCat}</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <section className="card overflow-x-auto p-2 xl:col-span-8">
          {list.length > 0 ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Toifa</th>
                  <th>Izoh</th>
                  <th className="text-right">Summa</th>
                  <th className="text-right">Amal</th>
                </tr>
              </thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id} className="transition hover:bg-slate-50/70">
                    <td className="tabular-nums text-slate-500 whitespace-nowrap">{date(e.spent_on)}</td>
                    <td><span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 whitespace-nowrap">{e.category}</span></td>
                    <td className="text-slate-600">{e.note || <span className="text-slate-300">—</span>}</td>
                    <td className="text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">{money(e.amount)}</td>
                    <td className="text-right">
                      <ActionForm
                        action={deleteExpense.bind(null, e.id)}
                        submit="O'chirish"
                        confirm="Xarajat o'chirilsinmi?"
                        className="inline-block"
                        buttonClass="btn-danger px-2.5 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-8 text-center text-sm text-slate-500">Bu oyda xarajat kiritilmagan.</p>
          )}
        </section>

        <section className="card grid gap-3 xl:col-span-4">
          <h2>Toifalar bo&apos;yicha</h2>
          {sortedCategories.length > 0 ? (
            sortedCategories.map(([cat, sum]) => {
              const pct = total > 0 ? Math.round((sum / total) * 100) : 0;
              return (
                <div key={cat} className="grid gap-1 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-slate-700">{cat}</span>
                    <b className="text-xs text-slate-900 tabular-nums whitespace-nowrap">{money(sum)} ({pct}%)</b>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-sm text-slate-500">Ma&apos;lumot yo&apos;q.</p>
          )}
        </section>
      </div>
    </div>
  );
}

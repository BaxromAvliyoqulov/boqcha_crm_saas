import { ActionForm } from "@/components/action-form";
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

  return (
    <>
      <h1>Xarajatlar</h1>
      <ActionForm action={addExpense} submit="Qo'shish" reset>
        <MoneyInput name="amount" placeholder="Summa" required />
        <select className="input" name="category" aria-label="Turi">
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input className="input" name="spent_on" type="date" defaultValue={today()} aria-label="Sana" />
        <input className="input" name="note" placeholder="Izoh" />
      </ActionForm>
      <form className="flex gap-2">
        <input className="input" type="month" name="month" defaultValue={month} aria-label="Oy" />
        <button className="btn-light">Ko&apos;rsatish</button>
      </form>
      <section className="card">
        <h2>Jami: {money(list.reduce((s, e) => s + e.amount, 0))}</h2>
        {list.map((e) => (
          <div key={e.id} className="flex items-center gap-2 border-t border-slate-100 py-2 text-sm">
            <span>{date(e.spent_on)}</span>
            <span className="flex-1">{e.category}{e.note && <span className="text-slate-500"> · {e.note}</span>}</span>
            <b>{money(e.amount)}</b>
            <ActionForm action={deleteExpense.bind(null, e.id)} submit="O'chirish"
              confirm="Xarajat o'chirilsinmi?" className="" buttonClass="btn-danger" />
          </div>
        ))}
      </section>
    </>
  );
}

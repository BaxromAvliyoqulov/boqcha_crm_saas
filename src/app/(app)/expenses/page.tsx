import { Upgrade } from "@/components/upgrade";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { fetchAll } from "@/lib/data";
import { listExpenseCategories, listExpenseDues, listRecurringExpenses, type Expense, type ExpenseCategory, type ExpenseDue } from "@/lib/expense-management";
import { date, money, monthRange, today } from "@/lib/format";
import { addCategory, deleteExpense, payDues, saveCategory, toggleCategory, toggleRecurring } from "./actions";
import { AdjustDueModal, ExpenseForm, PayDueModal, RecurringForm } from "./finance-forms";

const tabs = [
  { id: "all", label: "Barcha xarajatlar" },
  { id: "salary", label: "Oylik maoshlar" },
  { id: "recurring", label: "Doimiy to'lovlar" },
  { id: "categories", label: "Toifalar" },
];

function Stat({ label, amount, tone = "slate" }: { label: string; amount: number; tone?: "slate" | "indigo" | "amber" | "emerald" }) {
  const styles = {
    slate: "border-slate-200 bg-white text-slate-900",
    indigo: "border-indigo-100 bg-indigo-50/65 text-indigo-800",
    amber: "border-amber-100 bg-amber-50/65 text-amber-800",
    emerald: "border-emerald-100 bg-emerald-50/65 text-emerald-800",
  };
  return (
    <div className={`min-w-0 rounded-2xl border p-3.5 shadow-sm sm:p-4 ${styles[tone]}`}>
      <p className="text-xs font-semibold opacity-80">{label}</p>
      <p className="mt-2 break-words text-lg font-bold tabular-nums sm:text-xl">{money(amount)}</p>
    </div>
  );
}

function DueTable({ dues, kind, canSettle, canViewStaff }: { dues: ExpenseDue[]; kind: "salary" | "recurring"; canSettle: boolean; canViewStaff: boolean }) {
  const outstanding = dues.filter((d) => d.remaining > 0);
  return (
    <section className="card grid gap-4 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2>{kind === "salary" ? "Oylik maosh hisob-kitobi" : "Shu oygi doimiy to'lovlar"}</h2>
          <p className="mt-1 text-xs text-slate-500">Qisman to&apos;lov va avanslar qoldiqdan avtomatik ayriladi.</p>
        </div>
        {canViewStaff && kind === "salary" && <Link href="/staff" className="btn-light text-xs">Xodimlarni boshqarish</Link>}
      </header>
      {dues.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center">
          <p className="font-medium text-slate-600">Bu oy uchun hisoblangan to&apos;lovlar yo&apos;q.</p>
          <p className="mt-1 text-xs text-slate-500">{kind === "salary" ? "Xodimlarga oylik maosh belgilang." : "Doimiy to'lovni qo'shing, tizim har oy hisoblaydi."}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table min-w-[690px]">
            <thead><tr><th>{kind === "salary" ? "Xodim" : "To'lov"}</th><th>Muddat</th><th>Hisoblangan</th><th>Berilgan</th><th>Qoldiq</th><th>Holat</th>{canSettle && <th>Amal</th>}</tr></thead>
            <tbody>{dues.map((due) => {
              const settled = due.remaining === 0;
              const late = !settled && due.due_on < today();
              return (
                <tr key={due.id}>
                  <td><b className="text-slate-900">{due.label}</b>{kind === "recurring" && <p className="text-xs text-slate-500">{due.category}</p>}</td>
                  <td className="whitespace-nowrap text-xs">{date(due.due_on)}</td>
                  <td className="whitespace-nowrap font-medium tabular-nums">{money(due.expected)}</td>
                  <td className="whitespace-nowrap font-semibold tabular-nums text-emerald-700">{money(due.paid)}</td>
                  <td className="whitespace-nowrap font-semibold tabular-nums text-amber-800">{money(due.remaining)}</td>
                  <td><span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${settled ? "bg-emerald-50 text-emerald-700" : late ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
                    {settled ? "To'langan" : late ? "Muddati o'tgan" : due.paid ? "Qisman" : "Kutilmoqda"}
                  </span></td>
                  {canSettle && <td><div className="flex flex-wrap items-center gap-1">
                    {!settled && <PayDueModal due={due} />}
                    <AdjustDueModal due={due} />
                  </div></td>}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {canSettle && outstanding.length > 0 && (
        <CreateModal triggerLabel={kind === "salary" ? "Bir nechta maoshni to'lash" : "Bir nechta to'lovni yopish"} title="To'lovlarni belgilash" subtitle="Tanlangan yozuvlarning qolgan summasi to'liqligicha to'lanadi." buttonClass="btn-light w-fit">
          <ActionForm action={payDues} submit="Belgilanganlarni to'lash" closeOnSuccess className="grid gap-3" confirm="Tanlangan qoldiqlar xarajatlarga yozilsinmi?">
            <input type="hidden" name="request_id" value={randomUUID()} />
            <div className="grid max-h-56 gap-2 overflow-y-auto">
              {outstanding.map((d) => <label key={d.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm">
                <input type="checkbox" name="due_id" value={d.id} className="h-4 w-4 shrink-0 accent-indigo-600" />
                <span className="min-w-0 flex-1 break-words">{d.label}</span><b className="shrink-0 text-xs tabular-nums">{money(d.remaining)}</b>
              </label>)}
            </div>
            <label className="label">To&apos;lov sanasi<input type="date" name="spent_on" className="input" defaultValue={today()} max={today()} required /></label>
            <label className="label">Izoh<input className="input" name="note" placeholder="Ixtiyoriy" /></label>
          </ActionForm>
        </CreateModal>
      )}
    </section>
  );
}

function CategorySettings({ categories, canManage }: { categories: ExpenseCategory[]; canManage: boolean }) {
  return (
    <section className="card grid gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h2>Xarajat toifalari</h2><p className="mt-1 text-sm text-slate-500">Bog&apos;changiz uchun kerakli turlarni sozlang.</p></div>
        {canManage && <CreateModal triggerLabel="+ Toifa" title="Yangi xarajat toifasi">
          <ActionForm action={addCategory} submit="Toifani qo'shish" className="grid gap-3" closeOnSuccess>
            <label className="label">Toifa nomi<input className="input" name="name" required maxLength={80} placeholder="Masalan: Dori-darmon" /></label>
          </ActionForm>
        </CreateModal>}
      </header>
      <div className="grid gap-2 sm:grid-cols-2">
        {categories.map((category) => (
          <div key={category.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="min-w-0">
              <p className="font-semibold break-words text-slate-900">{category.name}</p>
              <p className="text-xs text-slate-500">{category.kind === "salary" ? "Maosh toifasi" : category.active ? "Faol" : "Arxivlangan"}</p>
            </div>
            {canManage && <div className="flex shrink-0 items-center gap-1">
              <CreateModal triggerLabel="Tahrirlash" title="Toifani tahrirlash" buttonClass="btn-light px-2.5 py-1.5 text-xs">
                <ActionForm action={saveCategory.bind(null, category.id)} submit="Saqlash" closeOnSuccess className="grid gap-3">
                  <label className="label">Toifa nomi<input className="input" name="name" required defaultValue={category.name} maxLength={80} /></label>
                </ActionForm>
              </CreateModal>
              {category.kind === "general" && <ActionForm action={toggleCategory.bind(null, category.id, !category.active)}
                submit={category.active ? "Arxivlash" : "Faollashtirish"}
                confirm={category.active ? "Toifa yangi xarajatlar ro'yxatidan yashirilsinmi? Tarix saqlanadi." : undefined}
                className="inline" buttonClass="btn-light px-2.5 py-1.5 text-xs" />}
            </div>}
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const { supabase, access, profile } = await requirePermission("expenses.view");
  const canAdd = hasPermission(access, "expenses.add");
  const canDelete = hasPermission(access, "expenses.delete");
  const canSettle = hasPermission(access, "expenses.settle");
  const canManageRecurring = hasPermission(access, "expenses.recurring");
  const canManageCategories = hasPermission(access, "expenses.categories");
  const params = await searchParams;
  const { month, start, end } = monthRange(typeof params.month === "string" ? params.month : undefined);
  const tab = tabs.some((t) => t.id === params.tab) ? String(params.tab) : "all";
  const [list, categories, dues, plans] = await Promise.all([
    fetchAll<Expense>((a, b) => supabase.from("expenses").select("id,amount,spent_on,category,category_id,due_id,note")
      .gte("spent_on", start).lt("spent_on", end).order("spent_on", { ascending: false }).order("id").range(a, b)),
    listExpenseCategories(supabase),
    listExpenseDues(supabase, month),
    listRecurringExpenses(supabase),
  ]);
  const activeCategories = categories.filter((c) => c.active && c.kind === "general");
  const salaryCategory = categories.find((c) => c.kind === "salary");
  const salaryDues = dues.filter((d) => d.employee_id);
  const recurringDues = dues.filter((d) => d.recurring_id);
  const visibleDues = tab === "salary" ? salaryDues : recurringDues;
  const total = list.reduce((sum, row) => sum + row.amount, 0);
  const salaryPaid = list.filter((e) => e.category_id === salaryCategory?.id || (!e.category_id && e.category === "Oylik maosh")).reduce((sum, row) => sum + row.amount, 0);
  const salaryRemaining = salaryDues.reduce((sum, row) => sum + row.remaining, 0);
  const recurringRemaining = recurringDues.reduce((sum, row) => sum + row.remaining, 0);
  const byCategory = new Map<string, number>();
  for (const expense of list) byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + expense.amount);
  const sortedCategories = [...byCategory].sort((a, b) => b[1] - a[1]);

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div><h1>Xarajatlar</h1><p className="mt-0.5 text-sm text-slate-500">Chiqimlar, xodimlar maoshi va oylik majburiyatlar</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2">
            <input type="hidden" name="tab" value={tab} />
            <input className="input w-auto" type="month" name="month" defaultValue={month} aria-label="Oy" />
            <button className="btn-light">Ko&apos;rsatish</button>
          </form>
          {canAdd && activeCategories.length > 0 && <CreateModal triggerLabel="+ Yangi xarajat" title="Xarajat qo'shish"><ExpenseForm categories={activeCategories} /></CreateModal>}
        </div>
      </header>
      {profile.role === "owner" && (!canSettle || !canManageRecurring) && <div className="flex flex-wrap gap-2">
        {!canSettle && <Upgrade feature="expenses.settle" label="Maosh va avans to‘lash" />}
        {!canManageRecurring && <Upgrade feature="expenses.recurring" label="Doimiy to‘lovlarni sozlash" />}
      </div>}
      <nav aria-label="Xarajat bo'limlari" className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5">
        {tabs.map((t) => <Link key={t.id} href={`/expenses?month=${month}&tab=${t.id}`}
          aria-current={tab === t.id ? "page" : undefined}
          className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${tab === t.id ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"}`}>{t.label}</Link>)}
      </nav>

      {tab === "all" && <>
        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat label="Shu oy jami chiqim" amount={total} tone="indigo" />
          <Stat label="Maoshga berilgan" amount={salaryPaid} tone="emerald" />
          <Stat label="Maosh qoldig'i" amount={salaryRemaining} tone="amber" />
          <Stat label="Doimiy to'lov qoldig'i" amount={recurringRemaining} tone="amber" />
        </section>
        {canAdd && <section className="card grid gap-3 p-4">
          <div className="flex items-center justify-between gap-2"><h2>Tez xarajat qo&apos;shish</h2><Link className="text-xs font-semibold text-indigo-600" href={`/expenses?month=${month}&tab=categories`}>Toifalarni sozlash</Link></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {activeCategories.map((category) => <CreateModal key={category.id} triggerLabel={`+ ${category.name}`} title={category.name}
              buttonClass="flex min-h-12 items-center justify-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700">
              <ExpenseForm categories={activeCategories} selected={category} />
            </CreateModal>)}
            <Link href={`/expenses?month=${month}&tab=salary`} className="flex min-h-12 items-center rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700">{salaryCategory?.name ?? "Oylik maoshlar"} →</Link>
          </div>
          {activeCategories.length === 0 && <p className="text-sm text-slate-500">Yangi xarajat kiritish uchun avval toifa qo&apos;shing.</p>}
        </section>}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <section className="card grid gap-3 p-3 xl:col-span-8">
            <header className="flex items-center justify-between px-2"><h2>Xarajatlar tarixi</h2><span className="text-xs text-slate-500">{list.length} ta yozuv</span></header>
            {list.length > 0 ? <div className="overflow-x-auto"><table className="table min-w-[620px]">
              <thead><tr><th>Sana</th><th>Toifa</th><th>Izoh</th><th className="text-right">Summa</th>{canDelete && <th className="text-right">Amal</th>}</tr></thead>
              <tbody>{list.map((e) => <tr key={e.id}>
                <td className="tabular-nums whitespace-nowrap text-slate-500">{date(e.spent_on)}</td>
                <td><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{e.category}</span></td>
                <td className="max-w-[250px] break-words text-slate-600">{e.note || "—"}</td>
                <td className="whitespace-nowrap text-right font-semibold tabular-nums">{money(e.amount)}</td>
                {canDelete && <td className="text-right"><ActionForm action={deleteExpense.bind(null, e.id)} submit="O'chirish"
                  confirm={e.due_id ? "To'lov bekor qilinsinmi? Qoldiq qayta tiklanadi." : "Xarajat o'chirilsinmi?"}
                  className="inline-block" buttonClass="btn-danger px-2.5 py-1 text-xs" /></td>}
              </tr>)}</tbody>
            </table></div> : <p className="py-8 text-center text-sm text-slate-500">Bu oyda xarajat kiritilmagan.</p>}
          </section>
          <section className="card grid gap-3 p-4 xl:col-span-4">
            <h2>Toifalar bo&apos;yicha</h2>
            {sortedCategories.length ? sortedCategories.map(([name, amount]) => {
              const pct = total ? Math.round(amount / total * 100) : 0;
              return <div key={name} className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2 text-sm"><span className="break-words text-slate-600">{name}</span><b className="whitespace-nowrap text-xs tabular-nums">{money(amount)} ({pct}%)</b></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: pct + "%" }} /></div>
              </div>;
            }) : <p className="text-sm text-slate-500">Hali ma&apos;lumot yo&apos;q.</p>}
          </section>
        </div>
      </>}

      {(tab === "salary" || tab === "recurring") && <>
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label="Hisoblangan" amount={visibleDues.reduce((s, d) => s + d.expected, 0)} tone="indigo" />
          <Stat label="To'langan" amount={visibleDues.reduce((s, d) => s + d.paid, 0)} tone="emerald" />
          <Stat label="Qolgan summa" amount={visibleDues.reduce((s, d) => s + d.remaining, 0)} tone="amber" />
        </section>
        <DueTable dues={visibleDues} kind={tab} canSettle={canSettle} canViewStaff={hasPermission(access, "staff.view")} />
      </>}

      {tab === "recurring" && <section className="card grid gap-4 p-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div><h2>Doimiy to&apos;lovlar sozlamalari</h2><p className="mt-1 text-xs text-slate-500">Har oy takrorlanadigan to&apos;lovlar va ularning muddati.</p></div>
          {canManageRecurring && activeCategories.length > 0 && <CreateModal triggerLabel="+ Doimiy to'lov" title="Yangi doimiy to'lov"><RecurringForm categories={categories} /></CreateModal>}
        </header>
        {plans.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 py-7 text-center text-sm text-slate-500">Hali doimiy to&apos;lov belgilanmagan.</p> : <div className="grid gap-3 md:grid-cols-2">
          {plans.map((plan) => <div key={plan.id} className="grid gap-3 rounded-xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-2"><div><h3 className="font-semibold text-slate-900">{plan.name}</h3><p className="text-xs text-slate-500">{categories.find((c) => c.id === plan.category_id)?.name} · oyning {plan.due_day}-kuni</p></div><span className={`rounded-full px-2 py-1 text-xs font-semibold ${plan.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{plan.active ? "Faol" : "Arxiv"}</span></div>
            <p className="text-xl font-bold tabular-nums">{money(plan.monthly_amount)}</p>
            {canManageRecurring && <div className="flex flex-wrap gap-2">
              <CreateModal triggerLabel="Tahrirlash" title={plan.name} buttonClass="btn-light text-xs"><RecurringForm categories={categories} plan={plan} /></CreateModal>
              <ActionForm action={toggleRecurring.bind(null, plan.id, !plan.active)} submit={plan.active ? "Arxivlash" : "Faollashtirish"}
                confirm={plan.active ? "Keyingi oylar uchun to'lov hisoblanmasinmi? Oldingi hisoblar saqlanadi." : undefined} className="inline" buttonClass="btn-light text-xs" />
            </div>}
          </div>)}
        </div>}
      </section>}

      {tab === "categories" && <CategorySettings categories={categories} canManage={canManageCategories} />}
    </div>
  );
}

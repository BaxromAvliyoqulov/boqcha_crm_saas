import { randomUUID } from "node:crypto";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { MoneyInput } from "@/components/money-input";
import { CustomSelect } from "@/components/custom-select";
import { money, today } from "@/lib/format";
import type { Employee, ExpenseCategory, ExpenseDue, RecurringExpense } from "@/lib/expense-management";
import type { EmployeePosition } from "@/lib/staff";
import { addEmployee, addExpense, addRecurring, adjustDue, payDues, saveEmployee, saveRecurring } from "./actions";

export function ExpenseForm({ categories, selected }: { categories: ExpenseCategory[]; selected?: ExpenseCategory }) {
  return (
    <ActionForm action={addExpense} submit="Xarajatni saqlash" closeOnSuccess className="grid gap-3">
      <input type="hidden" name="request_id" value={randomUUID()} />
      {selected ? <input type="hidden" name="category_id" value={selected.id} /> : (
        <div className="label">Toifa
          <CustomSelect name="category_id" ariaLabel="Toifa" required options={categories.map((c) => ({ value: c.id, label: c.name }))} />
        </div>
      )}
      <label className="label">Summa<MoneyInput name="amount" placeholder="150 000" required /></label>
      <label className="label">Sana<input className="input" name="spent_on" type="date" defaultValue={today()} max={today()} required /></label>
      <label className="label">Izoh<input className="input" name="note" placeholder="Masalan: bozordan mahsulotlar" /></label>
    </ActionForm>
  );
}

export function EmployeeForm({ employee, positions }: { employee?: Employee; positions: EmployeePosition[] }) {
  const options = positions.filter((p) => p.active || p.id === employee?.position_id);
  return (
    <ActionForm action={employee ? saveEmployee.bind(null, employee.id) : addEmployee}
      submit={employee ? "Saqlash" : "Xodimni qo'shish"} className="grid gap-3" closeOnSuccess>
      <label className="label">Ism familiya<input className="input" name="full_name" defaultValue={employee?.full_name} required maxLength={150} /></label>
      <div className="label">Lavozim
        <CustomSelect name="position_id" ariaLabel="Lavozim" defaultValue={employee?.position_id ?? ""} placeholder="Lavozimni tanlang" required
          options={options.map((p) => ({ value: p.id, label: p.name + (p.active ? "" : " (arxiv)") }))} />
      </div>
      <label className="label">Oylik maosh<MoneyInput name="monthly_salary" defaultValue={employee?.monthly_salary} placeholder="0" /></label>
      <label className="label">Maosh berish kuni<input className="input" name="pay_day" type="number" min={1} max={31} defaultValue={employee?.pay_day ?? 1} required /></label>
      {!employee && <label className="label">Boshlanish oyi<input className="input" name="starts_month" type="month" defaultValue={today().slice(0, 7)} min="2000-01" required /></label>}
      {employee && <p className="text-xs text-slate-500">Hisoblangan oylar saqlanadi. Yangi maosh keyingi hisoblanmagan oydan amal qiladi.</p>}
    </ActionForm>
  );
}

export function RecurringForm({ categories, plan }: { categories: ExpenseCategory[]; plan?: RecurringExpense }) {
  const options = categories.filter((c) => c.kind === "general" && (c.active || c.id === plan?.category_id));
  return (
    <ActionForm action={plan ? saveRecurring.bind(null, plan.id) : addRecurring}
      submit={plan ? "Saqlash" : "To'lovni qo'shish"} className="grid gap-3" closeOnSuccess>
      <label className="label">Nomi<input className="input" name="name" defaultValue={plan?.name} placeholder="Internet, bino ijarasi..." required maxLength={150} /></label>
      <div className="label">Toifa<CustomSelect name="category_id" ariaLabel="Toifa" defaultValue={plan?.category_id} options={options.map((c) => ({ value: c.id, label: c.name }))} required /></div>
      <label className="label">Oylik summa<MoneyInput name="monthly_amount" defaultValue={plan?.monthly_amount} required /></label>
      <label className="label">Har oyning to&apos;lov kuni<input className="input" name="due_day" type="number" min={1} max={31} defaultValue={plan?.due_day ?? 1} required /></label>
      {!plan && <label className="label">Boshlanish oyi<input className="input" name="starts_month" type="month" min="2000-01" defaultValue={today().slice(0, 7)} required /></label>}
      {plan && <p className="text-xs text-slate-500">O&apos;zgarishlar keyingi hisoblanmagan oyga qo&apos;llanadi.</p>}
    </ActionForm>
  );
}

export function PayDueModal({ due }: { due: ExpenseDue }) {
  return (
    <CreateModal triggerLabel="To'lash" title={due.label} subtitle={`Qoldiq: ${money(due.remaining)}`} buttonClass="btn px-3 py-1.5 text-xs">
      <ActionForm action={payDues} submit="To'lovni tasdiqlash" closeOnSuccess className="grid gap-3" confirm="Haqiqatan berilgan pul xarajatga yozilsinmi?">
        <input type="hidden" name="due_id" value={due.id} />
        <input type="hidden" name="request_id" value={randomUUID()} />
        <label className="label">Berilgan summa<MoneyInput name="amount" defaultValue={due.remaining} required /></label>
        <label className="label">To&apos;lov sanasi<input className="input" name="spent_on" type="date" defaultValue={today()} max={today()} required /></label>
        <label className="label">Izoh (ixtiyoriy)<input className="input" name="note" placeholder="Avans, naqd..." /></label>
      </ActionForm>
    </CreateModal>
  );
}

export function AdjustDueModal({ due }: { due: ExpenseDue }) {
  return (
    <CreateModal triggerLabel="Summani tahrirlash" title="Joriy oy summasi" subtitle={due.label} buttonClass="btn-light px-3 py-1.5 text-xs">
      <ActionForm action={adjustDue.bind(null, due.id)} submit="Summani saqlash" closeOnSuccess className="grid gap-3">
        <label className="label">Hisoblangan summa<MoneyInput name="amount" defaultValue={due.expected} required /></label>
        <p className="text-xs text-slate-500">Bu faqat tanlangan oyni o&apos;zgartiradi. Berilgan puldan kam kiritib bo&apos;lmaydi.</p>
      </ActionForm>
    </CreateModal>
  );
}

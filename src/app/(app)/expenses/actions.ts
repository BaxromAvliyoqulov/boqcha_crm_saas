"use server";

import { revalidatePath } from "next/cache";
import { dbError, text, type ActionState } from "@/lib/action";
import { requirePermission } from "@/lib/auth";
import { parseAmount, today } from "@/lib/format";

function refreshFinance() {
  for (const path of ["/expenses", "/staff", "/reports", "/"]) revalidatePath(path);
}

function expenseDate(data: FormData) {
  const value = text(data, "spent_on") || today();
  const parsed = new Date(value + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parsed.getTime())
    && parsed.toISOString().slice(0, 10) === value && value <= today() ? value : null;
}

function startMonth(data: FormData) {
  const month = text(data, "starts_month") || today().slice(0, 7);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= "2000-01" ? month + "-01" : null;
}

function dayOfMonth(data: FormData, field: string) {
  const day = Number(text(data, field));
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

function financeError(error: { code?: string; message: string }): ActionState {
  if (error.code === "22023") return { error: "Summa qoldiqdan oshmasligi va sana to'g'ri bo'lishi kerak. Sahifani yangilab tekshiring." };
  if (error.code === "23514") return { error: "Toifa faol bo'lishi va faol doimiy to'lovlarga bog'lanmagan bo'lishi kerak." };
  return dbError(error);
}

export async function addExpense(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.add");
  const expense_amount = parseAmount(text(data, "amount"));
  const selected_category = text(data, "category_id");
  const expense_date = expenseDate(data);
  const expense_request = text(data, "request_id");
  if (!expense_amount || !selected_category || !expense_date || !expense_request) return { error: "Summa, toifa va sanani to'g'ri kiriting." };
  const { error } = await supabase.rpc("add_manual_expense", {
    selected_category, expense_amount, expense_date, expense_note: text(data, "note"), expense_request,
  });
  if (error) return financeError(error);
  refreshFinance();
  return { ok: "Xarajat saqlandi." };
}

export async function deleteExpense(id: string): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.delete");
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) return dbError(error);
  refreshFinance();
  return { ok: "Xarajat o'chirildi." };
}

export async function addCategory(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requirePermission("expenses.categories");
  const name = text(data, "name");
  if (!name || name.length > 80) return { error: "Toifa nomini kiriting (80 belgigacha)." };
  const { error } = await supabase.from("expense_categories").insert({ org_id: profile.org_id, name });
  if (error) return financeError(error);
  refreshFinance();
  return { ok: "Toifa qo'shildi." };
}

export async function saveCategory(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.categories");
  const name = text(data, "name");
  if (!name || name.length > 80) return { error: "Toifa nomini kiriting (80 belgigacha)." };
  const { error } = await supabase.from("expense_categories").update({ name }).eq("id", id);
  if (error) return financeError(error);
  refreshFinance();
  return { ok: "Toifa saqlandi." };
}

export async function toggleCategory(id: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.categories");
  const { error } = await supabase.from("expense_categories").update({ active }).eq("id", id).eq("kind", "general");
  if (error) return financeError(error);
  refreshFinance();
  return { ok: active ? "Toifa faollashtirildi." : "Toifa arxivlandi." };
}

function employeeFields(data: FormData) {
  const full_name = text(data, "full_name");
  const position_id = text(data, "position_id");
  const monthly_salary = parseAmount(text(data, "monthly_salary") || "0");
  const pay_day = dayOfMonth(data, "pay_day");
  if (!full_name || full_name.length > 150 || !position_id || monthly_salary === null || !pay_day) return null;
  return { full_name, position_id, monthly_salary, pay_day };
}

export async function addEmployee(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requirePermission("staff.manage");
  const fields = employeeFields(data);
  const starts_month = startMonth(data);
  if (!fields || !starts_month) return { error: "Xodim, lavozim, maosh va boshlanish oyini tekshiring." };
  const { data: position, error: positionError } = await supabase.from("employee_positions")
    .select("name").eq("id", fields.position_id).eq("active", true).maybeSingle();
  if (positionError) return dbError(positionError);
  if (!position) return { error: "Faol lavozimni tanlang." };
  const { error } = await supabase.from("employees").insert({ ...fields, position: position.name, starts_month, org_id: profile.org_id });
  if (error) return error.code === "23514" ? { error: "Lavozim mavjud emas yoki arxivlangan." } : dbError(error);
  refreshFinance();
  return { ok: "Xodim qo'shildi. Rol va kirish huquqi xodim qatoridan sozlanadi." };
}

export async function saveEmployee(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("staff.manage");
  const fields = employeeFields(data);
  if (!fields) return { error: "Xodim ma'lumotlarini tekshiring." };
  const { data: saved, error } = await supabase.from("employees").update(fields).eq("id", id).select("id").maybeSingle();
  if (error) return error.code === "23514" ? { error: "Lavozim mavjud emas yoki arxivlangan." } : dbError(error);
  if (!saved) return { error: "Xodim topilmadi." };
  refreshFinance();
  revalidatePath("/groups");
  return { ok: "Xodim ma'lumotlari saqlandi." };
}

export async function toggleEmployee(id: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requirePermission("staff.manage");
  const { data: saved, error } = await supabase.from("employees").update({ active }).eq("id", id).select("id").maybeSingle();
  if (error) return dbError(error);
  if (!saved) return { error: "Xodim topilmadi." };
  refreshFinance();
  revalidatePath("/groups");
  return { ok: active ? "Xodim faollashtirildi. Kirish huquqini alohida sozlang." : "Xodim arxivlandi va kirish huquqi o'chirildi." };
}

function recurringFields(data: FormData) {
  const name = text(data, "name");
  const category_id = text(data, "category_id");
  const monthly_amount = parseAmount(text(data, "monthly_amount"));
  const due_day = dayOfMonth(data, "due_day");
  if (!name || name.length > 150 || !category_id || !monthly_amount || !due_day) return null;
  return { name, category_id, monthly_amount, due_day };
}

export async function addRecurring(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requirePermission("expenses.recurring");
  const fields = recurringFields(data);
  const starts_month = startMonth(data);
  if (!fields || !starts_month) return { error: "To'lov nomi, toifasi, summasi va kunini kiriting." };
  const { error } = await supabase.from("recurring_expenses").insert({ ...fields, starts_month, org_id: profile.org_id });
  if (error) return financeError(error);
  refreshFinance();
  return { ok: "Doimiy to'lov qo'shildi." };
}

export async function saveRecurring(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.recurring");
  const fields = recurringFields(data);
  if (!fields) return { error: "To'lov ma'lumotlarini tekshiring." };
  const { error } = await supabase.from("recurring_expenses").update(fields).eq("id", id);
  if (error) return financeError(error);
  refreshFinance();
  return { ok: "Doimiy to'lov saqlandi." };
}

export async function toggleRecurring(id: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.recurring");
  const { error } = await supabase.from("recurring_expenses").update({ active }).eq("id", id);
  if (error) return financeError(error);
  refreshFinance();
  return { ok: active ? "To'lov faollashtirildi." : "To'lov arxivlandi." };
}

export async function payDues(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.settle");
  const due_ids = [...new Set(data.getAll("due_id").map(String))];
  const amountText = text(data, "amount");
  const payment_amount = amountText ? parseAmount(amountText) : null;
  const payment_date = expenseDate(data);
  const payment_request = text(data, "request_id");
  if (!due_ids.length || !payment_date || !payment_request || (amountText && (!payment_amount || due_ids.length !== 1))) {
    return { error: "To'lovlar, summa va sanani tekshiring." };
  }
  const { error } = await supabase.rpc("pay_expense_dues", {
    due_ids, payment_amount, payment_date, payment_note: text(data, "note"), payment_request,
  });
  if (error) return financeError(error);
  refreshFinance();
  return { ok: "To'lov xarajatlarga yozildi." };
}

export async function adjustDue(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("expenses.settle");
  const new_amount = parseAmount(text(data, "amount"));
  if (!new_amount) return { error: "Summani kiriting." };
  const { error } = await supabase.rpc("adjust_expense_due", { due: id, new_amount });
  if (error) return financeError(error);
  refreshFinance();
  return { ok: "Shu oy uchun summa yangilandi." };
}

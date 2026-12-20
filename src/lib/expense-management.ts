import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./data";

export type ExpenseCategory = { id: string; name: string; kind: "general" | "salary"; active: boolean };
export type Employee = {
  id: string; profile_id: string | null; full_name: string; position: string; position_id: string;
  monthly_salary: number; pay_day: number; starts_month: string; active: boolean;
};
export type RecurringExpense = {
  id: string; category_id: string; name: string; monthly_amount: number;
  due_day: number; starts_month: string; active: boolean;
};
export type ExpenseDue = {
  id: string; employee_id: string | null; recurring_id: string | null; category_id: string;
  label: string; category: string; period: string; due_on: string;
  expected: number; paid: number; remaining: number;
};
export type Expense = {
  id: string; amount: number; spent_on: string; category: string;
  category_id: string | null; due_id: string | null; note: string;
};

export const listExpenseCategories = (db: SupabaseClient) =>
  fetchAll<ExpenseCategory>((a, b) => db.from("expense_categories").select("id,name,kind,active").order("name").order("id").range(a, b));

export const listEmployees = (db: SupabaseClient) =>
  fetchAll<Employee>((a, b) => db.from("employees").select("id,profile_id,full_name,position,position_id,monthly_salary,pay_day,starts_month,active")
    .order("active", { ascending: false }).order("full_name").order("id").range(a, b));

export const listRecurringExpenses = (db: SupabaseClient) =>
  fetchAll<RecurringExpense>((a, b) => db.from("recurring_expenses").select("id,category_id,name,monthly_amount,due_day,starts_month,active")
    .order("active", { ascending: false }).order("name").order("id").range(a, b));

export async function listExpenseDues(db: SupabaseClient, month: string) {
  const { error } = await db.rpc("ensure_expense_dues");
  if (error) throw new Error(error.message);
  return fetchAll<ExpenseDue>((a, b) => db.from("expense_due_balances")
    .select("id,employee_id,recurring_id,category_id,label,category,period,due_on,expected,paid,remaining")
    .eq("period", month + "-01").order("due_on").order("label").order("id").range(a, b));
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll, getBalances, listChildren, listGroups } from "./data";
import { monthRange } from "./format";

export async function monthReport(db: SupabaseClient, monthParam?: string) {
  const { month, start, end } = monthRange(monthParam);
  const [children, groups, balances, payments, expenses, attendance] = await Promise.all([
    listChildren(db),
    listGroups(db),
    getBalances(db),
    fetchAll<{ amount: number }>((a, b) =>
      db.from("payments").select("amount").gte("paid_on", start).lt("paid_on", end).order("id").range(a, b)),
    fetchAll<{ amount: number; category: string }>((a, b) =>
      db.from("expenses").select("amount, category").gte("spent_on", start).lt("spent_on", end).order("id").range(a, b)),
    fetchAll<{ child_id: string; date: string }>((a, b) =>
      db.from("attendance").select("child_id, date").gte("date", start).lt("date", end)
        .order("date").order("child_id").range(a, b)),
  ]);

  const sum = (list: { amount: number }[]) => list.reduce((s, r) => s + r.amount, 0);
  const byCategory = new Map<string, number>();
  for (const e of expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
  const attended = new Map<string, number>();
  for (const a of attendance) attended.set(a.child_id, (attended.get(a.child_id) ?? 0) + 1);

  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const rows = children
    .map((c) => ({
      id: c.id,
      name: `${c.last_name} ${c.first_name}`,
      phone: c.phone,
      group: groupName.get(c.group_id) ?? "",
      active: c.status === "active",
      days: attended.get(c.id) ?? 0,
      debt: balances.get(c.id)?.debt ?? 0,
      currentDue: balances.get(c.id)?.current_due ?? 0,
    }))
    // Chiqarilgan bola faqat qarzi yoki shu oyda davomati bo'lsa ko'rinadi.
    .filter((r) => r.active || r.debt > 0 || r.days > 0);

  return {
    month,
    income: sum(payments),
    expense: sum(expenses),
    byCategory: [...byCategory].sort((a, b) => b[1] - a[1]),
    /** Kamida bitta bola kelgan kunlar. */
    studyDays: new Set(attendance.map((a) => a.date)).size,
    rows,
  };
}

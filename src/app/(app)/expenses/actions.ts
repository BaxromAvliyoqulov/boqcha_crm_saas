"use server";

import { revalidatePath } from "next/cache";
import { dbError, text, type ActionState } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { parseAmount, today } from "@/lib/format";

export async function addExpense(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requireOwner();
  const amount = parseAmount(text(data, "amount"));
  const category = text(data, "category");
  const spent_on = text(data, "spent_on") || today();
  if (!amount || !category) return { error: "Summa va turini kiriting." };
  const { error } = await supabase
    .from("expenses")
    .insert({ org_id: profile.org_id, amount, category, spent_on, note: text(data, "note") });
  if (error) return dbError(error);
  revalidatePath("/expenses");
  return { ok: "Xarajat saqlandi." };
}

export async function deleteExpense(id: string): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) return dbError(error);
  revalidatePath("/expenses");
  return null;
}

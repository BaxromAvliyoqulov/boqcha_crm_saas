"use server";

import { revalidatePath } from "next/cache";
import { dbError, text, type ActionState } from "@/lib/action";
import { requirePermission } from "@/lib/auth";

export async function createGroup(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requirePermission("groups.manage");
  const name = text(data, "name");
  if (!name) return { error: "Guruh nomini kiriting." };
  const { error } = await supabase.from("groups").insert({ org_id: profile.org_id, name });
  if (error) return dbError(error);
  revalidatePath("/groups");
  return { ok: "Guruh qo'shildi." };
}

export async function saveGroup(groupId: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("groups.manage");
  const name = text(data, "name");
  if (!name) return { error: "Guruh nomini kiriting." };
  const renamed = await supabase.from("groups").update({ name }).eq("id", groupId);
  if (renamed.error) return dbError(renamed.error);

  const wanted = data.getAll("staff").map(String);
  const current = await supabase.from("group_staff").select("profile_id").eq("group_id", groupId);
  if (current.error) return dbError(current.error);
  const have = current.data.map((r) => r.profile_id as string);
  const add = wanted.filter((id) => !have.includes(id));
  const remove = have.filter((id) => !wanted.includes(id));
  if (add.length) {
    const r = await supabase.from("group_staff").insert(add.map((profile_id) => ({ group_id: groupId, profile_id })));
    if (r.error) return dbError(r.error);
  }
  if (remove.length) {
    const r = await supabase.from("group_staff").delete().eq("group_id", groupId).in("profile_id", remove);
    if (r.error) return dbError(r.error);
  }
  revalidatePath("/groups");
  return { ok: "Saqlandi." };
}

export async function deleteGroup(groupId: string): Promise<ActionState> {
  const { supabase } = await requirePermission("groups.manage");
  const { error } = await supabase.from("groups").delete().eq("id", groupId);
  if (error) return dbError(error);
  revalidatePath("/groups");
  return null;
}

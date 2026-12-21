"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { dbError, text, type ActionState } from "@/lib/action";
import { validPermissions, type GroupScope } from "@/lib/permissions";

function fields(data: FormData) {
  const name = text(data, "name");
  const group_scope = text(data, "group_scope");
  const permissions = [...new Set(data.getAll("permission").map(String))];
  if (!name || name.length > 80 || (group_scope !== "all" && group_scope !== "assigned")) return null;
  if (!validPermissions(permissions, group_scope as GroupScope)) return null;
  return { name, group_scope, permissions };
}

function refreshRoles() {
  revalidatePath("/roles");
  revalidatePath("/staff");
  revalidatePath("/", "layout");
}

export async function addRole(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requireOwner("roles.manage");
  const value = fields(data);
  if (!value) return { error: "Rol nomini, sahifalar va guruhlar ruxsatini tekshiring." };
  const { data: role, error } = await supabase.from("access_roles").insert({ ...value, org_id: profile.org_id }).select("id").single();
  if (error) return dbError(error);
  refreshRoles();
  redirect(`/roles?role=${role.id}`);
}

export async function saveRole(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner("roles.manage");
  const value = fields(data);
  if (!value) return { error: "Rol nomini, sahifalar va guruhlar ruxsatini tekshiring." };
  const { data: role, error } = await supabase.from("access_roles").update(value).eq("id", id).select("id").maybeSingle();
  if (error) return dbError(error);
  if (!role) return { error: "Rol topilmadi." };
  refreshRoles();
  return { ok: "Rol saqlandi. Biriktirilgan xodimlarning ruxsatlari yangilandi." };
}

export async function toggleRole(id: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requireOwner("roles.manage");
  const { data, error } = await supabase.from("access_roles").update({ active }).eq("id", id).is("system_key", null).select("id").maybeSingle();
  if (error?.code === "23514") return { error: "Avval ushbu rol biriktirilgan xodimlarga boshqa rol bering." };
  if (error) return dbError(error);
  if (!data) return { error: "Rol topilmadi yoki boshlang'ich rol arxivlanmaydi." };
  refreshRoles();
  return { ok: active ? "Rol faollashtirildi." : "Rol arxivlandi." };
}

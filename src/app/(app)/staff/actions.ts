"use server";

import { revalidatePath } from "next/cache";
import { dbError, text, type ActionState } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { loginToEmail } from "@/lib/format";
import { createAdmin } from "@/lib/supabase/server";

export async function createTeacher(_: ActionState, data: FormData): Promise<ActionState> {
  const { profile } = await requireOwner();
  const full_name = text(data, "full_name");
  const login = text(data, "login").toLowerCase();
  const password = String(data.get("password") ?? "");
  const email = loginToEmail(login);
  if (!full_name) return { error: "Ism familiyani kiriting." };
  if (!email) return { error: "Login 3-32 ta lotin harfi yoki raqamdan iborat bo'lsin." };
  if (password.length < 8) return { error: "Parol kamida 8 belgi bo'lsin." };

  const admin = createAdmin();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) return { error: "Hisob yaratilmadi. Bu login band bo'lishi mumkin." };
  const { error } = await admin.from("profiles").insert({
    id: created.data.user.id,
    org_id: profile.org_id,
    role: "teacher",
    full_name,
    login,
    can_take_payments: data.get("can_take_payments") === "on",
  });
  if (error) {
    await admin.auth.admin.deleteUser(created.data.user.id);
    return dbError(error);
  }
  revalidatePath("/staff");
  return { ok: "Tarbiyachi qo'shildi." };
}

/** Maxfiy kalit RLS'ni chetlab o'tadi, shuning uchun tegishlilik shu yerda tekshiriladi. */
async function ownTeacher(id: string) {
  const { profile } = await requireOwner();
  const admin = createAdmin();
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("id", id)
    .eq("org_id", profile.org_id)
    .eq("role", "teacher")
    .maybeSingle();
  return data ? admin : null;
}

export async function saveTeacher(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const admin = await ownTeacher(id);
  if (!admin) return { error: "Tarbiyachi topilmadi." };
  const full_name = text(data, "full_name");
  const password = String(data.get("password") ?? "");
  if (!full_name) return { error: "Ism familiyani kiriting." };
  if (password && password.length < 8) return { error: "Parol kamida 8 belgi bo'lsin." };
  const { error } = await admin
    .from("profiles")
    .update({ full_name, can_take_payments: data.get("can_take_payments") === "on" })
    .eq("id", id);
  if (error) return dbError(error);
  if (password) {
    const r = await admin.auth.admin.updateUserById(id, { password });
    if (r.error) return { error: "Parol o'zgartirilmadi." };
  }
  revalidatePath("/staff");
  return { ok: "Saqlandi." };
}

export async function deleteTeacher(id: string): Promise<ActionState> {
  const admin = await ownTeacher(id);
  if (!admin) return { error: "Tarbiyachi topilmadi." };
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return { error: "O'chirilmadi." };
  revalidatePath("/staff");
  return null;
}

"use server";

import { revalidatePath } from "next/cache";
import { requireOwner, requirePermission } from "@/lib/auth";
import { dbError, text, type ActionState } from "@/lib/action";
import { loginToEmail } from "@/lib/format";
import { createAdmin } from "@/lib/supabase/server";

function refreshStaff() {
  for (const path of ["/staff", "/groups", "/expenses", "/reports", "/"]) revalidatePath(path);
}

async function ownEmployee(id: string) {
  const { supabase, profile } = await requireOwner("staff.accounts");
  const { data, error } = await supabase.from("employees").select("id,profile_id,active")
    .eq("id", id).eq("org_id", profile.org_id).maybeSingle();
  return { supabase, profile, employee: data, error };
}

function staffError(error: { code?: string; message: string }): ActionState {
  if (error.code === "23514") return { error: "Xodim faol ekanligini va lavozimini tekshiring." };
  return dbError(error);
}

export async function saveStaffAccess(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile, employee, error: readError } = await ownEmployee(id);
  if (readError) return dbError(readError);
  if (!employee) return { error: "Xodim topilmadi." };
  const role = text(data, "access_role");
  if (!role) return { error: "Tizim rolini tanlang." };
  const enabled = role !== "disabled";
  const accessRole = role === "disabled" ? null : role;
  const groupIds = [...new Set(data.getAll("group_id").map(String))];
  if (enabled && !employee.active) return { error: "Avval xodimni faollashtiring." };

  if (employee.profile_id) {
    const { error } = await supabase.rpc("set_staff_role_access", {
      employee: id, enabled, access_role: accessRole, group_ids: groupIds,
    });
    if (error) return staffError(error);
  } else {
    if (!enabled) return { ok: "Xodim tizimga kirmaydi." };
    const login = text(data, "login").toLowerCase();
    const password = String(data.get("password") ?? "");
    const email = loginToEmail(login);
    if (!email) return { error: "Login 3–32 ta lotin harfi, raqam yoki ._- belgilaridan iborat bo'lsin." };
    if (password.length < 8) return { error: "Parol kamida 8 belgi bo'lsin." };

    const admin = createAdmin();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) return { error: "Hisob yaratilmadi. Login band bo'lishi mumkin." };
    const authUser = created.data.user.id;
    const { error } = await admin.rpc("attach_staff_role_account", {
      organization: profile.org_id, employee: id, auth_user: authUser,
      account_login: login, access_role: accessRole, group_ids: groupIds,
    });
    if (error) {
      // A successful DB transaction with a lost response must not delete a valid login.
      const { data: current, error: checkError } = await admin.from("employees")
        .select("profile_id").eq("id", id).eq("org_id", profile.org_id).maybeSingle();
      if (checkError) return { error: "Hisob holatini tekshirib bo'lmadi. Sahifani yangilang." };
      if (current?.profile_id !== authUser) {
        const cleanup = await admin.auth.admin.deleteUser(authUser);
        if (cleanup.error) return { error: "Kirish hisobi biriktirilmadi. Login holatini tekshirish kerak." };
        return staffError(error);
      }
    }
  }
  refreshStaff();
  return { ok: enabled ? "Rol va kirish huquqlari saqlandi." : "Kirish huquqi o'chirildi." };
}

export async function resetStaffPassword(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { employee, error: readError } = await ownEmployee(id);
  if (readError) return dbError(readError);
  if (!employee?.profile_id) return { error: "Xodimning kirish hisobi topilmadi." };
  const password = String(data.get("password") ?? "");
  if (password.length < 8) return { error: "Parol kamida 8 belgi bo'lsin." };
  const { error } = await createAdmin().auth.admin.updateUserById(employee.profile_id, { password });
  if (error) return { error: "Parol o'zgartirilmadi." };
  return { ok: "Yangi parol saqlandi." };
}

export async function removeStaffAccount(id: string): Promise<ActionState> {
  const { employee, error: readError } = await ownEmployee(id);
  if (readError) return dbError(readError);
  if (!employee?.profile_id) return { error: "Xodimning kirish hisobi topilmadi." };
  const { error } = await createAdmin().auth.admin.deleteUser(employee.profile_id);
  if (error) return { error: "Kirish hisobi o'chirilmadi." };
  refreshStaff();
  return { ok: "Kirish hisobi o'chirildi. Xodim va maosh tarixi saqlandi." };
}

export async function addPosition(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requirePermission("staff.manage");
  const name = text(data, "name");
  if (!name || name.length > 80) return { error: "Lavozim nomini kiriting (80 belgigacha)." };
  const { error } = await supabase.from("employee_positions").insert({ org_id: profile.org_id, name });
  if (error) return staffError(error);
  refreshStaff();
  return { ok: "Lavozim qo'shildi." };
}

export async function renamePosition(id: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("staff.manage");
  const name = text(data, "name");
  if (!name || name.length > 80) return { error: "Lavozim nomini kiriting (80 belgigacha)." };
  const { data: saved, error } = await supabase.from("employee_positions").update({ name }).eq("id", id).select("id").maybeSingle();
  if (error) return staffError(error);
  if (!saved) return { error: "Lavozim topilmadi." };
  refreshStaff();
  return { ok: "Lavozim nomi yangilandi." };
}

export async function togglePosition(id: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requirePermission("staff.manage");
  const { data: saved, error } = await supabase.from("employee_positions").update({ active }).eq("id", id).select("id").maybeSingle();
  if (error) return staffError(error);
  if (!saved) return { error: "Lavozim topilmadi." };
  refreshStaff();
  return { ok: active ? "Lavozim faollashtirildi." : "Lavozim arxivlandi." };
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validPlanFeatures } from "@/lib/plan-features";
import { requirePlatformAdmin } from "@/lib/saas";
import { createAdmin } from "@/lib/supabase/server";
import { text, type ActionState } from "@/lib/action";
import { loginToEmail, today } from "@/lib/format";

function refresh(org?: string) {
  revalidatePath("/super-admin");
  if (org) revalidatePath("/super-admin/" + org);
}

function errorMessage(error: { code?: string; message: string }): ActionState {
  if (error.message === "scheduled") return {error:"Bu tarif yoki bog‘chada reja mavjud. Avval rejani bekor qiling."};
  if (error.message === "stale") return {error:"Ma’lumot o‘zgardi. Sahifani yangilang."};
  if (error.code === "23505") return { error: "Bu nom yoki login allaqachon mavjud." };
  if (error.code === "42501") return { error: "Amal uchun ruxsat yo'q." };
  if (error.code === "23514" || error.code === "22023") return { error: "Tarif, egasi yoki kiritilgan ma'lumotlarni tekshiring." };
  console.error("SaaS operation failed", { code: error.code });
  return { error: "Amalni bajarib bo'lmadi. Qayta urinib ko'ring." };
}

function ownerFields(data: FormData) {
  const name = text(data, "owner_name");
  const login = text(data, "owner_login").toLowerCase();
  const email = loginToEmail(login);
  const password = String(data.get("password") ?? "");
  if (!name || name.length > 100 || !email || password.length < 8 || password.length > 128) return null;
  return { name, login, email, password };
}

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));

export async function createOrganization(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const owner = ownerFields(data), name = text(data, "name"), phone = text(data, "phone");
  const plan = text(data, "plan_id"), status = text(data, "status"), start = text(data, "starts_on");
  if (!owner || !name || name.length > 120 || phone.length > 40 || !plan || !validDate(start) || !["trial", "active"].includes(status)) return { error: "Bog'cha, egasi va obuna ma'lumotlarini to'liq kiriting." };
  const admin = createAdmin();
  const created = await admin.auth.admin.createUser({ email: owner.email, password: owner.password, email_confirm: true });
  if (created.error) return { error: "Login yaratilmadi. Login band yoki parol noto'g'ri bo'lishi mumkin." };
  const user = created.data.user.id;
  const { data: org, error } = await supabase.rpc("saas_create_organization", {
    org_name: name, phone, owner_user: user, owner_name: owner.name, owner_login: owner.login,
    selected_plan: plan, state: status, start_date: start,
  });
  let orgId = org as string | null;
  if (error) {
    // A lost response can follow a committed transaction; verify before undoing the auth account.
    const current = await admin.from("profiles").select("org_id").eq("id", user).maybeSingle();
    if (current.error) return { error: "Natija aniqlanmadi. Bog'chalar ro'yxatini yangilang." };
    if (current.data) orgId = current.data.org_id;
    else {
      const cleanup = await admin.auth.admin.deleteUser(user);
      if (cleanup.error) return { error: "Bog'cha saqlanmadi. Login holatini tekshirish kerak." };
      return errorMessage(error);
    }
  }
  refresh(orgId ?? undefined);
  redirect("/super-admin/" + orgId);
}

export async function addOwner(org: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const owner = ownerFields(data);
  if (!owner) return { error: "Egasi, login va kamida 8 belgili parolni kiriting." };
  const existing = await supabase.from("profiles").select("id").eq("org_id", org).eq("role", "owner").limit(1);
  if (existing.error) return errorMessage(existing.error);
  if (existing.data.length) return { error: "Bog'chaning egasi mavjud." };
  const admin = createAdmin();
  const created = await admin.auth.admin.createUser({ email: owner.email, password: owner.password, email_confirm: true });
  if (created.error) return { error: "Login yaratilmadi. Login band bo'lishi mumkin." };
  const user = created.data.user.id;
  const { error } = await supabase.rpc("saas_add_owner", { organization: org, owner_user: user, owner_name: owner.name, owner_login: owner.login });
  if (error) {
    const current = await admin.from("profiles").select("org_id").eq("id", user).maybeSingle();
    if (current.error) return { error: "Natija aniqlanmadi. Sahifani yangilang." };
    if (!current.data) {
      const cleanup = await admin.auth.admin.deleteUser(user);
      if (cleanup.error) return { error: "Hisob biriktirilmadi. Login holatini tekshirish kerak." };
      return errorMessage(error);
    }
  }
  refresh(org);
  return { ok: "Egasi uchun login yaratildi." };
}

export async function resetOwnerPassword(org: string, user: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const password = String(data.get("password") ?? "");
  if (password.length < 8 || password.length > 128) return { error: "Parol 8–128 belgidan iborat bo'lsin." };
  const { data: owner, error } = await supabase.from("profiles").select("id").eq("id", user).eq("org_id", org).eq("role", "owner").maybeSingle();
  if (error || !owner) return { error: "Egasi topilmadi." };
  const admin = createAdmin();
  const updated = await admin.auth.admin.updateUserById(owner.id, { password });
  if (updated.error) return { error: "Parol yangilanmadi." };
  return { ok: "Egasi paroli yangilandi." };
}

export async function saveOrganization(org: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const name = text(data, "name"), contact_phone = text(data, "phone");
  if (!name || name.length > 120 || contact_phone.length > 40) return { error: "Bog'cha nomini tekshiring." };
  const { data: result, error } = await supabase.from("organizations").update({ name, contact_phone }).eq("id", org).select("id").maybeSingle();
  if (error) return errorMessage(error);
  if (!result) return { error: "Bog'cha topilmadi." };
  refresh(org);
  return { ok: "Bog'cha ma'lumotlari saqlandi." };
}

export async function savePlan(id: string | null, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const name = text(data, "name"), description = text(data, "description");
  const priceText = text(data, "price").replace(/\s/g, "");
  const price = Number(priceText), duration_days = Number(text(data, "duration_days"));
  if (!name || name.length > 80 || description.length > 500 || !/^\d+$/.test(priceText) || !Number.isSafeInteger(price) || price > 999999999999 || !Number.isInteger(duration_days) || duration_days < 1 || duration_days > 3660) return { error: "Tarif nomi, narxi va muddatini tekshiring." };
  const limits = ["max_children", "max_employees", "max_groups"].map((key) => text(data, key));
  if (limits.some((v) => v !== "" && (!/^\d+$/.test(v) || Number(v) > 1000000))) return { error: "Limitlar 0–1 000 000 oralig'ida bo'lishi kerak." };
  const [max_children, max_employees, max_groups] = limits.map((v) => v === "" ? null : Number(v));
  const features = [...new Set(data.getAll("feature").map(String))];
  if (!validPlanFeatures(features)) return { error: "Tarif funksiyalarining ruxsatlarini tekshiring." };
  const values = { name, description, price, duration_days, max_children, max_employees, max_groups, features };
  const result = id ? await supabase.from("saas_plans").update(values).eq("id", id).select("id").maybeSingle()
    : await supabase.from("saas_plans").insert(values).select("id").single();
  if (result.error) return errorMessage(result.error);
  if (!result.data) return { error: "Tarif topilmadi." };
  refresh();
  return { ok: "Tarif saqlandi." };
}

export async function togglePlan(id: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const { data, error } = await supabase.from("saas_plans").update({ active }).eq("id", id).select("id").maybeSingle();
  if (error) return errorMessage(error);
  if (!data) return { error: "Tarif topilmadi." };
  refresh();
  return { ok: active ? "Tarif faollashtirildi." : "Tarif arxivlandi." };
}

export async function dismissUpgrade(id: string, org: string): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const { error } = await supabase.from("saas_upgrade_requests").delete().eq("org_id", org).eq("id", id);
  if (error) return errorMessage(error);
  refresh(org);
  return { ok: "So‘rov yopildi." };
}

export async function saveSubscription(org: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const plan = text(data, "plan_id"), status = text(data, "status"), starts = text(data, "starts_on"), ends = text(data, "ends_on");
  if (!plan || !["trial", "active"].includes(status) || !validDate(starts) || !validDate(ends) || ends < starts) return { error: "Tarif va obuna sanalarini tekshiring." };
  if (starts>today()) return {error:"Kelajak sanasi uchun Rejalashtirish tugmasidan foydalaning."};
  const { error } = await supabase.rpc("saas_set_subscription", { organization: org, selected_plan: plan, state: status, start_date: starts, end_date: ends });
  if (error) return errorMessage(error);
  refresh(org);
  return { ok: "Obuna saqlandi." };
}

export async function renewSubscription(org: string, request: string): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("saas_renew_subscription", { organization: org, request_id: request });
  if (error) return errorMessage(error);
  refresh(org);
  return { ok: "Obuna tarif muddatiga uzaytirildi." };
}

export async function suspendSubscription(org: string, paused: boolean): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("saas_suspend_subscription", { organization: org, paused });
  if (error) return errorMessage(error);
  refresh(org);
  return { ok: paused ? "Kirish to'xtatildi." : "Kirish qayta yoqildi." };
}

export async function book(org: string, key: string, version: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const operation = text(data,"operation");
  const { error } = await supabase.rpc("book_subscription", {
    booking:key, organization:org, tariff:text(data,"plan_id"), amount:Number(data.get("amount")),
    term:Number(data.get("term")), operation, entry_day:text(data,"day"),
    reference_no:text(data,"reference"), memo:text(data,"memo"), version_stamp:version,
  });
  if (error?.code === "23505") return {error:"Bu hujjat avval kiritilgan. To‘lovlar tarixini tekshiring."};
  if (error?.message === "pending") return {error:"Avval mijoz yuborgan chekni ko‘rib chiqing."};
  if (error?.message === "overlap") return {error:"Boshlanishni amaldagi muddatdan keyin belgilang."};
  if (error?.message === "invalid payment") return {error:"To‘lov sanasi, hujjat raqami va obuna holatini tekshiring."};
  if (error) return errorMessage(error);
  revalidatePath("/super-admin","layout");
  return {ok:operation==="schedule" ? "Keyingi obuna rejalashtirildi." : "To‘lov qayd etildi va obuna yangilandi."};
}

export async function cancelBooking(key: string): Promise<ActionState> {
  const {supabase} = await requirePlatformAdmin();
  const {error} = await supabase.rpc("cancel_schedule",{booking:key});
  if (error) return errorMessage(error);
  revalidatePath("/super-admin","layout");
  return {ok:"Reja bekor qilindi. Joriy obuna saqlandi."};
}

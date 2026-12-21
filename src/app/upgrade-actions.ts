"use server";

import { revalidatePath } from "next/cache";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { accountStatus, type Plan } from "@/lib/saas";

// An expired owner can request a renewal without reopening any tenant data.
async function ownerContext() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user || !["tenant", "expired"].includes(await accountStatus(db))) return null;
  const admin = createAdmin();
  const { data } = await admin.from("profiles").select("org_id")
    .eq("id", user.id).eq("role", "owner").eq("access_enabled", true).maybeSingle();
  return data ? { admin, org: data.org_id as string } : null;
}

export async function upgradeChoices() {
  const ctx = await ownerContext();
  if (!ctx) throw new Error("Owner required");
  const { admin, org } = ctx;
  const [plans, pending, current] = await Promise.all([
    admin.from("saas_plans").select("id,name,description,duration_days,price,max_children,max_employees,max_groups,features,active")
      .eq("active", true).gt("price", 0).order("duration_days").order("price").returns<Plan[]>(),
    admin.from("saas_upgrade_requests").select("id,price,duration_days,saas_plans(name)").eq("org_id", org).maybeSingle<{ id: string; price: number; duration_days: number; saas_plans: { name: string } }>(),
    admin.from("saas_subscriptions").select("plan_id").eq("org_id", org).single(),
  ]);
  if (plans.error || pending.error || current.error) throw new Error("Catalog unavailable");
  return { plans: plans.data, pending: pending.data, current: current.data.plan_id as string | null };
}

export async function changeRequest(id: string, price: number, days: number, cancel = false) {
  const ctx = await ownerContext();
  if (!ctx) return "Faqat bog'cha egasi so'rov yubora oladi.";
  const { admin, org } = ctx;
  const requests = admin.from("saas_upgrade_requests");
  if (cancel) {
    const { error } = await requests.delete().eq("org_id", org).eq("id", id);
    if (error) return "So'rovni bekor qilib bo'lmadi.";
  } else {
    const { data } = await admin.from("saas_plans").select("id,price,duration_days")
      .eq("id", id).eq("active", true).gt("price", 0).maybeSingle();
    if (!data || price !== data.price || days !== data.duration_days) return "Tarif o'zgargan. Oynani qayta oching.";
    const { error } = await requests.insert({ org_id: org, plan_id: data.id, price: data.price, duration_days: data.duration_days });
    if (error && error.code !== "23505") return "So'rov saqlanmadi. Qayta urinib ko'ring.";
  }
  revalidatePath("/super-admin");
  return null;
}

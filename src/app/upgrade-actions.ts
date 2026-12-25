"use server";

import { createHash } from "node:crypto";
import { after } from "next/server";
import { issue, picture, publicBilling } from "@/lib/billing";
import { normalizeUzPhone } from "@/lib/format";
import { notifyPayment } from "@/lib/telegram";
import type { Payment } from "@/lib/payment";
import { revalidatePath } from "next/cache";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { accountStatus, type Plan } from "@/lib/saas";

// An expired owner can request a renewal without reopening any tenant data.
async function ownerContext() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user || !["tenant", "expired"].includes(await accountStatus(db))) return null;
  const admin = createAdmin();
  const { data } = await admin.from("profiles").select("org_id,full_name")
    .eq("id", user.id).eq("role", "owner").eq("access_enabled", true).maybeSingle();
  return data ? { admin, org: data.org_id as string, name: data.full_name as string } : null;
}

export async function upgradeChoices() {
  const ctx = await ownerContext();
  if (!ctx) throw new Error("Owner required");
  const { admin, org } = ctx;
  const [plans, pending, current, payments, settings, contact] = await Promise.all([
    admin.from("saas_plans").select("id,name,description,duration_days,price,max_children,max_employees,max_groups,features,active")
      .eq("active", true).gt("price", 0).order("duration_days").order("price").returns<Plan[]>(),
    admin.from("saas_upgrade_requests").select("id,price,duration_days,saas_plans(name)").eq("org_id", org).maybeSingle<{ id: string; price: number; duration_days: number; saas_plans: { name: string } }>(),
    admin.from("saas_subscriptions").select("plan_id").eq("org_id", org).single(),
    admin.from("saas_payments").select("id,plan_name,price,days,state,created_at").eq("org_id",org).order("created_at",{ascending:false}).limit(5).returns<Pick<Payment,"id"|"plan_name"|"price"|"days"|"state"|"created_at">[]>(),
    publicBilling(),
    admin.from("organizations").select("contact_phone").eq("id",org).single(),
  ]);
  if (payments.error || contact.error || plans.error || pending.error || current.error) throw new Error("Catalog unavailable");
  return { settings, payments:payments.data, phone:contact.data.contact_phone as string, plans: plans.data, pending: pending.data, current: current.data.plan_id as string | null };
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
    const settings = await publicBilling();
    if (settings.qr || settings.pay_url) return "To‘lov chekini yuboring.";
    const { data } = await admin.from("saas_plans").select("id,price,duration_days")
      .eq("id", id).eq("active", true).gt("price", 0).maybeSingle();
    if (!data || price !== data.price || days !== data.duration_days) return "Tarif o'zgargan. Oynani qayta oching.";
    const { error } = await requests.insert({ org_id: org, plan_id: data.id, price: data.price, duration_days: data.duration_days });
    if (error && error.code !== "23505") return "So'rov saqlanmadi. Qayta urinib ko'ring.";
  }
  revalidatePath("/super-admin");
  return null;
}

export async function submitPayment(form: FormData) {
  const ctx = await ownerContext();
  if (!ctx) return "Faqat bog‘cha egasi to‘lov yubora oladi.";
  const { admin, org } = ctx;
  const phone = normalizeUzPhone(String(form.get("phone")));
  if (!phone) return "Bog‘lanish uchun telefon raqamingizni kiriting.";
  const [organization, plan, sub, settings] = await Promise.all([
    admin.from("organizations").select("name").eq("id",org).single(),
    admin.from("saas_plans").select("id,name,price,duration_days").eq("id",String(form.get("plan"))).eq("active",true).gt("price",0).maybeSingle(),
    admin.from("saas_subscriptions").select("updated_at").eq("org_id",org).single(),
    publicBilling(),
  ]);
  if (!settings.qr && !settings.pay_url) return "To‘lov rekvizitlari sozlanmagan.";
  const p = plan.data;
  if (!p || String(p.price) !== form.get("price") || String(p.duration_days) !== form.get("days")) return "Tarif o‘zgargan. Oynani qayta oching.";
  if (!organization.data || !sub.data) return issue("order");
  const receipt = await picture(form.get("receipt"));
  if (!receipt) return "Chek uchun 2 MB gacha JPG, PNG yoki WebP rasm yuklang.";
  const {data,error} = await admin.from("saas_payments").insert({
    org_id:org, org_name:organization.data.name, owner_name:ctx.name, phone,
    plan_id:p.id, plan_name:p.name, price:p.price, days:p.duration_days, sub_version:sub.data.updated_at,
    receipt:receipt.toString("base64"), fingerprint:createHash("sha256").update(receipt).digest("hex"),
  }).select("id").single();
  if (error?.code === "23505") return "Chek yuborilgan yoki ochiq to‘lov mavjud. Holatni yangilang.";
  if (error?.message === "scheduled") return "Keyingi tarif rejalashtirilgan. To‘lovdan oldin administrator bilan bog‘laning.";
  if (error) return issue("payment.insert");
  after(async () => {
    try { await notifyPayment(data.id); } catch { issue("payment.notify"); }
  });
  revalidatePath("/super-admin/payments");
  revalidatePath("/plan");
  return null;
}

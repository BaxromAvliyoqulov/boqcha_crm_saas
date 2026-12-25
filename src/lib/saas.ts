import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import { fetchAll } from "./data";
import { today } from "./format";
import type { PlanFeature } from "./plan-features";

export type AccountStatus = "platform" | "tenant" | "denied" | "suspended" | "pending" | "expired";
export type Plan = { id: string; name: string; price: number; duration_days: number; description: string; active: boolean; max_children: number | null; max_employees: number | null; max_groups: number | null; features: PlanFeature[] };
export type Subscription = { org_id: string; plan_id: string | null; status: "trial" | "active"; starts_on: string; ends_on: string | null; price: number; suspended: boolean };
export type Organization = { id: string; name: string; contact_phone: string; created_at: string };
export type Owner = { id: string; org_id: string; login: string; full_name: string; access_enabled: boolean };
export type SubscriptionState = "active" | "trial" | "expired" | "suspended" | "pending";

export async function applyDue(db: SupabaseClient) {
  const {error} = await db.rpc("apply_due_schedules");
  if (error) throw new Error("Obuna rejasini tekshirib bo‘lmadi");
}

export type Schedule = {id:string; org_id:string; plan_id:string; starts_on:string; ends_on:string; price:number};
export const listSchedules = (db:SupabaseClient) => fetchAll<Schedule>((a,b)=>
  db.from("saas_schedule").select("id,org_id,plan_id,starts_on,ends_on,price").eq("state","planned").order("starts_on").order("id").range(a,b));

export async function accountStatus(db: SupabaseClient): Promise<AccountStatus> {
  await applyDue(db);
  const { data, error } = await db.rpc("saas_account_status");
  if (error) throw new Error("Account access could not be checked");
  return data as AccountStatus;
}

export const requirePlatformAdmin = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (typeof id !== "string") redirect("/super-admin-login");
  const { data: admin, error } = await supabase.from("saas_admins").select("id,full_name,login").eq("id", id).maybeSingle<{ id: string; full_name: string; login: string }>();
  if (error) throw new Error("Platform access could not be checked");
  if (!admin) redirect("/");
  await applyDue(supabase);
  return { supabase, admin };
});

export function subscriptionState(subscription: Subscription, day = today()): SubscriptionState {
  if (subscription.suspended) return "suspended";
  if (subscription.starts_on > day) return "pending";
  if (subscription.ends_on && subscription.ends_on < day) return "expired";
  return subscription.status;
}

export const stateLabels: Record<SubscriptionState, string> = {
  active: "Faol", trial: "Sinov", expired: "Muddati tugagan", suspended: "To'xtatilgan", pending: "Kutilmoqda",
};

export const listPlans = (db: SupabaseClient) => fetchAll<Plan>((a, b) =>
  db.from("saas_plans").select("id,name,price,duration_days,description,active,max_children,max_employees,max_groups,features").order("duration_days").order("price").order("name").order("id").range(a, b));
export const listOrganizations = (db: SupabaseClient) => fetchAll<Organization>((a, b) =>
  db.from("organizations").select("id,name,contact_phone,created_at").order("created_at", { ascending: false }).order("id").range(a, b));
export const listOwners = (db: SupabaseClient) => fetchAll<Owner>((a, b) =>
  db.from("profiles").select("id,org_id,login,full_name,access_enabled").eq("role", "owner").order("id").range(a, b));
export const listSubscriptions = (db: SupabaseClient) => fetchAll<Subscription>((a, b) =>
  db.from("saas_subscriptions").select("org_id,plan_id,status,starts_on,ends_on,price,suspended").order("org_id").range(a, b));

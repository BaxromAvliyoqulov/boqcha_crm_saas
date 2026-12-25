import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";
import { accountStatus, applyDue } from "./saas";
import { firstAllowedPath, hasPermission, type AccessContext, type Permission } from "./permissions";
import { ALL_PLAN_FEATURES, hasPlanFeature, type PlanFeature } from "./plan-features";

export type Profile = {
  id: string;
  org_id: string;
  role: "owner" | "teacher";
  full_name: string;
  can_take_payments: boolean;
};

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  if (!userId) redirect("/login");
  await applyDue(supabase);
  const { data: profile } = await supabase.from("profiles")
    .select("id, org_id, role, full_name, can_take_payments").eq("id", userId).single<Profile>();
  if (!profile) {
    const status = await accountStatus(supabase);
    if (status === "platform") redirect("/super-admin");
    if (status === "expired" || status === "suspended" || status === "pending") redirect("/subscription-status");
    redirect("/login?error=access");
  }
  const { data: roleAccess, error } = await supabase.rpc("my_access");
  if (error) throw new Error("Hisob ruxsatlarini tekshirib bo'lmadi");
  if (!roleAccess) redirect("/subscription-status");
  const access: AccessContext = { ...roleAccess, plan_features: roleAccess.plan_features ?? ALL_PLAN_FEATURES };
  return { supabase, profile, access };
});

export async function requireOwner(feature?: PlanFeature) {
  const session = await getSession();
  if (session.profile.role !== "owner" || (feature && !hasPlanFeature(session.access, feature))) redirect(firstAllowedPath(session.access));
  return session;
}

export async function requirePermission(permission: Permission) {
  const session = await getSession();
  if (!hasPermission(session.access, permission)) redirect(firstAllowedPath(session.access));
  return session;
}

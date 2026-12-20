import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";
import { accountStatus } from "./saas";
import { ALL_PERMISSIONS, firstAllowedPath, hasPermission, type AccessContext, type Permission } from "./permissions";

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
  const { data: profile } = await supabase.from("profiles")
    .select("id, org_id, role, full_name, can_take_payments").eq("id", userId).single<Profile>();
  if (!profile) {
    const status = await accountStatus(supabase);
    if (status === "platform") redirect("/super-admin");
    if (status === "expired" || status === "suspended" || status === "pending") redirect("/subscription-status");
    redirect("/login?error=access");
  }
  const access: AccessContext = profile.role === "owner"
    ? { role_name: "Egasi", permissions: ALL_PERMISSIONS, group_scope: "all" }
    : await (async () => {
        const { data: roleAccess, error } = await supabase.rpc("my_access");
        if (error || !roleAccess) return { role_name: "Rol belgilanmagan", permissions: [], group_scope: "assigned" };
        return roleAccess as AccessContext;
      })();
  return { supabase, profile, access };
});

export async function requireOwner() {
  const session = await getSession();
  if (session.profile.role !== "owner") redirect(firstAllowedPath(session.access));
  return session;
}

export async function requirePermission(permission: Permission) {
  const session = await getSession();
  if (!hasPermission(session.access, permission)) redirect(firstAllowedPath(session.access));
  return session;
}

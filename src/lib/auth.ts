import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";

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
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, org_id, role, full_name, can_take_payments")
    .eq("id", userId)
    .single<Profile>();
  // Disabled accounts cannot read even their own profile through RLS.
  if (!profile) redirect("/login?error=access");
  return { supabase, profile };
});

export async function requireOwner() {
  const session = await getSession();
  if (session.profile.role !== "owner") redirect("/attendance");
  return session;
}

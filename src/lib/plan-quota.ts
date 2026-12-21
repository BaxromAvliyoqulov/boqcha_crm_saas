import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanUsage } from "./plan-features";

type Resource = "children" | "groups" | "employees";
export type Quota = PlanUsage[Resource];

export async function resourceQuota(db: SupabaseClient, resource: Resource): Promise<Quota | null> {
  const { data, error } = await db.rpc("my_resource_quota", { resource });
  if (error) throw new Error("Tarif limitini tekshirib bo'lmadi");
  return data as Quota | null;
}

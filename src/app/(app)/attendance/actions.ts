"use server";

import { requirePermission } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plan-features";
import { today } from "@/lib/format";

export async function mark(childId: string, method: "face" | "manual"): Promise<boolean> {
  const { supabase, access } = await requirePermission("attendance.manage");
  if (method === "face" && !hasPlanFeature(access, "attendance.face")) return false;
  const { error } = await supabase.from("attendance").insert({ child_id: childId, method });
  // 23505: bugun allaqachon belgilangan, bu ham muvaffaqiyat.
  return !error || error.code === "23505";
}

export async function unmark(childId: string): Promise<boolean> {
  const { supabase } = await requirePermission("attendance.manage");
  const { error } = await supabase.from("attendance").delete().eq("child_id", childId).eq("date", today());
  return !error;
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./data";

export type EmployeePosition = { id: string; name: string; active: boolean };
export type StaffAccount = { id: string; login: string; access_enabled: boolean; can_take_payments: boolean };
export type StaffGroupLink = { group_id: string; profile_id: string };

export const listEmployeePositions = (db: SupabaseClient) =>
  fetchAll<EmployeePosition>((a, b) => db.from("employee_positions").select("id,name,active").order("name").order("id").range(a, b));

export const listStaffAccounts = (db: SupabaseClient) =>
  fetchAll<StaffAccount>((a, b) => db.from("profiles").select("id,login,access_enabled,can_take_payments").eq("role", "teacher").order("id").range(a, b));

export const listStaffGroupLinks = (db: SupabaseClient) =>
  fetchAll<StaffGroupLink>((a, b) => db.from("group_staff").select("group_id,profile_id").order("group_id").order("profile_id").range(a, b));

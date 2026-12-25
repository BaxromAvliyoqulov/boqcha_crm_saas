import "server-only";
import {today} from "./format";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

/** Supabase bir so'rovda ko'pi bilan 1000 qator qaytaradi; hammasini bo'lib oladi. */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: PostgrestError | null }>,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...(data as T[]));
    if ((data as T[]).length < 1000) return all;
  }
}

export type Child = {
  id: string;
  group_id: string;
  billing_from:string;
  admitted_on:string;
  first_bill:string;
  second_phone:string;
  discount:number;
  opening_credit:number;
  leave_start:string|null;
  leave_end:string|null;
  first_name: string;
  last_name: string;
  phone: string;
  photo_path: string | null;
  monthly_fee: number;
  status: "active" | "left";
  consent_given_at: string | null;
  created_at?: string;
};
export type Balance = { child_id: string; debt: number; current_due: number; advance: number };
export type Group = { id: string; name: string };

export const listGroups = (db: SupabaseClient) =>
  fetchAll<Group>((a, b) => db.from("groups").select("id, name").order("name").range(a, b));

export function admissionDates(c:Child):Child {
  return {...c,admitted_on:c.admitted_on??(c.created_at?today(new Date(c.created_at)):c.billing_from),first_bill:c.first_bill??c.billing_from};
}

export const listChildren = (db: SupabaseClient) =>
  fetchAll<Child>((a, b) =>
    db.from("children").select("*").order("last_name").order("first_name").order("id").range(a, b),
  ).then(rows=>rows.map(admissionDates));

export async function getBalances(db: SupabaseClient, period?:string): Promise<Map<string, Balance>> {
  const { error } = await db.rpc("ensure_charges");
  if (error) throw new Error(error.message);
  const rows = await fetchAll<Balance>((a, b) => (period ? db.rpc("balances_at",{period_start:period}).select("*") : db.from("child_balances").select("*")).order("child_id").range(a, b));
  return new Map(rows.map((r) => [r.child_id, r]));
}

export async function photoUrls(db: SupabaseClient, paths: (string | null)[]): Promise<Map<string, string>> {
  const list = paths.filter((p): p is string => Boolean(p));
  if (!list.length) return new Map();
  const { data } = await db.storage.from("photos").createSignedUrls(list, 3600);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

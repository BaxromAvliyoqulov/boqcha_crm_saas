import { connection } from "next/server";
import { createAdmin } from "@/lib/supabase/server";
import { Contacts } from "./contacts";

export async function Support() {
  await connection();
  const { data } = await createAdmin().from("billing_config").select("phone,username").eq("id",1).maybeSingle();
  return data && <Contacts phone={data.phone} username={data.username} />;
}

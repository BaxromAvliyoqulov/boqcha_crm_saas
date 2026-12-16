"use server";

import { redirect } from "next/navigation";
import { text, type ActionState } from "@/lib/action";
import { loginToEmail } from "@/lib/format";
import { env } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function signIn(_: ActionState, data: FormData): Promise<ActionState> {
  if (!env.url || !env.key) return { error: "Baza sozlanmagan: .env.local faylini to'ldiring." };
  const email = loginToEmail(text(data, "login"));
  const password = String(data.get("password") ?? "");
  if (!email || !password) return { error: "Login va parolni kiriting." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Login yoki parol noto'g'ri." };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

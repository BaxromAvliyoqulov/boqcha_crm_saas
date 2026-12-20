"use server";

import { redirect } from "next/navigation";
import { text, type ActionState } from "@/lib/action";
import { loginToEmail } from "@/lib/format";
import { accountStatus } from "@/lib/saas";
import { createClient } from "@/lib/supabase/server";

export async function signInPlatform(_: ActionState, data: FormData): Promise<ActionState> {
  const login = loginToEmail(text(data, "login"));
  const password = String(data.get("password") ?? "");
  if (!login || !password) return { error: "Login va parolni kiriting." };
  const supabase = await createClient();
  const email = login.replace("@users.boqcha.app", "@platform.boqcha.app");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Login yoki parol noto'g'ri." };
  if (await accountStatus(supabase).catch(() => "denied") !== "platform") {
    await supabase.auth.signOut();
    return { error: "Platforma boshqaruviga kirish huquqi yo'q." };
  }
  redirect("/super-admin");
}

export async function signOutPlatform() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/super-admin-login");
}

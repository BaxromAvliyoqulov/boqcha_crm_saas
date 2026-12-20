// Create a dedicated platform account; existing tenant accounts are never promoted.
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret } = process.env;
if (!url || !secret) throw new Error(".env.local da Supabase URL va secret key kerak.");
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
let muted = false;
const output = new Writable({ write(chunk, encoding, done) { if (!muted) process.stdout.write(chunk, encoding); done(); } });
const rl = createInterface({ input: process.stdin, output, terminal: true });
let password;
let name, login;
try {
  name = (await rl.question("Super admin ismi: ")).trim();
  login = (await rl.question("Yangi login (3–32 belgi): ")).trim().toLowerCase();
  process.stdout.write("Yangi parol (kamida 12 belgi, ekranda ko'rinmaydi): ");
  muted = true;
  password = await rl.question("");
  muted = false;
  process.stdout.write("\n");
} finally {
  rl.close();
}
if (!name || name.length > 100 || !/^[a-z0-9._-]{3,32}$/.test(login) || password.length < 12 || password.length > 128) {
  throw new Error("Ism, login yoki parol formati noto'g'ri.");
}
const result = await db.auth.admin.createUser({ email: login + "@platform.boqcha.app", password, email_confirm: true });
if (result.error) throw new Error("Login yaratilmadi. Yangi login tanlang.");
const user = result.data.user.id;
const saved = await db.from("saas_admins").insert({ id: user, full_name: name, login });
if (saved.error) {
  const existing = await db.from("saas_admins").select("id").eq("id", user).maybeSingle();
  if (existing.error) throw new Error("Super admin hisobi holatini tekshiring.");
  if (!existing.data) {
    const removed = await db.auth.admin.deleteUser(user);
    if (removed.error) throw new Error("Super admin biriktirilmadi. Auth hisobini tekshiring.");
    throw new Error("Super admin yaratilmadi. Migratsiya holatini tekshiring.");
  }
}
console.log("Super admin yaratildi. Login: " + login);

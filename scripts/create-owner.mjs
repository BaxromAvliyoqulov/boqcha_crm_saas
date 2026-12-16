// Birinchi bog'cha va uning egasini yaratadi. Ishlatish: npm run create-owner
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret } = process.env;
if (!url || !secret) throw new Error(".env.local da NEXT_PUBLIC_SUPABASE_URL va SUPABASE_SECRET_KEY kerak");
const db = createClient(url, secret, { auth: { persistSession: false } });

const rl = createInterface({ input: process.stdin, output: process.stdout });
const orgName = (await rl.question("Bog'cha nomi: ")).trim();
const fullName = (await rl.question("Egasining ismi: ")).trim();
const login = (await rl.question("Login (lotin harflari, raqam): ")).trim().toLowerCase();
const password = await rl.question("Parol (kamida 8 belgi): ");
rl.close();
if (!orgName || !fullName || !/^[a-z0-9._-]{3,32}$/.test(login) || password.length < 8) {
  throw new Error("Ma'lumotlar noto'g'ri");
}

const check = ({ data, error }) => {
  if (error) throw error;
  return data;
};
const org = check(await db.from("organizations").insert({ name: orgName }).select("id").single());
try {
  const { user } = check(
    await db.auth.admin.createUser({ email: `${login}@users.boqcha.app`, password, email_confirm: true }),
  );
  check(await db.from("profiles").insert({ id: user.id, org_id: org.id, role: "owner", full_name: fullName, login }));
} catch (e) {
  await db.from("organizations").delete().eq("id", org.id);
  throw e;
}
console.log(`Tayyor. Login: ${login}`);

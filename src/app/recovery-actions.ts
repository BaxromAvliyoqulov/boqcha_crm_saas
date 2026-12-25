"use server";

import { createHash, randomBytes } from "node:crypto";
import { createClient as authClient } from "@supabase/supabase-js";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { env } from "@/lib/supabase/env";
import { requireOwner } from "@/lib/auth";
import { requirePlatformAdmin } from "@/lib/saas";
import { loginToEmail } from "@/lib/format";
import { text } from "@/lib/action";

type Result = { error?:string; code?:string; success?:boolean };
const invalid = {error:"Login yoki kod noto‘g‘ri, ishlatilgan yoki muddati tugagan."};

function digest(email:string,code:string) {
  return createHash("sha256").update(email+"|"+code).digest("hex");
}

// Recheck the current user's password without replacing the browser session.
async function verifyCurrent(password:string) {
  const db = await createClient();
  const {data:{user}} = await db.auth.getUser();
  if (!user?.email || !password || password.length>128) return null;
  const isolated = authClient(env.url,env.key,{auth:{persistSession:false,autoRefreshToken:false}});
  const result = await isolated.auth.signInWithPassword({email:user.email,password});
  if (result.error || result.data.user.id !== user.id) return null;
  await isolated.auth.signOut({scope:"local"});
  return user.id;
}

export async function verifyPinFallback(password:string) {
  return await verifyCurrent(password);
}

export async function issueRecovery(target:"self"|"employee"|"owner", id:string, _:Result, form:FormData): Promise<Result> {
  const db = createAdmin();
  let userId:string | undefined;
  if (target==="self") {
    const current = await verifyCurrent(String(form.get("password") ?? ""));
    if (!current) return {error:"Joriy parolni tekshiring."};
    userId = current;
  } else if (target==="employee") {
    const {profile} = await requireOwner("staff.accounts");
    const {data} = await db.from("profiles").select("id").eq("org_id",profile.org_id).eq("role","teacher").eq("id",id).eq("access_enabled",true).maybeSingle();
    userId = data?.id;
  } else if (target==="owner") {
    await requirePlatformAdmin();
    const {data} = await db.from("profiles").select("id").eq("role","owner").eq("id",id).eq("access_enabled",true).maybeSingle();
    userId = data?.id;
  }
  if (!userId) return {error:"Hisob topilmadi yoki kirish o‘chirilgan."};
  const {data:{user}} = await db.auth.admin.getUserById(userId);
  if (!user?.email) return {error:"Hisobni tekshirib bo‘lmadi."};
  const code = randomBytes(16).toString("hex");
  const lifetime = target==="self" ? 90*86400 : 900;
  const {error} = await db.from("account_recovery").upsert({user_id:user.id,digest:digest(user.email.toLowerCase(),code),expires_at:new Date(Date.now()+lifetime*1000).toISOString()});
  if (error) return {error:"Kod saqlanmadi. Qayta urinib ko‘ring."};
  return {code:code.match(/.{4}/g)!.join("-")};
}

export async function recover(platform:boolean,_:Result,form:FormData):Promise<Result> {
  const login = loginToEmail(text(form,"login"));
  const code = text(form,"code").replace(/[\s-]/g,"").toLowerCase();
  const password = String(form.get("password")??"");
  if (password.length<8 || password.length>128) return {error:"Parol 8–128 belgidan iborat bo‘lsin."};
  if (password!==form.get("confirm")) return {error:"Parollar mos kelmadi."};
  if (!login || !/^[0-9a-f]{32}$/.test(code)) return invalid;
  const email = platform ? login.replace("@users.boqcha.app","@platform.boqcha.app") : login;
  const db = createAdmin();
  // Atomic delete lets only one concurrent request redeem a code.
  const {data,error} = await db.from("account_recovery").delete().eq("digest",digest(email,code))
    .gt("expires_at",new Date().toISOString()).select("user_id").maybeSingle();
  if (error) return {error:"Tiklash xizmati vaqtincha ishlamayapti."};
  if (!data) return invalid;
  const {data:{user}} = await db.auth.admin.getUserById(data.user_id);
  if (user?.email?.toLowerCase() !== email) return invalid;
  const result = await db.auth.admin.updateUserById(user.id,{password});
  if (result.error) return {error:"Parol o‘zgarmadi. Yangi kod oling va boshqa parol tanlang."};
  return {success:true};
}

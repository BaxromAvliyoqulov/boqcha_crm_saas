"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/saas";
import { createAdmin } from "@/lib/supabase/server";
import { type ActionState, text } from "@/lib/action";
import { telegram } from "@/lib/telegram";

async function owner() {
  const {admin} = await requirePlatformAdmin();
  const db = createAdmin();
  const {data} = await db.from("billing_config").select("bot_token,admin_id,chat_id").eq("id",1).single();
  if (!data?.bot_token || !data.chat_id || data.admin_id !== admin.id) return null;
  return {db,id:admin.id,token:data.bot_token as string,chat:data.chat_id as string};
}

export async function refreshHelpers():Promise<ActionState> {
  await requirePlatformAdmin();
  revalidatePath("/super-admin/bot");
  return {ok:"Holat yangilandi."};
}

export async function invite(_: ActionState, form:FormData):Promise<ActionState> {
  const ctx = await owner();
  const label = text(form,"label");
  if (!ctx || !label || label.length>60) return {error:"Ism va bot ulanishini tekshiring."};
  const {error} = await ctx.db.from("bot_helpers").insert({owner_id:ctx.id,label,
    invite:"help_"+randomBytes(16).toString("hex"),expires_at:new Date(Date.now()+900000).toISOString()});
  if (error) return {error:"Taklif yaratilmadi."};
  revalidatePath("/super-admin/bot");
  return {ok:"Taklif 15 daqiqaga yaratildi."};
}

export async function changeHelper(id:string, mode:"enable"|"pause"|"remove"):Promise<ActionState> {
  const ctx = await owner();
  if (!ctx || !["enable","pause","remove"].includes(mode)) return {error:"Ruxsat yo‘q."};
  const table = ctx.db.from("bot_helpers");
  const mutation = mode==="remove" ? table.delete() : table.update({enabled:mode==="enable"}).not("chat_id","is",null).neq("chat_id",ctx.chat);
  const {error} = await mutation.eq("id",id).eq("owner_id",ctx.id).select("id").single();
  revalidatePath("/super-admin/bot");
  return error ? {error:"Holat o‘zgardi. Sahifani yangilang."} : {ok:"Sozlamalar saqlandi."};
}

export async function testBot():Promise<ActionState> {
  const ctx = await owner();
  if (!ctx) return {error:"Avval botni ulang."};
  const sent = await telegram(ctx.token,"sendMessage",{chat_id:ctx.chat, text:"✅ Bog‘cha CRM · Sinov xabari. Asosiy chat ulangan.",protect_content:true});
  return sent ? {ok:"Telegram sinov xabarini qabul qildi."} : {error:"Xabar yuborilmadi. Botni blokdan chiqaring yoki qayta ulang."};
}

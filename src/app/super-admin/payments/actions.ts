"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/saas";
import { createAdmin } from "@/lib/supabase/server";
import { normalizeUzPhone } from "@/lib/format";
import { text, type ActionState } from "@/lib/action";
import { decide, issue, picture } from "@/lib/billing";
import { notifyPayment, telegram } from "@/lib/telegram";
import { states } from "@/lib/payment";

function refresh() {
  revalidatePath("/super-admin/payments");
  revalidatePath("/super-admin");
  revalidatePath("/login");
  revalidatePath("/super-admin/bot");
}

export async function review(id:string, approve:boolean):Promise<ActionState> {
  const {admin} = await requirePlatformAdmin();
  const state = await decide(id,admin.id,approve,"panel");
  refresh();
  if (state === "conflict") return {error:"Tarif yoki obuna o‘zgargan. Mijoz bilan kelishing."};
  if ((state === "approved") !== approve) return {error:"Avvalgi qaror saqlandi. " + states[state]};
  return {ok:states[state]};
}

export async function resend(id:string):Promise<ActionState> {
  await requirePlatformAdmin();
  const sent = await notifyPayment(id);
  refresh();
  return sent ? {ok:"Telegramga yuborildi."} : {error:"Xabar yuborilmadi. Bot sozlamalarini tekshiring."};
}

export async function configure(_:ActionState, form:FormData):Promise<ActionState> {
  await requirePlatformAdmin();
  const phone = normalizeUzPhone(text(form,"phone")), username = text(form,"username").replace(/^@/,"");
  const pay_url = text(form,"url");
  if (!phone && text(form,"phone")) return {error:"Telefon raqamini tekshiring."};
  if (username && !/^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(username)) return {error:"Telegram manzilini tekshiring."};
  if (!phone && !username) return {error:"Aloqa uchun telefon yoki Telegram manzilini kiriting."};
  if (pay_url && (!URL.canParse(pay_url) || new URL(pay_url).protocol !== "https:" || pay_url.length>1500)) return {error:"HTTPS to‘lov havolasini kiriting."};
  const file = form.get("qr");
  let qr = form.has("clear") ? "" : undefined;
  if (file instanceof File && file.size) {
    const image = await picture(file);
    if (!image) return {error:"QR uchun 2 MB gacha JPG, PNG yoki WebP yuklang."};
    qr = image.toString("base64");
  }
  const {error} = await createAdmin().from("billing_config").update({phone:phone ?? "", username, pay_url, qr}).eq("id",1);
  if (error) return {error:issue("settings.update")};
  refresh();
  return {ok:"Aloqa va to‘lov sozlamalari saqlandi."};
}

export async function connect(code:string, _:ActionState, form:FormData):Promise<ActionState> {
  const {admin} = await requirePlatformAdmin();
  const token = text(form,"token");
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (!host || process.env.VERCEL_ENV !== "production") return {error:"Botni production saytdan ulang."};
  if (!/^\d{5,15}:[a-zA-Z0-9_-]{30,70}$/.test(token)) return {error:"Bot tokenini tekshiring."};
  const db = createAdmin();
  const {data: existing,error: readError} = await db.from("billing_config").select("bot_token,secret").eq("id",1).single();
  if (readError) return {error:issue("bot.config")};
  if (existing.bot_token) return {error:"Avval eski botni uzing."};

  const url = "https://" + host + "/api/telegram";
  const hook = await telegram(token,"getWebhookInfo",{});
  if (!hook || (hook.url && hook.url !== url)) return {error:"Botni tekshiring. Boshqa xizmatga ulangan botni ishlatmang."};
  if (!/^\/start [a-f0-9]{24}$/.test(code)) return {error:"Sahifani yangilang."};
  const updates = await telegram(token,"getUpdates",{allowed_updates:["message"],limit:100});
  type Message = {message?:{text:string;date:number;chat:{type:string;id:number};from:{id:number}}};
  const match = Array.isArray(updates) && updates.find((u:Message)=>u.message?.text===code && u.message.date>Date.now()/1000-600 && u.message.chat.type==="private" && u.message.chat.id===u.message.from.id);
  if (!match) return {error:"Buyruq topilmadi. Shaxsiy chatda botingizga ko‘rsatilgan buyruqni yuboring."};
  const chat = String(match.message.chat.id);
  const secret = existing.secret ?? randomBytes(32).toString("hex");
  if (!await telegram(token,"setWebhook",{url,secret_token:secret,allowed_updates:["callback_query","message"]})) return {error:"Telegram webhook ulanmagan."};
  const {error} = await db.from("billing_config").update({bot_token:token,secret,chat_id:chat,admin_id:admin.id}).eq("id",1).is("bot_token",null).select("id").single();
  if (error) return {error:issue("bot.save")};
  refresh();
  return {ok:"Telegram bot ulandi."};
}

export async function disconnect():Promise<ActionState> {
  const {admin} = await requirePlatformAdmin();
  const db = createAdmin();
  const {data} = await db.from("billing_config").select("bot_token").eq("id",1).eq("admin_id",admin.id).single();
  if (!data?.bot_token) return {error:"Faqat bot egasi ulanishni uzishi mumkin."};
  const {error} = await db.from("billing_config").update({bot_token:null,secret:null,chat_id:null,admin_id:null}).eq("id",1).eq("admin_id",admin.id).select("id").single();
  if (error) return {error:issue("bot.disconnect")};
  refresh();
  if (data?.bot_token && !await telegram(data.bot_token,"deleteWebhook",{})) return {error:"Kirish yopildi. Telegramda webhookni tekshiring."};
  return {ok:"Bot uzildi."};
}

import "server-only";
import { createAdmin } from "./supabase/server";
import { money } from "./format";
import { caption, reference, type Payment } from "./payment";
import { issue } from "./billing";

export async function telegram(token: string, method: string, body: FormData | Record<string, unknown>) {
  try {
    const multipart = body instanceof FormData;
    const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
      method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(9000),
      headers: multipart ? undefined : { "Content-Type":"application/json" },
      body: multipart ? body : JSON.stringify(body),
    });
    const result = await response.json();
    if (response.ok && result.ok) return result.result;
  } catch { /* Never expose the Bot API URL in error logs. */ }
  issue("telegram." + method);
  return null;
}

export async function notifyPayment(id: string) {
  const db = createAdmin();
  const { data: cfg } = await db.from("billing_config").select("bot_token,chat_id,admin_id").eq("id",1).single();
  if (!cfg?.bot_token || !cfg.chat_id || !cfg.admin_id) return false;
  const { data: admin } = await db.from("saas_admins").select("id").eq("id", cfg.admin_id).eq("active",true).maybeSingle();
  if (!admin) return false;
  const { data: p } = await db.from("saas_payments").select("*").eq("id",id).eq("state","pending").maybeSingle<Payment & {receipt:string}>();
  if (!p || p.notified) return false;
  const form = new FormData();
  form.set("chat_id",cfg.chat_id);
  form.set("protect_content","true");
  form.set("caption",caption(p));
  form.set("document",new Blob([new Uint8Array(Buffer.from(p.receipt,"base64"))],{type:"image/jpeg"}),"chek.jpg");
  form.set("reply_markup",JSON.stringify({ inline_keyboard:[[
    { text:"✅ Tasdiqlash", callback_data:"yes:" + id },
    { text:"❌ Rad etish", callback_data:"no:" + id },
  ]] }));
  if (!await telegram(cfg.bot_token,"sendDocument",form)) return false;
  const { error } = await db.from("saas_payments").update({notified:true}).eq("id",id);
  if (error) issue("delivery");
  // Missing helper settings or a failed secondary send must not replay the owner's receipt.
  const {data: helpers,error: readError} = await db.from("bot_helpers").select("chat_id")
    .eq("owner_id",cfg.admin_id).eq("enabled",true).neq("chat_id",cfg.chat_id);
  if (readError) issue("helpers.read");
  await Promise.all((helpers ?? []).map(h=>telegram(cfg.bot_token,"sendMessage",{
    chat_id:h.chat_id, protect_content:true,
    text:["🔔 Yangi to‘lov "+reference(p.id),p.plan_name+" · "+p.days+" kun",money(p.price),"Tasdiqlash asosiy administratorda."].join("\n"),
  })));
  return !error;
}

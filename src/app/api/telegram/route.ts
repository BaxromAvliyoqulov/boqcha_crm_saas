import { helperRequest } from "@/lib/bot-helper";
import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAdmin } from "@/lib/supabase/server";
import { decide, issue } from "@/lib/billing";
import { parseDecision, reference, states } from "@/lib/payment";
import { telegram } from "@/lib/telegram";

export async function POST(request: Request) {
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || !/^[a-f0-9]{64}$/.test(secret)) return new Response(null,{status:403});
  const {data: cfg,error} = await createAdmin().from("billing_config").select("bot_token,secret,chat_id,admin_id").eq("id",1).single();
  if (error) return new Response(null,{status:503});
  if (!cfg?.secret || !cfg.admin_id || !timingSafeEqual(Buffer.from(secret),Buffer.from(cfg.secret))) return new Response(null,{status:403});
  const update = await request.json().catch(() => null);
  const helper = helperRequest(update?.message,cfg.chat_id);
  if (helper) {
    // Claiming a code never enables delivery. The owner must verify the account.
    const {error: claimError} = await createAdmin().from("bot_helpers")
      .update({chat_id:helper.chat,account:helper.account,invite:null,enabled:false})
      .eq("owner_id",cfg.admin_id).eq("invite",helper.code).is("chat_id",null).gt("expires_at",new Date().toISOString());
    if (claimError && claimError.code !== "23505") return new Response(null,{status:503});
    revalidatePath("/super-admin/bot");
    return Response.json({ok:true});
  }
  const q = update?.callback_query;
  if (!q) return Response.json({ok:true});
  const item = parseDecision(q,cfg.chat_id);
  if (!item) return new Response(null,{status:403});
  try {
    const state = await decide(item.id,cfg.admin_id,item.approve,"telegram");
    const text = state === "conflict" ? "Obuna yoki tarif o‘zgardi. Paneldan tekshiring." : reference(item.id) + " · " + states[state];
    await telegram(cfg.bot_token,"answerCallbackQuery",{callback_query_id:q.id,text,show_alert:true});
    if (state !== "conflict") {
      await telegram(cfg.bot_token,"editMessageCaption",{chat_id:cfg.chat_id,message_id:q.message.message_id,
        caption:(q.message.caption ?? "").slice(0,750) + "\n\n" + text,reply_markup:{inline_keyboard:[]}});
      revalidatePath("/super-admin/payments");
      revalidatePath("/plan");
    }
    return Response.json({ok:true});
  } catch {
    return Response.json({error:issue("webhook")},{status:503});
  }
}

import Link from "next/link";
import { randomBytes } from "node:crypto";
import { requirePlatformAdmin } from "@/lib/saas";
import { createAdmin } from "@/lib/supabase/server";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { connect, disconnect } from "../payments/actions";
import { invite, changeHelper, testBot, refreshHelpers } from "./actions";
import { time } from "@/lib/format";

type Helper = {id:string;label:string;chat_id:string|null;account:string|null;enabled:boolean;invite:string|null;expires_at:string};

export default async function BotPage() {
  const {admin} = await requirePlatformAdmin();
  const db = createAdmin();
  const {data:cfg,error} = await db.from("billing_config").select("admin_id,chat_id").eq("id",1).single();
  if (error) throw new Error("Bot holatini tekshirib bo‘lmadi");
  const paired = !!cfg.chat_id && !!cfg.admin_id;
  if (paired && cfg.admin_id !== admin.id) return <section className="card p-5">Ulangan botni faqat uni ulagan administrator boshqaradi.</section>;
  const {data:helpers,error:loadError} = await db.from("bot_helpers").select("id,label,enabled,account,chat_id,invite,expires_at").eq("owner_id",admin.id).order("created_at",{ascending:false}).returns<Helper[]>();
  if (loadError) throw new Error("Yordamchilar yuklanmadi");
  const count = helpers.filter(h=>h.enabled).length;
  const now = new Date().toISOString();
  const code = "/start " + randomBytes(12).toString("hex");
  return <>
    <header className="flex flex-wrap items-center justify-between gap-4"><div><h1>Bot adminlari</h1><p className="mt-1 text-sm text-slate-500">Telegram orqali to‘lov xabarlari va tasdiqlash</p></div>
      <Link href="/super-admin/payments" className="btn-light">To‘lovlarga qaytish</Link>
    </header>
    <section className="grid gap-5 rounded-3xl bg-slate-950 p-4 sm:p-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3"><div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-indigo-200">Asosiy administrator</p>
        <h2 className="text-xl font-bold text-white">{admin.full_name}</h2>
        {paired && <p className="mt-2 text-sm text-slate-300">Shaxsiy chat · •••• {cfg.chat_id.slice(-4)}</p>}
      </div><span className="rounded-full bg-white/10 px-3 py-1 text-sm">{paired ? "● Ulangan" : "Ulanmagan"}</span></div>
      <p className="text-sm text-slate-200">{paired ? count ? "Siz va "+count+" ta yordamchi xabar oladi." : "Xabarlar faqat sizga keladi." : "Cheklarni Telegramda qabul qilish uchun botni ulang."} Telegramda faqat asosiy administrator tasdiqlaydi yoki rad etadi.</p>
      {paired && <div className="actions flex flex-wrap gap-2">
        <ActionForm action={testBot} className="inline" submit="Menga sinov xabari yuborish"/>
        <CreateModal triggerLabel="Botni uzish" title="Botni uzish" buttonClass="btn-light">
          <ActionForm action={disconnect} className="grid gap-4 text-slate-800" submit="Ulanishni uzish"><p>Yordamchilar va takliflar o‘chiriladi. To‘lovlar tarixi saqlanadi.</p></ActionForm>
        </CreateModal>
      </div>}
    </section>
    {!paired ? <ActionForm action={connect.bind(null,code)} submit="Botni ulash" className="card grid gap-4 p-5">
      <h2>Botni ulash</h2>
      <p>1. <a className="text-indigo-700" href="https://t.me/BotFather" target="_blank" rel="noreferrer">@BotFather</a> orqali alohida bot yarating.</p>
      <p>2. O‘z shaxsiy hisobingizdan yangi botga quyidagi buyruqni yuboring. 10 daqiqa ichida tokenni kiriting.</p>
      <code className="select-all break-all rounded-xl bg-indigo-50 p-3">{code}</code>
      <label className="label">3. BotFather tokeni<input name="token" type="password" autoComplete="off" className="input" required/></label>
    </ActionForm> : <section className="card grid gap-4 p-5">
      <header className="flex flex-wrap items-center justify-between gap-3"><h2>Yordamchilar · {count} faol</h2>
        <CreateModal triggerLabel="+ Yordamchi qo‘shish" title="Yangi taklif">
          <ActionForm action={invite} closeOnSuccess submit="Taklif yaratish" className="grid gap-4"><label className="label">Yordamchi ismi<input name="label" className="input" required maxLength={60}/></label>
            <p className="text-sm">Buyruqni yordamchiga shaxsiy xabarda bering. U botga yuborgach, bu sahifani yangilang va hisobini tekshiring.</p>
          </ActionForm>
        </CreateModal></header>
      <p className="text-sm text-slate-600">Yordamchi faqat to‘lov raqami, tarif, summa va muddatni oladi. Chek, telefon raqami va tasdiqlash tugmalari unga yuborilmaydi.</p>
      {!helpers.length && <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm">Hali yordamchi qo‘shilmagan.</p>}
      {helpers.map(h=><div key={h.id} className="grid gap-3 rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><strong>{h.label}</strong>
          <span className={"rounded-full px-3 py-1 text-xs font-semibold "+(h.enabled?"bg-emerald-50 text-emerald-800":"bg-slate-100 text-slate-700")}>{h.enabled?"Faol":h.chat_id?"Xabarlar o‘chiq":h.expires_at<now?"Taklif eskirgan":"Ulanish kutilmoqda"}</span></div>
        {h.chat_id ? <p>{h.account} · Telegram ID {h.chat_id}</p> : h.invite && h.expires_at>now && <>
          <code className="select-all break-all rounded-xl bg-indigo-50 p-3">/start {h.invite}</code>
          <p className="text-sm">Yordamchi soat {time(h.expires_at)} gacha buyruqni botga yuborsin. Keyin sahifani yangilang.</p>
        </>}
        <div className="flex flex-wrap gap-2">
          {h.chat_id && <ActionForm className="inline" action={changeHelper.bind(null,h.id,h.enabled?"pause":"enable")} submit={h.enabled?"To‘xtatish":"Xabarlarni yoqish"} confirm={h.enabled?undefined:"Hisobni tekshirdingizmi? Yangi to‘lov xabarlari shu odamga ham boradi."}/>}
          <ActionForm className="inline" buttonClass="btn-light" action={changeHelper.bind(null,h.id,"remove")} submit="Olib tashlash" confirm="Yordamchi va taklif olib tashlansinmi?"/>
          {!h.chat_id && <ActionForm className="inline" buttonClass="btn-light" action={refreshHelpers} submit="Holatni yangilash"/>}
        </div>
      </div>)}
    </section>}
  </>;
}

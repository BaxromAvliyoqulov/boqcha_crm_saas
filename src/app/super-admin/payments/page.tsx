import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { PhoneInput } from "@/components/phone-input";
import { requirePlatformAdmin } from "@/lib/saas";
import { createAdmin } from "@/lib/supabase/server";
import { money, date, today, time } from "@/lib/format";
import { reference, states, type Payment } from "@/lib/payment";
import { fetchAll } from "@/lib/data";
import { configure, resend, review } from "./actions";

const channels: Record<string,string> = {cash:"Naqd",card:"Karta",transfer:"Bank o‘tkazmasi",telegram:"Telegram",panel:"Panel"};

export default async function Payments({searchParams}:PageProps<"/super-admin/payments">) {
  await requirePlatformAdmin();
  const db = createAdmin();
  const params = await searchParams;
  const filter = typeof params.state==="string" && Object.hasOwn(states,params.state) ? params.state : "";
  const channel = typeof params.channel==="string" && Object.hasOwn(channels,params.channel) ? params.channel : "";
  const query = typeof params.q==="string" ? params.q.trim().toLowerCase() : "";
  const [settings,rows,subscriptions] = await Promise.all([
    db.from("billing_config").select("phone,username,qr,pay_url,admin_id").eq("id",1).single(),
    fetchAll<Payment>((a,b)=>db.from("saas_payments").select("id,org_id,org_name,owner_name,phone,price,days,plan_name,state,created_at,decided_at,channel,notified,paid_on,payment_ref,manual_note").order("created_at",{ascending:false}).order("id").range(a,b)),
    db.from("saas_subscriptions").select("org_id",{head:true,count:"exact"}).eq("status","active").eq("suspended",false).gt("price",0).lte("starts_on",today()).gte("ends_on",today()),
  ]);
  if (settings.error || subscriptions.error) throw Error("To‘lovlar yuklanmadi");
  const config = settings.data, paired = !!config.admin_id;
  const pending = rows.filter(r=>r.state==="pending");
  const monthly = rows.filter(r=>r.state==="approved" && (r.paid_on ?? (r.decided_at ? today(new Date(r.decided_at)) : "")).slice(0,7)===today().slice(0,7));
  const org = typeof params.org==="string" ? params.org : "";
  const month = typeof params.month==="string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : "";
  const filtered = rows.filter(r=>(!org || r.org_id===org) && (!month || (r.paid_on ?? today(new Date(r.decided_at ?? r.created_at))).startsWith(month)) && (!channel || r.channel===channel) && (!filter || r.state===filter) && (!query || [r.payment_ref,reference(r.id),r.org_name,r.plan_name,r.owner_name,r.phone,r.phone.replaceAll(" ","")].join(" ").toLowerCase().includes(query)));
  const page = Math.max(1, Math.min(Math.ceil(filtered.length/20), Math.floor(Number(params.page)) || 1));
  const link = (page:number)=>"/super-admin/payments?"+new URLSearchParams({q:query,org,month,channel,state:filter,page:String(page)});
  return <>
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1>To‘lovlar</h1><p className="text-sm text-slate-500">Obuna tushumlari va mijozlarning cheklari</p></div>
      <div className="flex flex-wrap gap-2">
        <Link href="/super-admin?tab=orgs" className="btn">+ Qo‘lda to‘lov · Bog‘chani tanlash</Link>
        <Link href="/super-admin/bot" className="btn-light">{paired ? "Bot adminlari" : "Botni ulash"}</Link>
        <CreateModal triggerLabel="To‘lov va aloqa" title="To‘lov va aloqa sozlamalari">
          <ActionForm action={configure} submit="Saqlash" closeOnSuccess className="grid gap-3">
            <label className="label">Yordam telefoni<PhoneInput name="phone" defaultValue={config.phone}/></label>
            <label className="label">Telegram manzili<input className="input" name="username" defaultValue={config.username} placeholder="@username"/></label>
            <label className="label">Rasmiy to‘lov havolasi<input className="input" type="url" name="url" defaultValue={config.pay_url} placeholder="https://"/></label>
            {config.qr && <><Image unoptimized src={"data:image/jpeg;base64,"+config.qr} width={150} height={150} alt="Amaldagi QR"/><label><input type="checkbox" name="clear"/> QR rasmni olib tashlash</label></>}
            <label className="label">To‘lov QR rasmi · 2 MB gacha<input className="input" type="file" accept="image/jpeg,image/png,image/webp" name="qr"/></label>
            <p className="text-sm text-slate-600">QR yoki havola kiritilganda mijozlarga chek yuborish ochiladi. Kontaktlar login sahifasida ham ko‘rinadi.</p>
          </ActionForm>
        </CreateModal>
      </div>
    </header>
    {(!config.qr && !config.pay_url || !paired) && <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      {!config.qr && !config.pay_url && <p>Chek qabul qilish uchun “To‘lov va aloqa” bo‘limiga QR yoki to‘lov havolasini kiriting.</p>}
      {!paired && <p>Telegram ulanmagan. To‘lovlarni shu panelda ham tasdiqlash mumkin.</p>}
    </aside>}
    <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">{[
      ["Shu oy tushumi",money(monthly.reduce((sum,r)=>sum+r.price,0))],["Kutilmoqda",pending.length],
      ["Faol pullik obunalar",subscriptions.count],["Rad etilgan",rows.filter(r=>r.state==="rejected").length],
    ].map(([label,value])=><div key={label} className="card p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}</div>
    <form className="card grid grid-cols-1 items-end gap-2 lg:grid-cols-3">
      {org && <><input type="hidden" name="org" value={org}/><strong className="lg:col-span-3">{rows.find(r=>r.org_id===org)?.org_name ?? "Tanlangan bog‘cha"}</strong></>}
      <label className="label">Hisobot oyi<input className="input" type="month" name="month" defaultValue={month}/></label>
      <input className="input min-w-0 flex-1" type="search" aria-label="Qidirish" name="q" placeholder="Bog‘cha, telefon yoki chek raqami" defaultValue={query}/>
      <select name="channel" className="input w-auto" aria-label="To‘lov usuli" defaultValue={channel}><option value="">Barcha usullar</option>{Object.entries(channels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      <select name="state" className="input w-auto" aria-label="Holat" defaultValue={filter}><option value="">Barcha holatlar</option>{Object.entries(states).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
      <button className="btn">Qidirish</button>
      {(org||month||filter||query||channel) && <Link href="/super-admin/payments" className="btn-light">Filtrlarni tozalash ×</Link>}
    </form>
    <p className="text-sm text-slate-600">{filtered.length} ta yozuv · Tasdiqlangan tushum <strong className="text-emerald-800">{money(filtered.reduce((sum,r)=>r.state==="approved"?sum+r.price:sum,0))}</strong></p>
    {!filtered.length && <div className="card p-8 text-center text-slate-500">Bu ro‘yxatda to‘lovlar yo‘q.</div>}
    {filtered.slice((page-1)*20,page*20).map(p=><article key={p.id} className="card grid gap-4 p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Link className="font-bold text-indigo-700" href={"/super-admin/"+p.org_id}>{p.org_name} · {reference(p.id)}</Link>
        <strong className={p.state==="pending"?"text-amber-700":p.state==="approved"?"text-emerald-700":"text-red-700"}>{states[p.state]}</strong>
      </header>
      <div className="grid gap-2 text-sm sm:grid-cols-3">
        <div>{p.owner_name}<br/><a className="text-indigo-700" href={"tel:"+p.phone.replaceAll(" ","")}>{p.phone}</a></div>
        <div>{p.plan_name} · {p.days} kun<br/><b>{money(p.price)}</b></div>
        <div>{date(today(new Date(p.created_at)))} · {time(p.created_at)}<br/>{p.channel ? channels[p.channel] ?? p.channel : (p.notified ? "Telegramga yuborilgan" : "Telegramga yuborilmagan")}</div>
      </div>
      <div className="actions flex flex-wrap items-center gap-2">
        {p.paid_on ? <p className="break-all text-sm">Pul olindi · {date(p.paid_on)} · Hujjat № {p.payment_ref} {p.manual_note && " · "+p.manual_note}</p> : <a className="btn-light" target="_blank" rel="noreferrer" href={"/super-admin/payments/receipt/"+p.id}>Chekni ochish ↗</a>}
        {p.state==="pending" && <>
          <ActionForm action={review.bind(null,p.id,true)} className="inline" submit="Tasdiqlash" confirm={money(p.price)+" hisobga tushdimi? Tasdiqlasangiz obuna avtomatik yangilanadi."}/>
          <ActionForm action={review.bind(null,p.id,false)} className="inline" buttonClass="btn-light" submit="Rad etish" confirm="Chek rad etilsinmi?"/>
          {!p.notified && paired && <ActionForm action={resend.bind(null,p.id)} className="inline" buttonClass="btn-light" submit="Telegramga yuborish"/>}
        </>}
      </div>
    </article>)}
    <div className="flex gap-3">{page>1 && <Link className="btn-light" href={link(page-1)}>Oldingi</Link>}{page*20<filtered.length && <Link className="btn-light" href={link(page+1)}>Keyingi</Link>}</div>
  </>;
}

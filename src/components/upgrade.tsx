"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { PhoneInput } from "./phone-input";
import { Contacts } from "./contacts";
import { reference, states } from "@/lib/payment";
import { changeRequest, upgradeChoices, submitPayment } from "@/app/upgrade-actions";
import { money } from "@/lib/format";
import { PLAN_FEATURE_SECTIONS, type PlanFeature } from "@/lib/plan-features";

type Catalog = Awaited<ReturnType<typeof upgradeChoices>>;
const periods: Record<number, string> = { 30: "1 oy", 180: "6 oy", 365: "12 oy" };

export function Upgrade({ feature, label = "Tarifni yangilash", hint }: {
  feature?: PlanFeature; label?: string; hint?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [catalog, setCatalog] = useState<Catalog>();
  const [days, setDays] = useState(0);
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const plans = catalog?.plans.filter(p => !feature || p.features.includes(feature)) ?? [];
  const durations = [...new Set(plans.map(p => p.duration_days))];
  const visible = plans.filter(p => p.duration_days === (days || durations[0]));
  const selected = visible.find(p => p.id === id);
  const pending = catalog?.pending;

  const payment = catalog?.payments.find(p => p.state === "pending");
  const settings = catalog?.settings;
  const enabled = !!(settings?.qr || settings?.pay_url);

  async function pay(form: HTMLFormElement) {
    const data = new FormData(form);
    const file = data.get("receipt");
    if (!(file instanceof File) || file.size > 2097152) { setError("Chek 2 MB dan katta bo‘lmasin."); return; }
    setError("");
    setBusy(true);
    try {
      const message = await submitPayment(data);
      if (message) setError(message);
      else await load();
    } catch { setError("Natijani tekshirish uchun oynani qayta oching."); }
    finally { setBusy(false); }
  }

  async function load(save = false) {
    setError("");
    setBusy(true);
    try {
      if (save) {
        const item = pending ?? selected;
        if (!item) return;
        const message = await changeRequest(item.id, item.price, item.duration_days, !!pending);
        if (message) { setError(message); return; }
      }
      setCatalog(await upgradeChoices());
      setId("");
      setDays(0);
    } catch {
      setError("Ma'lumotni tekshirib bo'lmadi. Oynani qayta oching.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="btn-light print:hidden" disabled={busy} onClick={() => {
      setCatalog(undefined);
      dialog.current?.showModal();
      void load();
    }}>{feature && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>}{label}</button>
    <dialog ref={dialog} aria-label="Tarifni yangilash" className="m-auto max-h-[90dvh] w-[min(94vw,46rem)] rounded-3xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
      <div className="grid gap-4 p-5 sm:p-7">
        <header className="flex items-start justify-between gap-4">
          <div><h2 className="text-xl font-bold">{feature ? label : "Tarifni yangilash"}</h2>
            <p className="mt-1 text-sm text-slate-600">{hint ?? "Bog'changizga mos muddat va tarifni tanlang."}</p></div>
          <button type="button" className="btn-light" aria-label="Yopish" onClick={() => dialog.current?.close()}>✕</button>
        </header>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {busy && <p role="status">Tekshirilmoqda…</p>}
        {payment ? <section className="grid gap-2 rounded-2xl bg-amber-50 p-4 text-sm">
          <strong role="status">Chek qabul qilindi · {reference(payment.id)}</strong>
          <p>{payment.plan_name} · {money(payment.price)} · Tasdiq kutilmoqda</p>
          <p>Qayta to‘lamang. Tasdiqlangach obuna avtomatik yangilanadi.</p>
          <button className="btn-light" type="button" disabled={busy} onClick={() => load()}>Holatni yangilash</button>
        </section> : pending ? <div className="grid gap-3 rounded-2xl bg-indigo-50 p-4">
          <h3 className="font-bold" role="status">So‘rov ko‘rib chiqilmoqda</h3>
          <p>{pending.saas_plans.name} · {pending.duration_days} kun · {money(pending.price)}</p>
          <p className="text-sm">Super admin tasdiqlagach obuna yangilanadi. Boshqa tarifni tanlash uchun avval bu so‘rovni bekor qiling.</p>
          <button type="button" className="btn-light" disabled={busy} onClick={() => load(true)}>So‘rovni bekor qilish</button>
        </div> : catalog && (plans.length ? <>
          <div className="flex flex-wrap gap-2">{durations.map(d => <button type="button" key={d} aria-pressed={d === (days || durations[0])} className={d === (days || durations[0]) ? "btn" : "btn-light"} onClick={() => { setDays(d); setId(""); }}>{periods[d] ? periods[d] + " · " + d + " kun" : d + " kun"}</button>)}</div>
          <div className="grid gap-3 sm:grid-cols-3">{visible.map(p => <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => setId(p.id)}
            className={"flex flex-col gap-2 rounded-2xl border p-4 text-left transition hover:border-indigo-400 " + (p.id === id ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600" : "border-slate-200")}>
            <span className="text-xs font-bold text-indigo-700">{catalog.current === p.id ? "Joriy tarif" : /^Pro( ·|$)/.test(p.name) ? "Tavsiya etiladi" : p.duration_days + " kun"}</span>
            <strong>{p.name}</strong><span className="text-lg font-bold">{money(p.price)}</span>
            <span className="text-sm text-slate-600">{p.max_children ?? "Cheksiz"} bola · {p.max_employees ?? "Cheksiz"} xodim · {p.max_groups ?? "Cheksiz"} guruh</span>
            <span className="text-xs text-slate-600">{p.description}</span>
          </button>)}</div>
          {selected && <details className="text-sm"><summary className="cursor-pointer font-semibold">{selected.features.length} ta funksiya · {selected.duration_days} kun</summary>
            {PLAN_FEATURE_SECTIONS.filter(s => selected.features.includes(s.page)).map(s => <p key={s.page} className="mt-2"><b>{s.title}</b> {s.actions.filter(a => selected.features.includes(a.key)).map(a => a.label).join(" · ")}</p>)}</details>}
          {enabled && selected && settings ? <form className="grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm" onSubmit={e=>{e.preventDefault();void pay(e.currentTarget);}}>
            <input type="hidden" name="plan" value={selected.id}/><input type="hidden" name="price" value={selected.price}/><input type="hidden" name="days" value={selected.duration_days}/>
            <p className="text-lg font-bold">{selected.name} · {money(selected.price)}</p>
            <p>{catalog.current === selected.id ? "Qolgan kunlarga yangi muddat qo‘shiladi." : "Yangi tarif tasdiqlangan kundan boshlanadi. Oldingi tarif kunlari ko‘chmaydi."}</p>
            {settings.qr && <Image unoptimized alt="To‘lov uchun QR kod" className="mx-auto h-auto max-h-64 w-auto max-w-full object-contain" width={240} height={240} src={"data:image/jpeg;base64,"+settings.qr}/>}
            {settings.pay_url && <a className="btn" href={settings.pay_url} rel="noopener noreferrer" target="_blank">To‘lov sahifasini ochish ↗</a>}
            <label className="label">Siz bilan bog‘lanish uchun telefon<PhoneInput name="phone" defaultValue={catalog.phone} required /></label>
            <label className="label">To‘lov cheki · JPG, PNG, WebP, 2 MB gacha<input type="file" className="input" name="receipt" accept="image/jpeg,image/png,image/webp" required /></label>
            <p>Chek, ism va raqam to‘lovni tekshirish uchun administratorga, jumladan Telegram orqali yuborilishi mumkin. Karta raqamini to‘liq ko‘rsatmang.</p>
            <button type="submit" disabled={busy} className="btn">{busy ? "Yuborilmoqda…" : "To‘lov qildim · Chekni yuborish"}</button>
          </form> : <>
          <p className="text-sm text-slate-600">Pul avtomatik yechilmaydi. Super admin tasdiqlaguncha obuna o‘zgarmaydi.</p>
          <button type="button" className="btn" disabled={!selected || busy} onClick={() => load(true)}>{selected ? "So‘rov yuborish · " + money(selected.price) : "Tarifni tanlang"}</button></>}
        </> : <p>Hozir mos tarif yo‘q. Xizmat administratoriga murojaat qiling.</p>)}
        {catalog && catalog.payments.length > 0 && <section className="grid gap-2 border-t border-slate-200 pt-3 text-sm"><strong>Oxirgi to‘lovlar</strong>
          {catalog.payments.map(p=><div key={p.id} className="flex flex-wrap justify-between gap-2"><span>{reference(p.id)} · {p.plan_name} · {money(p.price)}</span><strong className={p.state==="approved"?"text-emerald-700":p.state==="rejected"?"text-red-700":"text-amber-700"}>{states[p.state]}</strong></div>)}
        </section>}
        {settings && <Contacts phone={settings.phone} username={settings.username} />}
      </div>
    </dialog>
  </>;
}

"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { MoneyInput } from "@/components/money-input";
import { CustomSelect } from "@/components/custom-select";
import type { Plan, Subscription } from "@/lib/saas";
import { money, date } from "@/lib/format";
import { book, createOrganization, savePlan, saveSubscription } from "./actions";
import { PlanFeatures, PlanLimits } from "./plan-options";

export function OwnerFields() {
  return <>
    <label className="label">Egasi ismi va familiyasi<input className="input" name="owner_name" required maxLength={100} placeholder="Ism Familiya" /></label>
    <label className="label">Login<input className="input" name="owner_login" required minLength={3} maxLength={32} autoComplete="off" autoCapitalize="none" pattern="[a-zA-Z0-9._\-]+" placeholder="bogcha.egasi" /></label>
    <label className="label">Parol<PasswordInput name="password" minLength={8} maxLength={128} autoComplete="new-password" required /></label>
  </>;
}

function PlanOptions({ plans, selected, change }: { plans: Plan[]; selected: string; change: (id: string) => void }) {
  const plan = plans.find((p) => p.id === selected);
  return <div className="label">Tarif
    <CustomSelect name="plan_id" ariaLabel="Tarif" value={selected} onChange={change} required
      options={plans.map((p) => ({ value: p.id, label: p.name + " · " + money(p.price) + " / " + p.duration_days + " kun" }))} />
    {plan && <p className="text-xs font-normal text-slate-500">Bolalar: {plan.max_children ?? "∞"} · Xodimlar: {plan.max_employees ?? "∞"} · Guruhlar: {plan.max_groups ?? "∞"}</p>}
  </div>;
}

function endDate(start: string, days: number) {
  const date = new Date(start + "T00:00:00Z");
  if (!Number.isFinite(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days - 1);
  return date.toISOString().slice(0, 10);
}

export function NewOrganizationForm({ plans, day }: { plans: Plan[]; day: string }) {
  const [selected, setSelected] = useState(plans[0]?.id ?? "");
  const [start, setStart] = useState(day);
  const plan = plans.find((p) => p.id === selected);
  const [status, setStatus] = useState(plan?.price === 0 ? "trial" : "active");
  return <ActionForm action={createOrganization} submit="Bog'chani yaratish" className="grid gap-4">
    <label className="label">Bog&apos;cha nomi<input className="input" name="name" required maxLength={120} placeholder="Yulduzcha bog'chasi" /></label>
    <label className="label">Bog&apos;cha aloqa telefoni<input className="input" type="tel" name="phone" maxLength={40} placeholder="+998..." /></label>
    <div className="border-t border-slate-200 pt-3"><h2>Egasi hisobi</h2></div>
    <OwnerFields />
    <div className="border-t border-slate-200 pt-3"><h2>Obuna</h2></div>
    <PlanOptions plans={plans} selected={selected} change={(id) => { setSelected(id); setStatus(plans.find((p) => p.id === id)?.price === 0 ? "trial" : "active"); }} />
    <div className="label">Obuna turi<CustomSelect name="status" ariaLabel="Obuna turi" value={status} onChange={setStatus} options={[{ value: "trial", label: "Sinov" }, { value: "active", label: "Faol" }]} /></div>
    <label className="label">Boshlanish sanasi<input className="input" type="date" name="starts_on" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
    {plan && <p className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-800">Narxi {money(plan.price)} · Tugash sanasi {endDate(start, plan.duration_days)}</p>}
  </ActionForm>;
}

export function PlanForm({ plan, copy }: { plan?: Plan; copy?:boolean }) {
  return <ActionForm action={savePlan.bind(null, copy ? null : plan?.id ?? null)} confirm={plan && !copy ? "Limit va funksiyalar mavjud mijozlarda ham o‘zgaradi. Saqlansinmi?" : undefined} submit={plan && !copy ? "Saqlash" : "Tarifni yaratish"} closeOnSuccess className="grid gap-3">
    <label className="label">Tarif nomi<input className="input" name="name" defaultValue={copy ? "" : plan?.name} required maxLength={80} /></label>
    <div className="grid gap-3 sm:grid-cols-2"><label className="label">Narx (so&apos;m)<MoneyInput name="price" defaultValue={String(plan?.price ?? 0)} required /></label>
      <label className="label">Muddat (kun)<input className="input" type="number" name="duration_days" min={1} max={3660} defaultValue={plan?.duration_days ?? 30} required /></label></div>
    <label className="label">Ta&apos;rif<textarea rows={3} className="input" name="description" defaultValue={plan?.description} maxLength={500} /></label>
    <PlanLimits plan={plan} />
    <PlanFeatures plan={plan} />
  </ActionForm>;
}

export function SubscriptionForm({ org, subscription, plans, day }: { org: string; subscription: Subscription; plans: Plan[]; day: string }) {
  const current = plans.find((p) => p.id === subscription.plan_id);
  const [selected, setSelected] = useState(current?.id ?? plans[0]?.id ?? "");
  const [start, setStart] = useState(subscription.plan_id ? subscription.starts_on : day);
  const [end, setEnd] = useState(subscription.ends_on ?? endDate(day, plans[0]?.duration_days ?? 1));
  return <ActionForm action={saveSubscription.bind(null, org)} submit="Obunani saqlash" className="grid gap-3" closeOnSuccess>
    <PlanOptions plans={plans} selected={selected} change={(id) => { setSelected(id); setStart(day); setEnd(endDate(day, plans.find((p) => p.id === id)?.duration_days ?? 1)); }} />
    <div className="label">Obuna turi<CustomSelect name="status" ariaLabel="Obuna turi" defaultValue={subscription.status} options={[{ value: "active", label: "Faol" }, { value: "trial", label: "Sinov" }]} /></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="label">Boshlanish<input className="input" type="date" name="starts_on" max={day} value={start} onChange={(e) => { setStart(e.target.value); setEnd(endDate(e.target.value, plans.find((p) => p.id === selected)?.duration_days ?? 1)); }} required /></label>
      <label className="label">Tugash<input className="input" type="date" name="ends_on" min={start} value={end} onChange={(e) => setEnd(e.target.value)} required /></label>
    </div>
    <p className="text-xs text-slate-500">Tarif narxi obunaga alohida saqlanadi. Tugash kuni xizmatdan foydalanish mumkin.</p>
  </ActionForm>;
}

export function BookingForm({plans,sub,day,schedule,request,version,orgName}:{
  plans:Plan[]; sub:Subscription; day:string; schedule:boolean; request:string; version:string; orgName:string;
}) {
  const [selected,setSelected] = useState(plans.find(p=>p.id===sub.plan_id)?.id ?? plans[0].id);
  const plan = plans.find(p=>p.id===selected) ?? plans[0];
  const earliest = endDate(sub.ends_on && sub.ends_on>day ? sub.ends_on : day,2);
  const [when,setWhen] = useState(schedule ? earliest : day);
  const extend = sub.plan_id===plan.id && sub.status==="active" && sub.ends_on && sub.ends_on>=day;
  const start = schedule ? when : extend ? earliest : day;
  const end = endDate(start,plan.duration_days);
  const period = start && end ? date(start)+" — "+date(end) : "";
  return <ActionForm action={book.bind(null,sub.org_id,request,version)} closeOnSuccess className="grid gap-4"
    submit={schedule?"Rejalashtirish":"To‘lovni qayd etish"}
    confirm={orgName+" · "+plan.name+" · "+period+". "+(schedule?"Reja saqlansinmi?":money(plan.price)+" qabul qilindimi?")}>
    <PlanOptions plans={plans} selected={plan.id} change={setSelected}/>
    <input type="hidden" name="amount" value={plan.price}/><input type="hidden" name="term" value={plan.duration_days}/>
    {schedule ? <input type="hidden" name="operation" value="schedule"/> :
      <label className="label">To‘lov usuli<select className="input" name="operation"><option value="cash">Naqd</option><option value="card">Karta</option><option value="transfer">Bank o‘tkazmasi</option></select></label>}
    <label className="label">{schedule?"Boshlanish sanasi":"Pul olingan sana"}<input className="input" required type="date" name="day" min={schedule?earliest:undefined} max={schedule?undefined:day} value={when} onChange={e=>setWhen(e.target.value)}/></label>
    {!schedule && <>
      <label className="label">Kvitansiya yoki tranzaksiya raqami<input className="input" name="reference" maxLength={80} required/></label>
      <label className="label">Izoh<textarea className="input" name="memo" maxLength={300} rows={2}/></label>
    </>}
    <div className="grid gap-1 rounded-xl bg-indigo-50 p-4 text-sm text-indigo-950">
      <strong>{money(plan.price)} · {plan.duration_days} kun</strong><span>{period}</span>
      <p>{schedule?"Reja tushumga kirmaydi. Narx va muddat saqlanadi.":extend?"Qolgan kunlar saqlanadi.":"Yangi tarif bugundan amaldagi obunani almashtiradi."}</p>
      {schedule && when>earliest && sub.ends_on && <b className="text-amber-800">Muddatlar orasida xizmat uziladi.</b>}
    </div>
  </ActionForm>;
}

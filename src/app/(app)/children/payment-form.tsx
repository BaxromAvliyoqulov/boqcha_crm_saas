"use client";

import {useRef,useState} from "react";
import {ActionForm} from "@/components/action-form";
import {MoneyInput} from "@/components/money-input";
import {addPayment} from "./actions";

export function Admission({day}:{day:string}) {
  const [date,setDate]=useState(day);
  const [bill,setBill]=useState(day.slice(0,7));
  return <div className="grid gap-3 sm:grid-cols-2">
    <label className="label">Qabul sanasi<input type="date" className="input" name="admitted_on" value={date}
      onChange={e=>{setDate(e.target.value);setBill(e.target.value.slice(0,7));}} required /></label>
    <label className="label">Birinchi badal oyi<input type="month" className="input" name="first_bill" value={bill} min={date.slice(0,7)} onChange={e=>setBill(e.target.value)} required /></label>
    <p className="text-xs text-slate-500 sm:col-span-2">Badal tanlangan oydan boshlab to‘liq hisoblanadi. Oldingi oylar uchun qarzni alohida kiriting.</p>
  </div>;
}

export function PaymentForm({id="",day,kids}:{id?:string;day:string;kids?:{id:string;name:string}[]}) {
  // Retries use the same receipt until the server confirms this exact operation.
  const receipt=useRef("");
  const [version,setVersion]=useState(0);
  return <ActionForm action={async (prev,data)=>{
    const key=receipt.current||crypto.randomUUID();
    receipt.current=key;
    data.set("request_id",key);
    try {
      const result=await addPayment(id,prev,data);
      if(result?.ok) {receipt.current="";setVersion(v=>v+1);}
      return result;
    } catch {return {error:"Aloqa uzildi. Ma’lumotlarni o‘zgartirmasdan qayta yuboring."};}
  }} reset submit="To‘lovni saqlash" className="card grid gap-4 print:hidden">
    <h2>To‘lov qabul qilish</h2>
    {kids && <label className="label">Bola<select name="child_id" className="input" required defaultValue=""><option value="">Bolani tanlang</option>{kids.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}</select></label>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="label">Summa, so‘m<MoneyInput key={version} name="amount" placeholder="0" required /></label>
      <label className="label">Sana<input name="paid_on" className="input" type="date" defaultValue={day} max={day} required/></label>
      <label className="label">To‘lov turi<select name="method" className="input"><option value="cash">Naqd</option><option value="card">Karta</option><option value="transfer">O‘tkazma</option></select></label>
      <label className="label">Izoh<input className="input" name="note" maxLength={500} placeholder="Ixtiyoriy"/></label>
    </div>
  </ActionForm>;
}

import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { FaceCapture } from "@/components/face-capture";
import { MoneyInput } from "@/components/money-input";
import { NameInput } from "@/components/name-input";
import { PhoneInput } from "@/components/phone-input";
import { getSession } from "@/lib/auth";
import { fetchAll, getBalances, listGroups, photoUrls, type Child } from "@/lib/data";
import { date, money, monthRange } from "@/lib/format";
import { addPayment, deletePayment, setStatus, updateChild, updateFace } from "../actions";

export default async function ChildPage({ params, searchParams }: PageProps<"/children/[id]">) {
  const { id } = await params;
  const { photo } = await searchParams;
  const { supabase, profile } = await getSession();
  const { data: child } = await supabase.from("children").select("*").eq("id", id).maybeSingle<Child>();
  if (!child) notFound();

  const owner = profile.role === "owner";
  const { start, end } = monthRange(undefined);
  const [balances, groups, photos, payments, days, openingCharge] = await Promise.all([
    getBalances(supabase),
    listGroups(supabase),
    photoUrls(supabase, [child.photo_path]),
    fetchAll<{ id: string; amount: number; paid_on: string; note: string }>((a, b) =>
      supabase.from("payments").select("id, amount, paid_on, note").eq("child_id", id)
        .order("paid_on", { ascending: false }).order("id").range(a, b)),
    supabase.from("attendance").select("date").eq("child_id", id).gte("date", start).lt("date", end).order("date"),
    owner
      ? supabase.from("charges").select("amount").eq("child_id", id).eq("period", "1970-01-01").maybeSingle<{ amount: number }>()
      : Promise.resolve({ data: null }),
  ]);
  const b = balances.get(id);

  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar url={photos.get(child.photo_path ?? "")} name={child.first_name} />
        <div>
          <h1>{child.last_name} {child.first_name}</h1>
          <a href={`tel:${child.phone}`} className="text-indigo-700 underline">{child.phone}</a>
          {child.status === "left" && <span className="ml-2 text-red-700">Chiqarilgan</span>}
        </div>
      </div>
      {photo === "failed" && <p className="card error">Bola saqlandi, lekin rasm saqlanmadi. Pastda qayta yuklang.</p>}

      <section className="card grid grid-cols-3 gap-2 text-center text-sm">
        <div>Qarz<br /><b className={b?.debt ? "text-red-700" : ""}>{money(b?.debt ?? 0)}</b></div>
        <div>Shu oy qoldig&apos;i<br /><b>{money(b?.current_due ?? 0)}</b></div>
        <div>Oldindan<br /><b>{money(b?.advance ?? 0)}</b></div>
      </section>

      {(owner || profile.can_take_payments) && (
        <ActionForm action={addPayment.bind(null, id)} submit="To'lovni saqlash" reset>
          <h2>To&apos;lov qabul qilish</h2>
          <MoneyInput name="amount" placeholder="Summa" required />
          <input className="input" name="note" placeholder="Izoh (naqd, karta...)" />
        </ActionForm>
      )}

      <section className="card">
        <h2>To&apos;lovlar tarixi</h2>
        {payments.map((p) => (
          <div key={p.id} className="flex items-center gap-2 border-t border-slate-100 py-2 text-sm">
            <span>{date(p.paid_on)}</span>
            <b>{money(p.amount)}</b>
            <span className="flex-1 text-slate-500">{p.note}</span>
            {owner && (
              <ActionForm action={deletePayment.bind(null, id, p.id)} submit="O'chirish"
                confirm="To'lov o'chirilsinmi?" className="" buttonClass="btn-danger" />
            )}
          </div>
        ))}
        {!payments.length && <p className="text-sm text-slate-500">Hali to&apos;lov yo&apos;q.</p>}
      </section>

      <section className="card">
        <h2>Shu oy davomati: {days.data?.length ?? 0} kun</h2>
        <p className="text-sm text-slate-500">{days.data?.map((d) => date(d.date)).join(", ")}</p>
      </section>

      {child.status === "active" && (
        <details className="card">
          <summary className="cursor-pointer font-medium">Rasm va yuz ma&apos;lumotini yangilash</summary>
          <ActionForm action={updateFace.bind(null, id)} submit="Rasmni saqlash" className="mt-3 grid gap-3">
            <FaceCapture />
          </ActionForm>
        </details>
      )}

      {owner && (
        <>
          <ActionForm action={updateChild.bind(null, id)} submit="Saqlash">
            <h2>Ma&apos;lumotlar</h2>
            <label className="label">Ism<NameInput name="first_name" defaultValue={child.first_name} required /></label>
            <label className="label">Familiya<NameInput name="last_name" defaultValue={child.last_name} required /></label>
            <label className="label">Telefon<PhoneInput name="phone" defaultValue={child.phone} required /></label>
            <label className="label">
              Guruh
              <select className="input" name="group_id" defaultValue={child.group_id}>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
            <label className="label">
              Oylik badal
              <MoneyInput name="monthly_fee" defaultValue={child.monthly_fee} required />
              <span className="font-normal text-slate-500">O&apos;zgarish keyingi oydan qo&apos;llanadi.</span>
            </label>
            <label className="label">
              Eski qarz (ixtiyoriy)
              <MoneyInput name="opening_debt" defaultValue={openingCharge.data?.amount ?? 0} />
            </label>
          </ActionForm>
          <ActionForm
            action={setStatus.bind(null, id, child.status === "active" ? "left" : "active")}
            submit={child.status === "active" ? "Bog'chadan chiqarish" : "Qayta qabul qilish"}
            confirm={child.status === "active" ? "Bola chiqarilsinmi? Yuz ma'lumoti o'chiriladi, tarix saqlanadi." : "Qayta qabul qilinsinmi?"}
            className="grid justify-items-start gap-1"
            buttonClass={child.status === "active" ? "btn-danger" : "btn"}
          />
        </>
      )}
    </>
  );
}

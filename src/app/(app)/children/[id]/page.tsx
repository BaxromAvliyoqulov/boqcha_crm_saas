import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AttendanceCalendar } from "@/components/attendance-calendar";
import { Avatar } from "@/components/avatar";
import { CustomSelect } from "@/components/custom-select";
import { FaceCapture } from "@/components/face-capture";
import { MoneyInput } from "@/components/money-input";
import { NameInput } from "@/components/name-input";
import { PhoneInput } from "@/components/phone-input";
import { PrintButton } from "@/components/print-button";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { admissionDates, fetchAll, getBalances, listGroups, photoUrls, type Child } from "@/lib/data";
import { date, money, monthRange, today } from "@/lib/format";
import { PaymentForm } from "../payment-form";
import { channels, type Channel } from "@/lib/child-finance";
import { CreateModal } from "@/components/create-modal";
import { deletePayment, setStatus, updateChild, updateFace } from "../actions";

export default async function ChildPage({ params, searchParams }: PageProps<"/children/[id]">) {
  const { id } = await params;
  const { photo } = await searchParams;
  const { supabase, access } = await requirePermission("children.view");
  const { data: record } = await supabase.from("children").select("*").eq("id", id).maybeSingle<Child>();
  if (!record) notFound();
  const child=admissionDates(record);

  const canManage = hasPermission(access, "children.manage");
  const now = today();
  const { month, start, end } = monthRange(undefined);
  const [balances, groups, photos, payments, days, faceCountRes, openingCharge, moves, cancelled] = await Promise.all([
    getBalances(supabase),
    listGroups(supabase),
    photoUrls(supabase, [child.photo_path]),
    fetchAll<{ id: string; amount: number; paid_on: string; note: string; method:Channel }>((a, b) =>
      supabase.from("payments").select("id, amount, paid_on, note, method").eq("child_id", id)
        .order("paid_on", { ascending: false }).order("id").range(a, b)),
    supabase.from("attendance").select("date").eq("child_id", id).gte("date", start).lt("date", end).order("date"),
    supabase.rpc("child_face_counts", { child: id }).maybeSingle<{ face_count: number }>(),
    canManage
      ? supabase.from("charges").select("amount").eq("child_id", id).eq("period", "1970-01-01").maybeSingle<{ amount: number }>()
      : Promise.resolve({ data: null }),
    fetchAll<{group_name:string;effective_on:string}>((a,b)=>supabase.from("child_moves").select("group_name,effective_on").eq("child_id",id).order("id",{ascending:false}).range(a,b)),
    fetchAll<{amount:number;reason:string;actor_name:string;cancelled_at:string}>((a,b)=>supabase.from("cancelled_payments").select("amount,reason,actor_name,cancelled_at").eq("child_id",id).order("cancelled_at",{ascending:false}).range(a,b)),
  ]);
  if ("error" in openingCharge && openingCharge.error) throw Error("Boshlang‘ich qarzni yuklab bo‘lmadi");

  const b = balances.get(id);
  const groupName = groups.find((g) => g.id === child.group_id)?.name ?? "Guruh";
  if (faceCountRes.error) throw new Error("Yuz ma'lumoti holatini yuklab bo'lmadi");
  const faceCount = Number(faceCountRes.data?.face_count ?? 0);
  const attendedDates = (days.data ?? []).map((d) => d.date);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="grid gap-5 print:gap-3">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href="/children" className="text-sm font-medium text-slate-500 hover:text-indigo-600">
          ← Bolalar ro&apos;yxatiga qaytish
        </Link>
        <PrintButton label="Kartani chop etish" />
      </div>

      {/* ID-Style Personal Profile Header Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] print:break-inside-avoid print:p-3.5 print:shadow-none">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="shrink-0 scale-125 p-1">
              <Avatar url={photos.get(child.photo_path ?? "")} name={child.first_name} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xl sm:text-2xl">{child.last_name} {child.first_name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">{groupName}</span>
                <span className={`rounded-full px-2.5 py-0.5 font-semibold ${child.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {child.status === "active" ? "Faol" : "Chiqarilgan"}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 font-semibold ${faceCount > 0 ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>
                  {faceCount > 0 ? `Yuz tayyor (${faceCount})` : "Rasm yo'q"}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Oylik badal: <b className="text-slate-800">{money(child.monthly_fee)}</b> · Jami to&apos;langan: <b className="text-emerald-700">{money(totalPaid)}</b>
                {child.admitted_on && (
                  <> · Qabul: <b className="text-slate-700 tabular-nums">{date(child.admitted_on)}</b></>
                )}
              </p>
              <p className="text-xs text-slate-600">Birinchi badal · {child.first_bill.slice(0,7)} {child.leave_start && child.leave_end && <> · Ta’til {date(child.leave_start)} – {date(child.leave_end)}</>}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            {child.second_phone && <a className="btn-light" href={"tel:"+child.second_phone}>{child.second_phone}</a>}
            <a href={`tel:${child.phone}`} className="btn-light">
              📞 {child.phone}
            </a>
          </div>
        </div>
      </section>

      {photo === "failed" && (
        <p className="card error">Bola saqlandi, lekin rasm saqlanmadi. Pastda qayta yuklang.</p>
      )}

      {/* Financial Status Strip */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-xs font-medium text-slate-500">Qarz</p>
          <p className={`mt-1 text-base font-bold tabular-nums sm:text-xl ${b?.debt ? "text-red-700" : "text-slate-900"}`}>
            {money(b?.debt ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-xs font-medium text-slate-500">Shu oy qoldig&apos;i</p>
          <p className="mt-1 text-base font-bold text-slate-900 tabular-nums sm:text-xl">
            {money(b?.current_due ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-xs font-medium text-slate-500">Oldindan (Avans)</p>
          <p className="mt-1 text-base font-bold text-emerald-700 tabular-nums sm:text-xl">
            {money(b?.advance ?? 0)}
          </p>
        </div>
      </section>

      {/* Main 2-column Personal Card Workspace */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12 print:grid-cols-12 print:gap-3">
        <div className="grid gap-5 xl:col-span-7 print:col-span-6 print:gap-3">
          {hasPermission(access, "payments.receive") && (
            <PaymentForm id={id} day={now} />
          )}

          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2>To&apos;lovlar tarixi ({payments.length})</h2>
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">Jami: {money(totalPaid)}</span>
            </div>
            <div className="max-h-[340px] overflow-y-auto">
              {payments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-2.5 text-sm">
                  <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">{date(p.paid_on)}</span>
                  <b className="text-emerald-700 tabular-nums whitespace-nowrap">{money(p.amount)}</b>
                  <span className="min-w-0 flex-1 truncate text-slate-500">{channels[p.method]} · {p.note}</span>
                  <Link className="btn-light print:hidden" href={"/finance/"+p.id}>Kvitansiya</Link>
                  {hasPermission(access, "payments.delete") && (
                    <CreateModal title="To‘lovni bekor qilish" triggerLabel="Bekor qilish" buttonClass="btn-danger print:hidden">
                      <ActionForm action={deletePayment.bind(null,id,p.id)} submit="Bekor qilishni tasdiqlash" closeOnSuccess>
                        <p>{date(p.paid_on)} · {money(p.amount)}</p>
                        <label className="label">Sabab<input className="input" name="reason" minLength={3} maxLength={300} required /></label>
                      </ActionForm>
                    </CreateModal>
                  )}
                </div>
              ))}
            </div>
            {!payments.length && <p className="text-sm text-slate-500">Hali to&apos;lov qabul qilinmagan.</p>}
          </section>

          <details className="card"><summary className="cursor-pointer font-semibold">Guruh tarixi</summary>
            {moves.map((m,i)=><p className="py-2 text-sm" key={i}>{date(m.effective_on)} · {m.group_name}</p>)}</details>
          {!!cancelled.length && <details className="card"><summary className="cursor-pointer font-semibold">Bekor qilingan to‘lovlar</summary>{cancelled.map((c,i)=><p className="py-2 text-sm" key={i}>{date(c.cancelled_at)} · {money(c.amount)} · {c.actor_name} · {c.reason}</p>)}</details>}
          {hasPermission(access, "children.face") && child.status === "active" && (
            <details className="card print:hidden" open={faceCount === 0}>
              <summary className="cursor-pointer font-semibold text-slate-800">
                Rasm va yuz ma&apos;lumoti {faceCount === 0 ? "(hali qo'shilmagan)" : `(${faceCount} ta)`}
              </summary>
              <ActionForm action={updateFace.bind(null, id)} submit="Rasmni saqlash" className="mt-3 grid gap-3">
                <FaceCapture />
              </ActionForm>
            </details>
          )}
        </div>

        <aside className="grid gap-5 xl:col-span-5 print:col-span-6 print:gap-3">
          <section className="card grid gap-3 print:break-inside-avoid print:p-3.5 print:shadow-none">
            <div className="flex items-center justify-between">
              <h2>Shu oy davomati</h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                {attendedDates.length} kun
              </span>
            </div>
            <AttendanceCalendar month={month} todayIso={now} attendedDates={attendedDates} />
          </section>

          {canManage && (
            <div className="grid gap-4 print:hidden">
              <ActionForm action={updateChild.bind(null, id)} submit="Saqlash">
                <h2>Shaxsiy ma&apos;lumotlar</h2>
                <label className="label">Ikkinchi ota-ona telefoni<PhoneInput name="second_phone" defaultValue={child.second_phone} /></label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="label">Ism<NameInput name="first_name" defaultValue={child.first_name} required /></label>
                  <label className="label">Familiya<NameInput name="last_name" defaultValue={child.last_name} required /></label>
                </div>
                <label className="label">Telefon (ota-ona)<PhoneInput name="phone" defaultValue={child.phone} required /></label>
                <div className="label">
                  Guruh
                  <CustomSelect
                    name="group_id"
                    defaultValue={child.group_id}
                    ariaLabel="Guruh"
                    options={groups.map((g) => ({ value: g.id, label: g.name }))}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="label">
                    Oylik badal
                    <MoneyInput name="monthly_fee" defaultValue={child.monthly_fee+child.discount} required />
                  </label>
                  <label className="label">
                    Eski qarz (ixtiyoriy)
                    <MoneyInput name="opening_debt" defaultValue={openingCharge.data?.amount ?? 0} />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="label">Oylik chegirma<MoneyInput name="discount" defaultValue={child.discount}/></label>
                  <label className="label">Boshlang‘ich avans<MoneyInput name="opening_credit" defaultValue={child.opening_credit}/></label>
                  <label className="label">Ta’til boshlanishi<input className="input" name="leave_start" type="date" defaultValue={child.leave_start??""}/></label>
                  <label className="label">Ta’til tugashi<input className="input" name="leave_end" type="date" defaultValue={child.leave_end??""}/></label>
                </div>
                <p className="text-xs text-slate-500">Ta’tilning faqat to‘liq kalendar oylari bepul. O‘tgan oylar qayta hisoblanmaydi. Ta’tilni bekor qilish uchun ikkala sanani tozalang.</p>
                <p className="text-xs text-slate-500">Badal o&apos;zgarishi keyingi oydan qo&apos;llanadi.</p>
              </ActionForm>

              <ActionForm
                action={setStatus.bind(null, id, child.status === "active" ? "left" : "active")}
                submit={child.status === "active" ? "Bog'chadan chiqarish" : "Qayta qabul qilish"}
                confirm={child.status === "active" ? "Bola chiqarilsinmi? Yuz ma'lumoti o'chiriladi, tarix saqlanadi." : "Qayta qabul qilinsinmi?"}
                className="card flex items-center justify-between gap-2"
                buttonClass={child.status === "active" ? "btn-danger w-full" : "btn w-full"}
              />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

import { Reminder } from "../reminder";
import { RecoveryCode } from "@/components/recovery";
import { RequestList } from "../request-list";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { PlanUsageCards } from "@/components/plan-usage";
import type { PlanUsage } from "@/lib/plan-features";
import { PasswordInput } from "@/components/password-input";
import { requirePlatformAdmin, listPlans, subscriptionState, type Organization, type Owner, type Subscription } from "@/lib/saas";
import { date, money, today } from "@/lib/format";
import { cancelBooking, addOwner, renewSubscription, resetOwnerPassword, saveOrganization, suspendSubscription } from "../actions";
import { BookingForm, OwnerFields, SubscriptionForm } from "../forms";
import { StatusBadge } from "../status-badge";

type Event = { id: number; previous: Subscription | null; current: Subscription; created_at: string };

export default async function OrganizationPage({ params }: PageProps<"/super-admin/[id]">) {
  const { id } = await params;
  const { supabase } = await requirePlatformAdmin();
  const [orgRes, ownerRes, subRes, plans, eventRes, usageRes, next] = await Promise.all([
    supabase.from("organizations").select("id,name,contact_phone,created_at").eq("id", id).maybeSingle<Organization>(),
    supabase.from("profiles").select("id,org_id,full_name,login,access_enabled").eq("org_id", id).eq("role", "owner").returns<Owner[]>(),
    supabase.from("saas_subscriptions").select("org_id,plan_id,status,starts_on,ends_on,price,suspended,updated_at").eq("org_id", id).maybeSingle<Subscription & {updated_at:string}>(),
    listPlans(supabase),
    supabase.from("saas_subscription_events").select("id,previous,current,created_at").eq("org_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(30).returns<Event[]>(),
    supabase.rpc("saas_org_usage", { organization: id }),
    supabase.from("saas_schedule").select("id,plan_id,starts_on,ends_on,price").eq("org_id",id).eq("state","planned").maybeSingle(),
  ]);
  if (next.error || orgRes.error || ownerRes.error || subRes.error || eventRes.error || usageRes.error) throw new Error("Bog'cha ma'lumotlarini yuklab bo'lmadi");
  const org = orgRes.data, subscription = subRes.data;
  if (!org || !subscription) notFound();
  const owners = ownerRes.data ?? [], events = eventRes.data ?? [];
  const plan = plans.find((p) => p.id === subscription.plan_id);
  const activePlans = plans.filter((p) => p.active);
  const paid = activePlans.filter(p=>p.price>0);
  const booking = {sub:subscription,version:subscription.updated_at,orgName:org.name,day:today()};
  const nameForPlan = (planId: string | null) => plans.find((p) => p.id === planId)?.name ?? "Muddatsiz";
  return <>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/super-admin?tab=orgs" className="text-sm font-semibold text-indigo-600">← Bog&apos;chalar</Link><h1 className="mt-2">{org.name}</h1><p className="mt-1 text-sm text-slate-500">Ro&apos;yxatdan o&apos;tgan {date(org.created_at)}</p></div><StatusBadge status={subscriptionState(subscription)} /></header>
    <div className="flex flex-wrap gap-2">
      {org.contact_phone && <a className="btn-light" href={"tel:"+org.contact_phone.replace(/[^+0-9]/g,"")}>☎ {org.contact_phone}</a>}
      <Link className="btn-light" href={"/super-admin/payments?org="+id}>To‘lovlar tarixi →</Link>
      {subscription.ends_on && !next.data && !subscription.suspended && <Reminder name={org.name} end={subscription.ends_on}/>}
    </div>
    <section className="card grid gap-3 p-5">
      <h2>To‘lov va keyingi obuna</h2>
      {next.data ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-indigo-50 p-4">
        <div><b>{nameForPlan(next.data.plan_id)} · {money(next.data.price)}</b><p>{date(next.data.starts_on)} — {date(next.data.ends_on)}</p><p className="text-sm">Rejalashtirilgan · tushumga kiritilmagan</p></div>
        <ActionForm className="inline" action={cancelBooking.bind(null,next.data.id)} confirm="Joriy obuna o‘zgarmaydi. Reja bekor qilinsinmi?" submit="Rejani bekor qilish" buttonClass="btn-light"/>
      </div> : <>
        <p className="text-sm text-slate-600">Faqat qabul qilingan pulni qayd eting. Rejalashtirish va oddiy uzaytirish tushumga kirmaydi.</p>
        <div className="actions flex flex-wrap gap-2">
          {paid.length>0 && !subscription.suspended && subscription.starts_on<=today() && <CreateModal triggerLabel="+ Qo‘lda to‘lov" title={org.name+" · To‘lov"}><BookingForm {...booking} request={randomUUID()} plans={paid} schedule={false}/></CreateModal>}
          {!!activePlans.length && <CreateModal triggerLabel="Rejalashtirish" title={org.name+" · Keyingi obuna"} buttonClass="btn-light"><BookingForm {...booking} request={randomUUID()} plans={activePlans} schedule/></CreateModal>}
        </div>
      </>}
    </section>
    <RequestList org={id} plans={activePlans} subscription={subscription} />
    {usageRes.data && <section className="grid gap-3"><h2>Tarif limitlaridan foydalanish</h2><PlanUsageCards usage={usageRes.data as PlanUsage} /></section>}
    <div className="grid gap-4 xl:grid-cols-3">
      <section className="card grid gap-4 p-5 xl:col-span-2"><header className="flex flex-wrap items-start justify-between gap-2"><div><h2>Obuna va tarif</h2><p className="mt-1 text-sm text-slate-500">{plan?.name ?? "Mavjud muddatsiz obuna"}</p></div>
        {!next.data && activePlans.length > 0 && <CreateModal triggerLabel="Tarif / obunani sozlash" title="Obunani tahrirlash" buttonClass="btn-light"><SubscriptionForm org={id} subscription={subscription} plans={activePlans} day={today()} /></CreateModal>}</header>
        <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Narx</p><p className="mt-1 font-bold">{money(subscription.price)}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Boshlanish</p><p className="mt-1 font-bold">{date(subscription.starts_on)}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Tugash</p><p className="mt-1 font-bold">{subscription.ends_on ? date(subscription.ends_on) : "Muddatsiz"}</p></div></div>
        <div className="actions flex flex-wrap gap-2">{!next.data && plan?.active && <ActionForm action={renewSubscription.bind(null, id, randomUUID())} submit={plan.duration_days + " kunga uzaytirish (to‘lovsiz)"} confirm="Obuna amaldagi tarif muddatiga uzaytirilsinmi?" className="inline" buttonClass="btn" />}
        <ActionForm action={suspendSubscription.bind(null, id, !subscription.suspended)} submit={subscription.suspended ? "Kirishni qayta yoqish" : "Kirishni to'xtatish"} confirm={subscription.suspended ? "Kirish qayta yoqilsinmi?" : "Bog'chaning barcha xodimlari va egasi tizimdan foydalanishi vaqtincha to'xtatiladi. Ma'lumotlar saqlanadi."} className="inline" buttonClass={subscription.suspended ? "btn-light" : "btn-danger"} /></div>
      </section>
      <section className="card grid gap-4 p-5">
        <h2>Bog&apos;cha ma&apos;lumotlari</h2>
        <ActionForm action={saveOrganization.bind(null, id)} submit="Saqlash" className="grid gap-3">
          <label className="label">Nomi<input className="input" name="name" defaultValue={org.name} required maxLength={120} /></label>
          <label className="label">Telefon<input className="input" name="phone" type="tel" defaultValue={org.contact_phone} maxLength={40} /></label>
        </ActionForm>
      </section>
      <section className="card grid gap-4 p-5 xl:col-span-3">
        <header className="flex flex-wrap items-center justify-between gap-2"><h2>Egasi va kirish hisobi</h2>
          {!owners.length && <CreateModal triggerLabel="+ Egasi uchun login" title="Egasi hisobini yaratish"><ActionForm action={addOwner.bind(null, id)} submit="Hisob yaratish" closeOnSuccess className="grid gap-3"><OwnerFields /></ActionForm></CreateModal>}</header>
        {owners.length ? owners.map((owner) => <div key={owner.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"><div><p className="font-semibold">{owner.full_name}</p><p className="text-sm text-slate-500">@{owner.login} · {owner.access_enabled ? "Faol hisob" : "Bloklangan hisob"}</p></div>
          {owner.access_enabled && <RecoveryCode target="owner" id={owner.id} />}
          <CreateModal triggerLabel="Parolni yangilash" title={owner.full_name + " — yangi parol"} buttonClass="btn-light"><ActionForm action={resetOwnerPassword.bind(null, id, owner.id)} submit="Parolni yangilash" className="grid gap-3" closeOnSuccess><label className="label">Yangi parol<PasswordInput name="password" minLength={8} maxLength={128} autoComplete="new-password" required /></label></ActionForm></CreateModal></div>) : <p className="text-sm text-slate-500">Hali egasi uchun login yaratilmagan.</p>}
      </section>
    </div>
    <section className="card grid gap-3 p-5"><h2>Obuna tarixi</h2>{events.length ? <>
      <div className="grid divide-y divide-slate-100 lg:hidden">{events.map(({id:key,current,created_at})=>
        <article key={key} className="grid gap-1 py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><strong>{nameForPlan(current.plan_id)}</strong><b>{money(current.price)}</b></div>
          <p>{date(current.starts_on)} — {current.ends_on ? date(current.ends_on) : "Muddatsiz"}</p>
          <p className="text-xs text-slate-500">{date(today(new Date(created_at)))} · {current.suspended ? "To‘xtatilgan" : current.status==="trial" ? "Sinov" : "Faol"}</p>
        </article>)}</div>
      <div className="hidden overflow-x-auto lg:block"><table className="table min-w-[560px]"><thead><tr><th>Sana</th><th>Tarif</th><th>Obuna turi</th><th>Obuna muddati</th><th>Narx</th></tr></thead><tbody>
      {events.map(({ id: eventId, current, created_at }) => <tr key={eventId}><td>{date(created_at)}</td><td>{nameForPlan(current.plan_id)}</td><td>{current.suspended ? "To'xtatilgan" : current.status === "trial" ? "Sinov" : "Faol"}</td><td>{date(current.starts_on)} — {current.ends_on ? date(current.ends_on) : "Muddatsiz"}</td><td>{money(current.price)}</td></tr>)}
    </tbody></table></div></> : <p className="text-sm text-slate-500">Obuna tarixida o&apos;zgarishlar yo&apos;q.</p>}</section>
  </>;
}

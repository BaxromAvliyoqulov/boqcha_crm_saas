import { RequestList } from "./request-list";
import Link from "next/link";
import { CreateModal } from "@/components/create-modal";
import { ActionForm } from "@/components/action-form";
import { requirePlatformAdmin, listSchedules, listOrganizations, listOwners, listPlans, listSubscriptions, stateLabels, subscriptionState } from "@/lib/saas";
import { PLAN_FEATURE_SECTIONS, QUOTA_LABELS } from "@/lib/plan-features";
import { date, money, today } from "@/lib/format";
import { NewOrganizationForm, PlanForm } from "./forms";
import { togglePlan } from "./actions";
import { StatusBadge } from "./status-badge";

export default async function SuperAdminPage({ searchParams }: PageProps<"/super-admin">) {
  const { supabase } = await requirePlatformAdmin();
  const params = await searchParams, tab = params.tab === "plans" ? "plans" : "orgs";
  const [plans,subscriptions,schedules] = await Promise.all([listPlans(supabase),listSubscriptions(supabase),listSchedules(supabase)]);
  const day = today();
  if (tab === "plans") return <>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Tariflar</h1><p className="mt-1 text-sm text-slate-500">Narx, muddat, limitlar va tarif funksiyalari.</p></div><CreateModal triggerLabel="+ Yangi tarif" title="Tarif yaratish"><PlanForm /></CreateModal></header>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{plans.map((plan) => <section key={plan.id} className="card grid gap-4 p-5">
      <div className="flex items-center justify-between gap-2"><h2 className="text-lg">{plan.name}</h2><span className={"rounded-full px-2 py-1 text-xs font-semibold " + (plan.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600")}>{plan.active ? "Faol" : "Arxiv"}</span></div>
      <div><p className="text-2xl font-bold">{money(plan.price)}</p><p className="mt-1 text-sm text-slate-500">{plan.duration_days} kun</p></div>
      <Link prefetch={false} href={"/super-admin?tab=orgs&plan="+plan.id} className="py-2 text-sm font-semibold text-indigo-700">Amalda · {subscriptions.filter(s=>s.plan_id===plan.id && ["active","trial"].includes(subscriptionState(s,day))).length} ta · Rejada · {schedules.filter(s=>s.plan_id===plan.id).length} ta →</Link>
      {plan.description && <p className="text-sm text-slate-600">{plan.description}</p>}
      <dl className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm">{([["children", plan.max_children], ["employees", plan.max_employees], ["groups", plan.max_groups]] as const).map(([key, limit]) => <div key={key} className="flex justify-between gap-2"><dt className="text-slate-600">{QUOTA_LABELS[key]}</dt><dd className="font-semibold">{limit ?? "Cheklanmagan"}</dd></div>)}</dl>
      <div><p className="mb-2 text-xs font-semibold text-slate-500">{plan.features.length} ta funksiya · {PLAN_FEATURE_SECTIONS.filter((s) => plan.features.includes(s.page)).length} bo&apos;lim</p><div className="flex flex-wrap gap-1.5">{PLAN_FEATURE_SECTIONS.filter((s) => plan.features.includes(s.page)).map((s) => <span key={s.page} className="rounded-full bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">{s.title}</span>)}</div></div>
      <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <CreateModal triggerLabel="Tahrirlash" title={plan.name} buttonClass="btn-light"><PlanForm plan={plan} /></CreateModal>
        <CreateModal triggerLabel="Nusxalash" title="Tarifdan nusxa olish" buttonClass="btn-light"><PlanForm plan={plan} copy /></CreateModal>
        <ActionForm action={togglePlan.bind(null, plan.id, !plan.active)} submit={plan.active ? "Arxivlash" : "Faollashtirish"} confirm={plan.active ? "Bu tarif yangi obunalarda tanlanmaydi. Avvalgi obunalar saqlanadi." : undefined} className="inline" buttonClass="btn-light" />
      </div>
    </section>)}</div>
    {plans.length === 0 && <p className="card text-sm text-slate-500">Hali tariflar yaratilmagan.</p>}
  </>;

  const [orgs, owners] = await Promise.all([listOrganizations(supabase), listOwners(supabase)]);
  const expiringDate = new Date(day + "T00:00:00Z");
  expiringDate.setUTCDate(expiringDate.getUTCDate() + 7);
  const soon = expiringDate.toISOString().slice(0, 10);
  const subMap = new Map(subscriptions.map((s) => [s.org_id, s]));
  const planMap = new Map(plans.map((p) => [p.id, p]));
  const ownerMap = new Map<string, typeof owners>();
  for (const owner of owners) ownerMap.set(owner.org_id, [...(ownerMap.get(owner.org_id) ?? []), owner]);
  const stateOf = (id: string) => subMap.has(id) ? subscriptionState(subMap.get(id)!, day) : "suspended";
  const query = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const filter = typeof params.status === "string" ? params.status : "";
  const planFilter = typeof params.plan==="string" ? params.plan : "";
  const due = params.due==="week";
  const filtered = orgs.filter((org) => {
    const names = (ownerMap.get(org.id) ?? []).map((o) => o.full_name + " " + o.login).join(" ");
    const sub=subMap.get(org.id);
    if(planFilter && sub?.plan_id!==planFilter) return false;
    if(due && (!sub || sub.suspended || sub.starts_on>day || !sub.ends_on || sub.ends_on<day || sub.ends_on>soon)) return false;
    return (!filter || stateOf(org.id) === filter) && (!query || (org.name + " " + org.contact_phone + " " + names).toLowerCase().includes(query));
  }).sort((a,b)=>due ? (subMap.get(a.id)?.ends_on??"").localeCompare(subMap.get(b.id)?.ends_on??"") : 0);
  const activePlans = plans.filter((p) => p.active);
  const activeSubscriptions = subscriptions.filter(s=>subscriptionState(s,day)==="active");
  const stats = [
    { label: "Jami bog'chalar", count: orgs.length, color: "border-indigo-100 bg-indigo-50/40 text-indigo-800" },
    { label: "Faol pullik", count: activeSubscriptions.filter(s=>s.price>0 && s.ends_on).length, color: "border-emerald-100 bg-emerald-50/40 text-emerald-800" },
    { label: "Sinovda", count: subscriptions.filter(s=>subscriptionState(s,day)==="trial").length, color: "border-sky-100 bg-sky-50/40 text-sky-800" },
    { label: "Muddatsiz", count: activeSubscriptions.filter(s=>!s.ends_on).length, color: "border-violet-100 bg-violet-50/40 text-violet-800" },
    { label: "Faol bepul", count: activeSubscriptions.filter(s=>s.price===0 && s.ends_on).length, color: "border-slate-200 bg-slate-50 text-slate-800" },
    { label: "Boshlanishi kutilmoqda", count: subscriptions.filter(s=>subscriptionState(s,day)==="pending").length, color: "border-cyan-100 bg-cyan-50/40 text-cyan-800" },
    { label: "7 kunda tugaydi", count: subscriptions.filter((s) => !s.suspended && s.starts_on<=day && s.ends_on && s.ends_on >= day && s.ends_on <= soon).length, color: "border-amber-100 bg-amber-50/40 text-amber-800" },
    { label: "Tugagan / to'xtatilgan", count: orgs.filter((o) => ["expired", "suspended"].includes(stateOf(o.id))).length, color: "border-red-100 bg-red-50/40 text-red-800" },
  ];
  if (!params.tab && !query && !filter) {
    const {data:totals,error} = await supabase.rpc("platform_totals");
    if(error) throw Error("Tushumlarni yuklab bo‘lmadi");
    const names = new Map(orgs.map(o=>[o.id,o.name]));
    const ending = subscriptions.filter(s=>!s.suspended && s.starts_on<=day && s.ends_on && s.ends_on>=day && s.ends_on<=soon)
      .sort((a,b)=>a.ends_on!.localeCompare(b.ends_on!));
    return <>
      <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Dashboard</h1><p className="text-sm text-slate-500">{date(day)} · Toshkent vaqti</p></div><Link prefetch={false} className="btn" href="/super-admin?tab=orgs">Bog‘chalarni boshqarish →</Link></header>
      <section className="grid gap-3 lg:grid-cols-3">
        <Link href="/super-admin/payments" className="grid gap-2 rounded-2xl bg-slate-950 p-5 text-white lg:col-span-2">
          <p className="text-sm text-indigo-200">Shu oy tushumi</p><strong className="text-3xl tabular-nums">{money(totals.income)}</strong>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-300"><span>Shundan qo‘lda · {money(totals.manual)}</span><span>O‘tgan oy · {money(totals.prior)}</span></div>
        </Link>
        <Link className="card grid gap-2 p-5" href="/super-admin/payments?state=pending"><span className="text-sm">Tekshirilmagan cheklar</span><strong className="text-3xl">{totals.pending}</strong><span className="text-sm font-semibold text-indigo-700">To‘lovlarga o‘tish →</span></Link>
      </section>
      {/* Load fresh subscription data for each dashboard filter, including after login. */}
      <div className="flex flex-wrap gap-2 text-sm">
        <Link prefetch={false} className="btn-light grow" href="/super-admin?tab=orgs&due=week">7 kunda tugaydi · {ending.length}</Link>
        <Link prefetch={false} className="btn-light grow" href="/super-admin?tab=orgs&status=expired">Tugagan · {orgs.filter(o=>stateOf(o.id)==="expired").length}</Link>
        <Link prefetch={false} className="btn-light grow" href="/super-admin?tab=orgs&status=suspended">To‘xtatilgan · {orgs.filter(o=>stateOf(o.id)==="suspended").length}</Link>
      </div>
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map(s=><div className={"rounded-2xl border p-4 "+s.color} key={s.label}><p className="text-xs font-semibold">{s.label}</p><b className="text-2xl">{s.count}</b></div>)}</section>
      <div className="grid gap-4 xl:grid-cols-2">
        {[{title:"7 kun ichida tugaydi",rows:ending.map(s=>({org:s.org_id,plan:s.plan_id,when:s.ends_on!}))},
          {title:"Keyingi obunalar",rows:schedules.map(s=>({org:s.org_id,plan:s.plan_id,when:s.starts_on}))}].map(({title,rows})=>
          <section key={title} className="card min-w-0 p-5"><h2>{title} · {rows.length}</h2>
            {!rows.length && <p className="mt-3 text-sm text-slate-500">Hozircha ro‘yxat bo‘sh.</p>}
            <div className="mt-2 max-h-96 overflow-y-auto">{rows.map(r=><Link href={"/super-admin/"+r.org} key={r.org} className="flex items-center justify-between gap-3 border-t border-slate-100 py-3 text-sm hover:text-indigo-700"><span className="min-w-0 truncate"><b>{names.get(r.org)}</b><br/>{r.plan && planMap.get(r.plan)?.name}</span><span className="shrink-0">{date(r.when)}</span></Link>)}</div>
          </section>)}
      </div>
      <RequestList/>
    </>;
  }
  return <>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Bog&apos;chalar</h1><p className="mt-1 text-sm text-slate-500">Mijozlar, egalar va obunalarni boshqarish</p></div>{activePlans.length ? <CreateModal triggerLabel="+ Bog'cha qo'shish" title="Yangi bog'cha va egasi" subtitle="Bog'chaga tarif biriktiring va egasining kirish hisobini yarating."><NewOrganizationForm plans={activePlans} day={day} /></CreateModal> : <Link href="/super-admin?tab=plans" className="btn">Tarif yaratish</Link>}</header>
    <RequestList />
    <section className="hidden grid-cols-2 gap-3 lg:grid xl:grid-cols-4">{stats.map((stat) => <div key={stat.label} className={"rounded-2xl border p-4 " + stat.color}><p className="text-xs font-semibold">{stat.label}</p><p className="mt-2 text-3xl font-bold tabular-nums">{stat.count}</p></div>)}</section>
    <section className="card grid min-w-0 gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2"><h2>Bog&apos;chalar ro&apos;yxati <span className="text-xs font-normal text-slate-500">({filtered.length})</span></h2>
        <form className="grid w-full grid-cols-1 gap-2 lg:grid-cols-4"><input type="hidden" name="tab" value="orgs"/>
        {due && <input type="hidden" name="due" value="week"/>}
        <input aria-label="Qidirish" className="input" type="search" name="q" defaultValue={typeof params.q === "string" ? params.q : ""} placeholder="Bog'cha, egasi yoki login" />
        <select className="input" name="plan" aria-label="Tarif" defaultValue={planFilter}><option value="">Barcha tariflar</option>{plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label="Obuna holati" className="input w-auto" name="status" defaultValue={filter}><option value="">Barcha holatlar</option>{Object.entries(stateLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="btn">Qidirish</button></form>
        {(query || planFilter || filter || due) && <Link prefetch={false} className="btn-light" href="/super-admin?tab=orgs">{due?"7 kunda tugaydi · ":""}Filtrlarni tozalash ×</Link>}
      </header>
      {filtered.length ? <>
      <div className="grid min-w-0 gap-3 lg:hidden">{filtered.map(org=>{
        const sub=subMap.get(org.id);
        const owner=ownerMap.get(org.id)?.[0];
        const plan=sub?.plan_id ? planMap.get(sub.plan_id) : null;
        return <article key={org.id} className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="min-w-0 break-words font-bold">{org.name}</h3>
            <StatusBadge status={stateOf(org.id)}/>
          </div>
          <div className="text-sm text-slate-600">
            <p className="break-words">{owner ? owner.full_name+" · @"+owner.login : "Egasi biriktirilmagan"}</p>
            {org.contact_phone && <a className="block py-1 font-medium text-indigo-700" href={"tel:"+org.contact_phone.replace(/[^+0-9]/g,"")}>{org.contact_phone}</a>}
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
            <div><p className="text-xs text-slate-500">Tarif</p><b className="break-words">{plan?.name??(sub?"Muddatsiz":"Biriktirilmagan")}</b></div>
            <div><p className="text-xs text-slate-500">Tugash sanasi</p><b>{sub?.ends_on?date(sub.ends_on):"—"}</b></div>
          </div>
          <Link href={"/super-admin/"+org.id} className="btn-light w-full">Boshqarish →</Link>
        </article>;
      })}</div>
      <div className="hidden overflow-x-auto lg:block"><table className="table min-w-[750px]"><thead><tr><th>Bog&apos;cha</th><th>Egasi / login</th><th>Tarif</th><th>Holat</th><th>Tugaydi</th><th /></tr></thead><tbody>
        {filtered.map((org) => { const subscription = subMap.get(org.id); const owner = ownerMap.get(org.id)?.[0]; return <tr key={org.id}>
          <td><Link href={"/super-admin/" + org.id} className="font-semibold text-slate-900 hover:text-indigo-600">{org.name}</Link>{org.contact_phone && <p className="text-xs text-slate-500">{org.contact_phone}</p>}</td>
          <td>{owner ? <><p className="font-medium">{owner.full_name}</p><p className="text-xs text-slate-500">@{owner.login}</p></> : <span className="text-xs text-amber-700">Egasi yo&apos;q</span>}</td>
          <td><p className="font-medium">{subscription?.plan_id ? planMap.get(subscription.plan_id)?.name ?? "Tarif" : "Muddatsiz"}</p>{subscription?.plan_id && <p className="text-xs text-slate-500">{money(subscription.price)}</p>}</td>
          <td><StatusBadge status={stateOf(org.id)} /></td><td className="whitespace-nowrap">{subscription?.ends_on ? date(subscription.ends_on) : "—"}</td>
          <td className="text-right"><Link className="btn-light whitespace-nowrap" href={"/super-admin/" + org.id}>Boshqarish →</Link></td></tr>; })}
      </tbody></table></div></> : <p className="py-8 text-center text-sm text-slate-500">Bog&apos;chalar topilmadi.</p>}
    </section>
  </>;
}

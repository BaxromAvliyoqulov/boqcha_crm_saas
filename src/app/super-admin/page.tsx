import { RequestList } from "./request-list";
import Link from "next/link";
import { CreateModal } from "@/components/create-modal";
import { ActionForm } from "@/components/action-form";
import { requirePlatformAdmin, listOrganizations, listOwners, listPlans, listSubscriptions, stateLabels, subscriptionState } from "@/lib/saas";
import { PLAN_FEATURE_SECTIONS, QUOTA_LABELS } from "@/lib/plan-features";
import { date, money, today } from "@/lib/format";
import { NewOrganizationForm, PlanForm } from "./forms";
import { togglePlan } from "./actions";
import { StatusBadge } from "./status-badge";

export default async function SuperAdminPage({ searchParams }: PageProps<"/super-admin">) {
  const { supabase } = await requirePlatformAdmin();
  const params = await searchParams, tab = params.tab === "plans" ? "plans" : "orgs";
  const plans = await listPlans(supabase);
  if (tab === "plans") return <>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Tariflar</h1><p className="mt-1 text-sm text-slate-500">Narx, muddat, limitlar va tarif funksiyalari.</p></div><CreateModal triggerLabel="+ Yangi tarif" title="Tarif yaratish"><PlanForm /></CreateModal></header>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{plans.map((plan) => <section key={plan.id} className="card grid gap-4 p-5">
      <div className="flex items-center justify-between gap-2"><h2 className="text-lg">{plan.name}</h2><span className={"rounded-full px-2 py-1 text-xs font-semibold " + (plan.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600")}>{plan.active ? "Faol" : "Arxiv"}</span></div>
      <div><p className="text-2xl font-bold">{money(plan.price)}</p><p className="mt-1 text-sm text-slate-500">{plan.duration_days} kun</p></div>
      {plan.description && <p className="text-sm text-slate-600">{plan.description}</p>}
      <dl className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm">{([["children", plan.max_children], ["employees", plan.max_employees], ["groups", plan.max_groups]] as const).map(([key, limit]) => <div key={key} className="flex justify-between gap-2"><dt className="text-slate-600">{QUOTA_LABELS[key]}</dt><dd className="font-semibold">{limit ?? "Cheklanmagan"}</dd></div>)}</dl>
      <div><p className="mb-2 text-xs font-semibold text-slate-500">{plan.features.length} ta funksiya · {PLAN_FEATURE_SECTIONS.filter((s) => plan.features.includes(s.page)).length} bo&apos;lim</p><div className="flex flex-wrap gap-1.5">{PLAN_FEATURE_SECTIONS.filter((s) => plan.features.includes(s.page)).map((s) => <span key={s.page} className="rounded-full bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">{s.title}</span>)}</div></div>
      <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <CreateModal triggerLabel="Tahrirlash" title={plan.name} buttonClass="btn-light"><PlanForm plan={plan} /></CreateModal>
        <ActionForm action={togglePlan.bind(null, plan.id, !plan.active)} submit={plan.active ? "Arxivlash" : "Faollashtirish"} confirm={plan.active ? "Bu tarif yangi obunalarda tanlanmaydi. Avvalgi obunalar saqlanadi." : undefined} className="inline" buttonClass="btn-light" />
      </div>
    </section>)}</div>
    {plans.length === 0 && <p className="card text-sm text-slate-500">Hali tariflar yaratilmagan.</p>}
  </>;

  const [orgs, owners, subscriptions] = await Promise.all([listOrganizations(supabase), listOwners(supabase), listSubscriptions(supabase)]);
  const day = today(), expiringDate = new Date(day + "T00:00:00Z");
  expiringDate.setUTCDate(expiringDate.getUTCDate() + 7);
  const soon = expiringDate.toISOString().slice(0, 10);
  const subMap = new Map(subscriptions.map((s) => [s.org_id, s]));
  const planMap = new Map(plans.map((p) => [p.id, p]));
  const ownerMap = new Map<string, typeof owners>();
  for (const owner of owners) ownerMap.set(owner.org_id, [...(ownerMap.get(owner.org_id) ?? []), owner]);
  const stateOf = (id: string) => subMap.has(id) ? subscriptionState(subMap.get(id)!, day) : "suspended";
  const query = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const filter = typeof params.status === "string" ? params.status : "";
  const filtered = orgs.filter((org) => {
    const names = (ownerMap.get(org.id) ?? []).map((o) => o.full_name + " " + o.login).join(" ");
    return (!filter || stateOf(org.id) === filter) && (!query || (org.name + " " + org.contact_phone + " " + names).toLowerCase().includes(query));
  });
  const activePlans = plans.filter((p) => p.active);
  const stats = [
    { label: "Jami bog'chalar", count: orgs.length, color: "border-indigo-100 bg-indigo-50/40 text-indigo-800" },
    { label: "Faol obunalar", count: orgs.filter((o) => stateOf(o.id) === "active" || stateOf(o.id) === "trial").length, color: "border-emerald-100 bg-emerald-50/40 text-emerald-800" },
    { label: "7 kunda tugaydi", count: subscriptions.filter((s) => !s.suspended && s.ends_on && s.ends_on >= day && s.ends_on <= soon).length, color: "border-amber-100 bg-amber-50/40 text-amber-800" },
    { label: "Tugagan / to'xtatilgan", count: orgs.filter((o) => ["expired", "suspended"].includes(stateOf(o.id))).length, color: "border-red-100 bg-red-50/40 text-red-800" },
  ];
  return <>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Bog&apos;chalar</h1><p className="mt-1 text-sm text-slate-500">Mijozlar, egalar va obunalarni boshqarish</p></div>{activePlans.length ? <CreateModal triggerLabel="+ Bog'cha qo'shish" title="Yangi bog'cha va egasi" subtitle="Bog'chaga tarif biriktiring va egasining kirish hisobini yarating."><NewOrganizationForm plans={activePlans} day={day} /></CreateModal> : <Link href="/super-admin?tab=plans" className="btn">Tarif yaratish</Link>}</header>
    <RequestList />
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map((stat) => <div key={stat.label} className={"rounded-2xl border p-4 " + stat.color}><p className="text-xs font-semibold">{stat.label}</p><p className="mt-2 text-3xl font-bold tabular-nums">{stat.count}</p></div>)}</section>
    <section className="card grid gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2"><h2>Bog&apos;chalar ro&apos;yxati <span className="text-xs font-normal text-slate-500">({filtered.length})</span></h2>
        <form className="flex flex-wrap gap-2"><input aria-label="Qidirish" className="input max-w-64" name="q" defaultValue={typeof params.q === "string" ? params.q : ""} placeholder="Bog'cha, egasi yoki login" />
        <select aria-label="Obuna holati" className="input w-auto" name="status" defaultValue={filter}><option value="">Barcha holatlar</option>{Object.entries(stateLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="btn-light">Qidirish</button></form>
      </header>
      {filtered.length ? <div className="overflow-x-auto"><table className="table min-w-[750px]"><thead><tr><th>Bog&apos;cha</th><th>Egasi / login</th><th>Tarif</th><th>Holat</th><th>Tugaydi</th><th /></tr></thead><tbody>
        {filtered.map((org) => { const subscription = subMap.get(org.id); const owner = ownerMap.get(org.id)?.[0]; return <tr key={org.id}>
          <td><Link href={"/super-admin/" + org.id} className="font-semibold text-slate-900 hover:text-indigo-600">{org.name}</Link>{org.contact_phone && <p className="text-xs text-slate-500">{org.contact_phone}</p>}</td>
          <td>{owner ? <><p className="font-medium">{owner.full_name}</p><p className="text-xs text-slate-500">@{owner.login}</p></> : <span className="text-xs text-amber-700">Egasi yo&apos;q</span>}</td>
          <td><p className="font-medium">{subscription?.plan_id ? planMap.get(subscription.plan_id)?.name ?? "Tarif" : "Muddatsiz"}</p>{subscription?.plan_id && <p className="text-xs text-slate-500">{money(subscription.price)}</p>}</td>
          <td><StatusBadge status={stateOf(org.id)} /></td><td className="whitespace-nowrap">{subscription?.ends_on ? date(subscription.ends_on) : "—"}</td>
          <td className="text-right"><Link className="btn-light whitespace-nowrap" href={"/super-admin/" + org.id}>Boshqarish →</Link></td></tr>; })}
      </tbody></table></div> : <p className="py-8 text-center text-sm text-slate-500">Bog&apos;chalar topilmadi.</p>}
    </section>
  </>;
}

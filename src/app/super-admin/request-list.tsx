import { SubscriptionForm } from "./forms";
import { CreateModal } from "@/components/create-modal";
import type { Plan, Subscription } from "@/lib/saas";
import { today } from "@/lib/format";
import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/saas";
import { money, date } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { dismissUpgrade } from "./actions";

type Request = { id: string; org_id: string; plan_id: string; created_at: string; price: number; duration_days: number;
  organizations: { name: string }; saas_plans: { name: string; active: boolean; price: number; duration_days: number } };

export async function RequestList({ org, plans, subscription }: { org?: string; plans?: Plan[]; subscription?: Subscription }) {
  const { supabase } = await requirePlatformAdmin();
  const query = supabase.from("saas_upgrade_requests")
    .select("id,org_id,plan_id,price,duration_days,created_at,organizations(name),saas_plans(name,price,duration_days,active)").order("created_at");
  const { data, error } = await (org ? query.eq("org_id", org) : query).returns<Request[]>();
  if (error) return <p role="alert">Tarif so‘rovlarini yuklab bo‘lmadi.</p>;
  if (!data.length) return null;
  return <section className="grid gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
    <h2>Tarifni yangilash so‘rovlari ({data.length})</h2>
    {data.map(r => <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 text-sm" key={r.id}>
      <div><strong>{r.organizations.name} → {r.saas_plans.name}</strong>
        <p>{money(r.price)} · {r.duration_days} kun · {date(r.created_at.slice(0, 10))}</p>
        {(!r.saas_plans.active || r.price !== r.saas_plans.price || r.duration_days !== r.saas_plans.duration_days) &&
          <p className="text-amber-800">Tarif o‘zgargan. Shartlarni mijoz bilan kelishing.</p>}
      </div>
      {org ? <>{plans && subscription && r.saas_plans.active && r.price === r.saas_plans.price && r.duration_days === r.saas_plans.duration_days &&
          <CreateModal triggerLabel="So‘rovni ko‘rib chiqish" title="Obunani tasdiqlash" subtitle="To‘lovni va obuna sanalarini tekshiring. Saqlangach amaldagi muddat almashtiriladi.">
            <SubscriptionForm org={org} plans={plans.filter(p => p.id === r.plan_id)} subscription={{ ...subscription, plan_id: r.plan_id, status: "active", starts_on: today(), ends_on: null }} day={today()} />
          </CreateModal>}
        <ActionForm className="inline" action={dismissUpgrade.bind(null, r.id, org)} submit="So‘rovni yopish" confirm="Obunani o‘zgartirmasdan so‘rov yopilsinmi?" buttonClass="btn-light" /></>
        : <Link className="btn-light" href={"/super-admin/" + r.org_id}>Ko‘rib chiqish</Link>}
    </div>)}
  </section>;
}

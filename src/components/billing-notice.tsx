import Link from "next/link";
import { createAdmin } from "@/lib/supabase/server";
import { date, today } from "@/lib/format";
import { reference, states, type Payment } from "@/lib/payment";

export async function BillingNotice({org}: {org:string}) {
  const db = createAdmin();
  const [subscription, latest] = await Promise.all([
    db.from("saas_subscriptions").select("ends_on").eq("org_id",org).maybeSingle(),
    db.from("saas_payments").select("id,state,decided_at,plan_name").eq("org_id",org)
      .order("created_at",{ascending:false}).limit(1).maybeSingle<Pick<Payment,"id"|"state"|"decided_at"|"plan_name">>(),
  ]);
  const end = subscription.data?.ends_on;
  const left = end ? (Date.parse(end)-Date.parse(today()))/86400000 : Infinity;
  const p = latest.data;
  const recent = p && (p.state==="pending" || (p.decided_at && Date.now()-Date.parse(p.decided_at)<86400000));
  if (!recent && left>7) return null;
  return <aside role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950 print:hidden">
    <div>{p && recent && <p className="font-semibold">{reference(p.id)} · {p.plan_name} · {states[p.state]}{p.state==="rejected" && " — Yordam xizmatiga murojaat qiling."}</p>}
      {left<=7 && <p>Obuna {left===0 ? "bugun" : date(end)+" kuni"} tugaydi.</p>}</div>
    <Link className="btn-light" href="/plan">Mening tarifim</Link>
  </aside>;
}

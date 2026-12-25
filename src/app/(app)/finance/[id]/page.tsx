import {notFound} from "next/navigation";
import Link from "next/link";
import {getSession} from "@/lib/auth";
import {hasPermission} from "@/lib/permissions";
import {PrintButton} from "@/components/print-button";
import {date,money} from "@/lib/format";
import {channels,type Channel} from "@/lib/child-finance";

export default async function Receipt({params}:PageProps<"/finance/[id]">) {
  const {id}=await params;
  const {supabase,access,profile}=await getSession();
  if(!hasPermission(access,"children.view")&&!hasPermission(access,"reports.view")) notFound();
  const [payment,org]=await Promise.all([
    supabase.from("payments").select("child_id,amount,paid_on,method,note,children(first_name,last_name)").eq("id",id)
      .maybeSingle<{child_id:string;amount:number;paid_on:string;method:Channel;note:string;children:{first_name:string;last_name:string}}>(),
    supabase.from("organizations").select("name").eq("id",profile.org_id).maybeSingle()
  ]);
  if(payment.error||org.error) throw Error("Kvitansiyani yuklab bo‘lmadi.");
  const p=payment.data;
  if(!p?.children) notFound();
  return <article className="card mx-auto grid w-full max-w-md gap-5 p-6">
    <header className="text-center"><p className="font-semibold text-indigo-700">{org.data?.name}</p><h1>To‘lov kvitansiyasi</h1>
      <p className="mt-2 break-all font-mono text-xs text-slate-500">{id}</p></header>
    <div className="grid gap-2 border-y border-dashed border-slate-300 py-4">
      <b>{p.children.last_name} {p.children.first_name}</b><span>{date(p.paid_on)} · {channels[p.method]}</span>
      <p className="text-2xl font-bold">{money(p.amount)}</p><p className="break-words text-sm">{p.note}</p>
    </div>
    <p className="text-xs text-slate-500">Bog‘chaning ichki hisob hujjati. Fiskal chek o‘rnini bosmaydi.</p>
    <div className="flex flex-wrap justify-between gap-2 print:hidden">
      <Link className="btn-light" href={hasPermission(access,"children.view")?"/children/"+p.child_id:"/finance"}>Orqaga</Link>
      <PrintButton label="Chop etish / PDF"/>
    </div>
  </article>;
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission, firstAllowedPath } from "@/lib/permissions";
import { fetchAll, getBalances, listChildren, listGroups } from "@/lib/data";
import { channels, financeRange, type Channel } from "@/lib/child-finance";
import { date, money, today } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { PaymentForm } from "../children/payment-form";
import { closeFinance } from "../children/actions";

type Entry={id:string;child_id:string;amount:number;paid_on:string;method:Channel;note:string};

export default async function Finance({searchParams}:PageProps<"/finance">) {
  const {supabase:db,profile,access}=await getSession();
  const reports=hasPermission(access,"reports.view");
  const receive=hasPermission(access,"payments.receive");
  const children=hasPermission(access,"children.view");
  if(!reports&&!receive) redirect(firstAllowedPath(access));
  const params=await searchParams;
  const {scope,period,end}=financeRange(String(params.scope),String(params.date));
  const now=today();
  const q=String(params.q??"").trim().toLowerCase();
  const filter=String(params.show??"all");
  const [kids,groups,balances,entries,expenses,closed]=await Promise.all([
    listChildren(db),listGroups(db),getBalances(db),
    fetchAll<Entry>((a,b)=>db.from("payments").select("id,child_id,amount,paid_on,method,note").gte("paid_on",period).lt("paid_on",end).order("paid_on",{ascending:false}).order("created_at",{ascending:false}).order("id").range(a,b)),
    reports ? fetchAll<{amount:number}>((a,b)=>db.from("expenses").select("amount").gte("spent_on",period).lt("spent_on",end).order("id").range(a,b)) : [],
    reports ? db.from("finance_closes").select("actor_name,kind,period").gte("period",period.slice(0,7)+"-01").order("period").returns<{actor_name:string;kind:string;period:string}[]>() : {data:[],error:null}
  ]);
  if(closed.error) throw Error("Kassa holatini aniqlab bo‘lmadi");
  const lock=closed.data?.find(r=>r.kind==="month" || (scope==="day"&&r.period===period));
  const names=new Map(groups.map(g=>[g.id,g.name]));
  const options=kids.map(k=>({id:k.id,name:k.last_name+" "+k.first_name+" · "+names.get(k.group_id)+" · "+k.phone.slice(-5)+(k.status==="left"?" · Chiqarilgan":"")}));
  const labels=new Map(options.map(k=>[k.id,k.name]));
  const lookup=(id:string)=>(labels.get(id)??"").toLowerCase().includes(q);
  const sums={cash:0,card:0,transfer:0,unknown:0};
  for(const p of entries) sums[p.method]+=p.amount;
  const income=Object.values(sums).reduce((a,b)=>a+b,0);
  const expense=expenses.reduce((a,b)=>a+b.amount,0);
  const cards:[string,number][]=[["Tushum",income],["Naqd",sums.cash],["Karta",sums.card],["O‘tkazma",sums.transfer]];
  if(sums.unknown) cards.push(["Turi ko‘rsatilmagan",sums.unknown]);
  if(reports) cards.push(["Xarajat",expense],["Farq",income-expense]);
  const rows=entries.filter(p=>lookup(p.child_id)||p.id.includes(q));
  const debt=filter==="debt", advance=filter==="advance";
  const people=options.filter(k=>lookup(k.id)&&(advance?balances.get(k.id)?.advance:balances.get(k.id)?.debt));
  return <div className="grid min-w-0 gap-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1>Moliya</h1><p className="text-sm text-slate-500">{scope==="day"?date(period):period.slice(0,7)} · {entries.length} ta to‘lov</p></div>
      {receive && <CreateModal triggerLabel="+ To‘lov olish" title="Kassa"><PaymentForm day={now} kids={options}/></CreateModal>}
    </header>
    <form className="card flex flex-wrap items-end gap-3">
      <label className="label grow">Davr<select className="input" name="scope" defaultValue={scope}><option value="day">Kun</option><option value="month">Tanlangan sana oyi</option></select></label>
      <label className="label min-w-0 grow">Sana<input type="date" required className="input" name="date" max={now} defaultValue={period}/></label>
      <button className="btn">Ko‘rsatish</button>
    </form>
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">{cards.map(([title,value],i)=><div key={title} className={i?"card":"rounded-2xl bg-indigo-700 p-4 text-white"}>
      <p className="text-sm opacity-80">{title}</p><p className="mt-2 break-words text-lg font-bold tabular-nums">{money(value)}</p>
    </div>)}</section>
    {reports && <div className="card flex flex-wrap items-center justify-between gap-3 text-sm">
      {lock ? <p>Yopilgan · {lock.actor_name} · {date(lock.period)}</p> : <>
        <p className="max-w-lg text-slate-600">{scope==="month"&&end>now?"Oyni keyingi oy boshidan yopish mumkin.":"Yopilgandan keyin shu davr tushumi va xarajatlari o‘zgarmaydi. Avval kassani tekshiring."}</p>
        {profile.role==="owner" && (scope==="day"||end<=now) && <ActionForm className="inline" buttonClass="btn-light" action={closeFinance.bind(null,scope,period,income,expense,sums.cash)} submit={scope==="day"?"Kunni yopish":"Oyni yopish"} confirm={(scope==="day"?date(period):period.slice(0,7))+" · Tushum "+money(income)+", xarajat "+money(expense)+". Davrni qayta ochib bo‘lmaydi."+(scope==="month"?" Oldingi oylar ham yopiladi.":"")+" Yopilsinmi?"}/>}
      </>}
    </div>}
    <section className="card grid min-w-0 gap-4">
      <form className="flex flex-wrap gap-2">
        <input type="hidden" name="scope" value={scope}/><input type="hidden" name="date" value={period}/>
        <select className="input sm:w-auto" aria-label="Ro‘yxat" name="show" defaultValue={filter}>
          <option value="all">Davrdagi to‘lovlar</option><option value="debt">Bugungi qarzdorlar</option><option value="advance">Bugungi avanslar</option>
        </select>
        <input className="input min-w-0 grow sm:w-auto" name="q" defaultValue={q} aria-label="Qidiruv" placeholder="Bola, guruh yoki kvitansiya"/>
        <button className="btn-light">Qidirish</button>
      </form>
      {debt||advance ? <>
        <h2>{debt?"O‘tgan oylar qarzi":"Avans"} · {people.length} bola · {money(people.reduce((s,k)=>s+(balances.get(k.id)?.[debt?"debt":"advance"]??0),0))}</h2>
        {people.map(k=><div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-sm" key={k.id}>
          {children?<Link className="font-semibold text-indigo-700" href={"/children/"+k.id}>{k.name}</Link>:k.name}
          <b>{money(balances.get(k.id)?.[debt?"debt":"advance"]??0)}</b>
        </div>)}
      </> : <>
        {!rows.length && <p className="py-6 text-center text-sm text-slate-500">Bu davrda mos to‘lov topilmadi.</p>}
        {rows.map(p=><div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm" key={p.id}>
          <div className="min-w-0 break-words"><b>{labels.get(p.child_id)}</b><p className="text-slate-500">{date(p.paid_on)} · {channels[p.method]} · #{p.id.slice(0,8)} {p.note}</p></div>
          <b className="text-emerald-700">{money(p.amount)}</b><Link className="btn-light" href={"/finance/"+p.id}>Kvitansiya</Link>
        </div>)}
      </>}
    </section>
  </div>;
}

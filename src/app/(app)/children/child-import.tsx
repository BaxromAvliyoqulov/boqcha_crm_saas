"use client";

import {useState} from "react";
import {ActionForm} from "@/components/action-form";
import {CreateModal} from "@/components/create-modal";
import {importChildren} from "./actions";
import {childTemplate,parseSheet} from "@/lib/child-sheet";

async function template(){
  const book=await childTemplate();
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  link.download="Bolalar.xlsx"; link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

function Sheet({groups}:{groups:string[]}) {
  const [rows,setRows]=useState<Record<string,string>[]>([]);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function parse(file?:File) {
    setError("");setRows([]);
    if(!file) return;
    if(file.size>1024*1024) return setError("Fayl 1 MB dan kichik bo‘lsin.");
    setBusy(true);
    try{
      const parsed=await parseSheet(await file.arrayBuffer(),groups);
      if(typeof parsed==="string") return setError(parsed);
      setRows(parsed);
    }catch{setError("Shablondagi ustunlar bilan 200 tagacha bola kiriting.");}
    finally{setBusy(false);}
  }
  return <div className="grid min-w-0 gap-3 text-sm">
    <p>Guruh nomlarini CRM dagidek yozing. Sanalarni matn sifatida kiriting. Biror xato bo‘lsa, butun ro‘yxat saqlanmaydi.</p>
    <button type="button" className="btn-light" onClick={()=>template().catch(()=>setError("Shablonni yuklab bo‘lmadi."))}>Excel shablonini olish</button>
    <input aria-label="Excel fayl" className="input" type="file" disabled={busy} accept=".xlsx" onChange={e=>void parse(e.target.files?.[0])}/>
    {busy && <p>Tekshirilmoqda…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {!!rows.length && <ActionForm action={importChildren} submit={rows.length+" ta bolani saqlash"} closeOnSuccess className="grid gap-3">
      <input type="hidden" name="rows" value={JSON.stringify(rows)}/>
      <ul className="max-h-48 overflow-y-auto">{rows.map((r,i)=><li key={i} className="border-b border-slate-100 py-2">{r.last_name} {r.first_name} · {r.group} · {r.first_bill}</li>)}</ul>
    </ActionForm>}
  </div>;
}
export function ChildImport({groups}:{groups:string[]}) {
  return <CreateModal triggerLabel="Excel orqali qo‘shish" title="Bolalar importi" buttonClass="btn-light" ><Sheet groups={groups}/></CreateModal>;
}

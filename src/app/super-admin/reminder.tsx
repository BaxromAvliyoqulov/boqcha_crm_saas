"use client";

import { useState } from "react";
import { date } from "@/lib/format";

export function Reminder({name,end}:{name:string;end:string}) {
  const [result,setResult] = useState("");
  const message = "Assalomu alaykum! "+name+" uchun Bog‘cha CRM obunasining tugash sanasi — "+date(end)+". Obunani yangilash uchun CRM’dagi tariflar bo‘limiga kiring yoki biz bilan bog‘laning.";
  return <div className="grid gap-2">
    <button className="btn-light" onClick={async()=>{
      try { await navigator.clipboard.writeText(message); setResult("Nusxalandi"); }
      catch { setResult("Matnni tanlab nusxalang"); }
    }}>Eslatma matnini nusxalash</button>
    <span role="status" className="text-xs text-indigo-700">{result}</span>
    {result && result!=="Nusxalandi" && <p className="select-all text-sm">{message}</p>}
  </div>;
}

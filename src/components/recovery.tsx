"use client";

import { useActionState, useState } from "react";
import { issueRecovery } from "@/app/recovery-actions";
import { CreateModal } from "./create-modal";
import { PasswordInput } from "./password-input";

type Props = { target?: "employee" | "owner" | "self"; id?: string };

export function RecoveryCode(props: Props) {
  return <CreateModal title="Parolni tiklash kodi" triggerLabel={props.id ? "Tiklash kodi" : "Zaxira kod olish"} buttonClass="btn-light text-xs">
    <Issue {...props} />
  </CreateModal>;
}

function Issue({target="self", id=""}:Props) {
  const [state, action, pending] = useActionState(issueRecovery.bind(null,target,id), {});
  const [copy, setCopy] = useState("Nusxalash");
  const self = target === "self";
  return <form action={action} className="grid min-w-0 gap-4 text-sm text-slate-700">
    <p>{self ? "Kod 90 kun amal qiladi. Uni xavfsiz joyda saqlang va hech kimga bermang." :
      "Kod 15 daqiqa amal qiladi. Hisob egasining shaxsini tekshirib, kodni faqat o‘ziga bering."}</p>
    {state.code ? <>
      <code className="select-all break-all rounded-xl bg-indigo-50 p-4 text-base font-bold text-indigo-900">{state.code}</code>
      <button type="button" className="btn" onClick={async () => {
        try { await navigator.clipboard.writeText(state.code!); setCopy("Nusxalandi"); }
        catch { setCopy("Kodni belgilab nusxalang"); }
      }}>{copy}</button>
    </> : <>
      <p>Bu bir martalik kod avvalgisini bekor qiladi.</p>
      {self && <label className="label">Joriy parol<PasswordInput name="password" autoComplete="current-password" required /></label>}
      {state.error && <p role="alert" className="text-red-600">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Kutilmoqda…" : "Kod yaratish"}</button>
    </>}
  </form>;
}

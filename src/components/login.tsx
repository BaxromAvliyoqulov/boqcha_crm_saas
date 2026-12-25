"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { signIn } from "@/app/login/actions";
import { signInPlatform } from "@/app/super-admin-login/actions";
import { recover } from "@/app/recovery-actions";
import { ActionForm } from "./action-form";
import { PasswordInput } from "./password-input";

function LoginField() {
  return <label className="label">Login<input className="input" name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Loginingiz" required /></label>;
}

function Reset({platform}:{platform:boolean}) {
  const [state, action, pending] = useActionState(recover.bind(null,platform), {});
  if (state.success) return <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">Parol yangilandi. Yangi parol bilan kiring.</p>;
  return <form action={action} className="grid gap-4">
    <p className="text-sm leading-5 text-slate-600">{platform ? "Oldindan saqlangan zaxira kodingizni kiriting." :
      "Zaxira kodingizni kiriting. Kod yo‘q bo‘lsa, xodimlar bog‘cha egasidan, bog‘cha egalari yordam xizmatidan kod olishi mumkin."}</p>
    <LoginField />
    <label className="label">Tiklash kodi<input className="input" name="code" autoComplete="one-time-code" spellCheck={false} placeholder="Kodni shu yerga joylang" required /></label>
    <label className="label">Yangi parol<PasswordInput name="password" autoComplete="new-password" minLength={8} maxLength={128} placeholder="Kamida 8 ta belgi" required /></label>
    <label className="label">Parolni takrorlang<PasswordInput name="confirm" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
    <button className="btn min-h-12" disabled={pending}>{pending ? "Tekshirilmoqda…" : "Parolni yangilash"}</button>
  </form>;
}

export function Login({platform=false,children}:{platform?:boolean;children:React.ReactNode}) {
  const [reset,setReset] = useState(false);
  return <main className="auth-screen">
    <div className="mx-auto my-auto grid w-full max-w-[420px] gap-5">
      <section className="grid min-w-0 gap-6 rounded-[28px] border border-white bg-white p-5 shadow-xl shadow-indigo-950/5 sm:p-8">
        <header className="grid justify-items-center gap-2 text-center">
          <Image priority src="/icons/icon-192.png" alt="" width={60} height={60} className="mb-1 rounded-2xl" />
          <h1 className="text-2xl font-bold tracking-tight">{reset ? "Parolni tiklash" : platform ? "Super admin" : "Bog‘cha CRM"}</h1>
          {!reset && <p className="text-sm text-slate-500">{platform ? "Platformani boshqarish" : "Hisobingizga kiring"}</p>}
        </header>
        {reset ? <Reset platform={platform}/> :
          <ActionForm className="grid gap-4" action={platform ? signInPlatform : signIn} submit="Kirish">
            <LoginField />
            <label className="label">Parol<PasswordInput name="password" autoComplete="current-password" placeholder="Parolingiz" required /></label>
          </ActionForm>}
        <button type="button" className="-my-2 min-h-11 text-sm font-semibold text-indigo-700" onClick={()=>setReset(!reset)}>
          {reset ? "Kirishga qaytish" : "Parolni unutdingizmi?"}
        </button>
      </section>
      {children}
    </div>
  </main>;
}

import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { signInPlatform } from "./actions";

export default function SuperAdminLoginPage() {
  return <main className="mx-auto grid min-h-screen max-w-sm content-center gap-6 px-4 py-8">
    <div className="grid justify-items-center gap-2 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-950 text-xl font-bold text-white">B</span>
      <h1>Super admin</h1>
      <p className="text-sm text-slate-500">Bog&apos;cha CRM platformasi boshqaruvi</p>
    </div>
    <ActionForm action={signInPlatform} submit="Kirish">
      <label className="label">Login<input className="input" name="login" autoComplete="username" autoCapitalize="none" required /></label>
      <label className="label">Parol<PasswordInput name="password" autoComplete="current-password" required /></label>
    </ActionForm>
    <Link href="/login" className="text-center text-sm font-medium text-slate-500 hover:text-indigo-600">Bog&apos;cha hisobiga kirish</Link>
  </main>;
}

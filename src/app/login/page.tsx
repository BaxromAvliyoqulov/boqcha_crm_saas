import { Support } from "@/components/support";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { signIn } from "./actions";

export default function LoginPage() {
  return (
    <main className="mx-auto grid min-h-screen max-w-sm content-center gap-6 px-4 py-8">
      <div className="grid justify-items-center gap-2 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-xl font-bold text-white shadow-lg shadow-indigo-600/25">
          B
        </span>
        <h1>Bog&apos;cha CRM</h1>
        <p className="text-sm text-slate-500">Bog&apos;cha boshqaruv tizimiga kirish</p>
      </div>
      <ActionForm action={signIn} submit="Kirish">
        <label className="label">
          Login
          <input className="input" name="login" autoComplete="username" autoCapitalize="none" placeholder="admin" required />
        </label>
        <label className="label">
          Parol
          <PasswordInput name="password" autoComplete="current-password" placeholder="••••••••" required />
        </label>
      </ActionForm>
      <Support />
    </main>
  );
}

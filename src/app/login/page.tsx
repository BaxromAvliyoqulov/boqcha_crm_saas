import { ActionForm } from "@/components/action-form";
import { signIn } from "./actions";

export default function LoginPage() {
  return (
    <main className="mx-auto grid min-h-screen max-w-sm content-center gap-4 p-4">
      <h1 className="text-center">Bog&apos;cha CRM</h1>
      <ActionForm action={signIn} submit="Kirish">
        <label className="label">
          Login
          <input className="input" name="login" autoComplete="username" autoCapitalize="none" required />
        </label>
        <label className="label">
          Parol
          <input className="input" name="password" type="password" autoComplete="current-password" required />
        </label>
      </ActionForm>
    </main>
  );
}

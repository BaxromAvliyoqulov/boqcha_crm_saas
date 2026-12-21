import { Support } from "@/components/support";
import { Upgrade } from "@/components/upgrade";
import { createAdmin } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { accountStatus } from "@/lib/saas";
import { signOut } from "../login/actions";

export default async function SubscriptionStatusPage() {
  const db = await createClient();
  const status = await accountStatus(db);
  if (status === "tenant") redirect("/");
  if (status === "platform") redirect("/super-admin");
  if (status === "denied") redirect("/login?error=access");
  const user = status === "expired" ? (await db.auth.getUser()).data.user : null;
  const owner = user && (await createAdmin().from("profiles").select("id").eq("id", user.id).eq("role", "owner").eq("access_enabled", true).maybeSingle()).data;
  const title = status === "expired" ? "Obuna muddati tugagan" : status === "pending" ? "Obuna hali boshlanmagan" : "Bog'cha obunasi to'xtatilgan";
  return <main className="mx-auto grid min-h-screen max-w-md content-center gap-5 px-5">
    <div className="card grid gap-4 p-6">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-100 text-amber-700 text-xl font-bold">!</span>
      <h1>{title}</h1>
      <p className="text-sm text-slate-600">Bog&apos;cha CRM xizmatidan foydalanishni davom ettirish uchun bog&apos;cha egasi yoki xizmat administratoriga murojaat qiling.</p>
      {owner && <Upgrade />}
      <form action={signOut}><button className="btn-light w-full">Chiqish</button></form>
    </div>
    <Support />
    </main>;
}

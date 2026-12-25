import { RecoveryCode } from "@/components/recovery";
import { requirePlatformAdmin } from "@/lib/saas";
import { signOutPlatform } from "../super-admin-login/actions";
import { Navigation } from "./navigation";
import "./platform.css";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const { admin } = await requirePlatformAdmin();
  return <div className="platform min-h-screen bg-slate-50">
    <aside className="flex items-center justify-between bg-slate-950 px-4 py-2 text-white md:fixed md:inset-y-0 md:flex md:w-60 md:flex-col md:items-stretch md:justify-start md:overflow-y-auto md:p-5">
      <div className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-xl bg-indigo-500 font-bold">B</span><div><p className="text-sm font-bold">Bog‘cha CRM</p><p className="text-xs text-slate-400">Super admin</p></div></div>
      <Navigation/>
      <details className="group md:mt-auto md:pt-6">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm"><span className="max-w-32 truncate">{admin.full_name}</span><span aria-hidden="true" className="group-open:rotate-180">⌄</span></summary>
        <div className="absolute right-3 z-50 grid gap-3 rounded-2xl bg-slate-900 p-4 shadow-xl md:static md:px-2">
          <RecoveryCode/>
          <form action={signOutPlatform}><button className="min-h-11 w-full rounded-xl border border-slate-600 px-3 text-sm">Chiqish</button></form>
        </div>
      </details>
    </aside>
    <main className="mx-auto grid max-w-[1600px] grid-cols-1 gap-4 px-3 py-5 pb-[calc(5rem+env(safe-area-inset-bottom))] md:ml-60 md:gap-5 md:p-6">{children}</main>
  </div>;
}

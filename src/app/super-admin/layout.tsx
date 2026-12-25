import { RecoveryCode } from "@/components/recovery";
import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/saas";
import { signOutPlatform } from "../super-admin-login/actions";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const { admin } = await requirePlatformAdmin();
  return <div className="min-h-screen bg-slate-50">
    <aside className="border-b border-slate-800 bg-slate-950 px-4 py-4 text-slate-100 md:fixed md:inset-y-0 md:w-64 md:border-b-0 md:px-5 md:py-7">
      <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-500 font-bold">B</span><div><p className="font-bold">Bog&apos;cha CRM</p><p className="text-xs text-slate-400">Super admin</p></div></div>
      <nav className="mt-5 flex flex-wrap gap-2 md:mt-9 md:grid">
        <Link className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800" href="/super-admin">Dashboard</Link>
        <Link className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800" href="/super-admin?tab=orgs">Bog&apos;chalar</Link>
        <Link className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800" href="/super-admin?tab=plans">Tariflar</Link>
        <Link className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800" href="/super-admin/payments">To‘lovlar</Link>
        <Link className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800" href="/super-admin/bot">Bot adminlari</Link>
        <RecoveryCode />
      </nav>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-800 pt-4 md:absolute md:right-5 md:bottom-6 md:left-5"><div className="min-w-0"><p className="truncate text-sm font-semibold">{admin.full_name}</p><p className="text-xs text-slate-400">Platforma administratori</p></div><form action={signOutPlatform}><button className="rounded-lg border border-slate-700 px-2 py-2 text-xs hover:bg-slate-800">Chiqish</button></form></div>
    </aside>
    <main className="mx-auto grid grid-cols-1 max-w-[1600px] gap-5 px-4 py-6 md:ml-64 md:px-8 md:py-8">{children}</main>
  </div>;
}

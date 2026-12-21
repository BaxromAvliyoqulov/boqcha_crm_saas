import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { requireOwner } from "@/lib/auth";
import { listAccessRoles, listStaffAccounts } from "@/lib/staff";
import { toggleRole } from "./actions";
import { RoleForm } from "./role-form";

export default async function RolesPage({ searchParams }: PageProps<"/roles">) {
  const { supabase } = await requireOwner("roles.manage");
  const params = await searchParams;
  const [roles, accounts] = await Promise.all([listAccessRoles(supabase), listStaffAccounts(supabase)]);
  const creating = params.new === "1";
  const selected = creating ? undefined : roles.find((r) => r.id === params.role) ?? roles.find((r) => r.active);

  return <div className="grid gap-5">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
      <div><h1>Rollar va ruxsatlar</h1><p className="mt-1 text-sm text-slate-500">Bog&apos;changiz xodimlari qaysi bo&apos;lim va amallardan foydalanishini belgilang.</p></div>
      <Link href="/roles?new=1" className="btn">+ Yangi rol</Link>
    </header>
    <div className="grid gap-4 lg:grid-cols-[minmax(230px,320px)_minmax(0,1fr)] lg:items-start">
      <section className="card grid gap-2 p-3 lg:sticky lg:top-4">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-3">
          <h2 className="font-semibold text-indigo-900">Egasi</h2><p className="mt-1 text-xs text-indigo-700">Barcha ruxsatlar · Himoyalangan</p>
        </div>
        {roles.map((role) => {
          const count = accounts.filter((a) => a.access_role_id === role.id).length;
          return <Link key={role.id} href={`/roles?role=${role.id}`} aria-current={selected?.id === role.id ? "page" : undefined}
            className={`grid gap-1 rounded-xl border p-3 ${selected?.id === role.id ? "border-indigo-300 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
            <div className="flex items-center justify-between gap-2"><b className="break-words text-sm">{role.name}</b>{!role.active && <span className="rounded-full bg-slate-100 px-2 py-1 text-xs">Arxiv</span>}</div>
            <p className="text-xs text-slate-500">{count} xodim · {role.permissions.length} ruxsat</p>
          </Link>;
        })}
      </section>
      <section className="card grid gap-4 p-4 sm:p-5">
        <header className="flex items-center justify-between gap-3"><h2>{selected ? selected.name : "Yangi rol"}</h2>
          {selected && !selected.system_key && <ActionForm action={toggleRole.bind(null, selected.id, !selected.active)} submit={selected.active ? "Arxivlash" : "Faollashtirish"}
            confirm={selected.active ? "Rol arxivlansinmi?" : undefined} buttonClass="btn-light text-xs" className="inline" />}
        </header>
        <RoleForm key={selected?.id ?? "new"} role={selected} />
      </section>
    </div>
  </div>;
}

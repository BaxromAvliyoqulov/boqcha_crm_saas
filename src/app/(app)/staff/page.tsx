import { RecoveryCode } from "@/components/recovery";
import { Upgrade } from "@/components/upgrade";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { PasswordInput } from "@/components/password-input";
import { hasPlanFeature } from "@/lib/plan-features";
import { resourceQuota } from "@/lib/plan-quota";
import { quotaFull, QuotaNotice } from "@/components/quota-notice";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { listGroups } from "@/lib/data";
import { listEmployees, type Employee } from "@/lib/expense-management";
import { money } from "@/lib/format";
import { listAccessRoles, listEmployeePositions, listStaffAccounts, listStaffGroupLinks, type EmployeePosition } from "@/lib/staff";
import { EmployeeForm } from "../expenses/finance-forms";
import { toggleEmployee } from "../expenses/actions";
import { addPosition, removeStaffAccount, renamePosition, resetStaffPassword, togglePosition } from "./actions";
import { StaffAccessForm } from "./access-form";

function PositionSettings({ positions, employees, canManage }: { positions: EmployeePosition[]; employees: Employee[]; canManage: boolean }) {
  return (
    <section className="card grid gap-4 p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h2>Lavozimlar katalogi</h2><p className="mt-1 text-sm text-slate-500">Bog&apos;changizdagi lavozimlarni yarating va boshqaring.</p></div>
        {canManage && <CreateModal triggerLabel="+ Yangi lavozim" title="Yangi lavozim">
          <ActionForm action={addPosition} submit="Lavozimni qo'shish" className="grid gap-3" closeOnSuccess>
            <label className="label">Lavozim nomi<input className="input" name="name" required maxLength={80} placeholder="Masalan: Musiqa rahbari" /></label>
          </ActionForm>
        </CreateModal>}
      </header>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {positions.map((position) => {
          const count = employees.filter((e) => e.position_id === position.id && e.active).length;
          return (
            <article key={position.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><h3 className="break-words font-semibold text-slate-900">{position.name}</h3><p className="mt-1 text-xs text-slate-500">{count} nafar faol xodim</p></div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${position.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{position.active ? "Faol" : "Arxiv"}</span>
              </div>
              {canManage && <div className="flex flex-wrap gap-2">
                <CreateModal triggerLabel="Tahrirlash" title="Lavozim nomini tahrirlash" buttonClass="btn-light px-2.5 py-1.5 text-xs">
                  <ActionForm action={renamePosition.bind(null, position.id)} submit="Saqlash" className="grid gap-3" closeOnSuccess>
                    <label className="label">Lavozim nomi<input className="input" name="name" required defaultValue={position.name} maxLength={80} /></label>
                  </ActionForm>
                </CreateModal>
                <ActionForm action={togglePosition.bind(null, position.id, !position.active)} submit={position.active ? "Arxivlash" : "Faollashtirish"}
                  confirm={position.active ? "Lavozim yangi tanlovlardan yashiriladi, avval biriktirilgan xodimlarda saqlanadi." : undefined} className="inline" buttonClass="btn-light px-2.5 py-1.5 text-xs" />
              </div>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SummaryCard({ label, value, tone = "slate" }: { label: string; value: string | number; tone?: "slate" | "indigo" | "emerald" | "amber" }) {
  const colors = {
    slate: "bg-white border-slate-200 text-slate-800",
    indigo: "bg-indigo-50/70 border-indigo-100 text-indigo-800",
    emerald: "bg-emerald-50/70 border-emerald-100 text-emerald-800",
    amber: "bg-amber-50/70 border-amber-100 text-amber-800",
  };
  return <div className={`min-w-0 rounded-2xl border p-3.5 shadow-sm sm:p-4 ${colors[tone]}`}>
    <p className="text-xs font-semibold opacity-80">{label}</p>
    <p className="mt-2 break-words text-xl font-bold tabular-nums">{value}</p>
  </div>;
}

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const { supabase, access, profile } = await requirePermission("staff.view");
  const canManage = hasPermission(access,"staff.manage");
  const owner = profile.role === "owner" && hasPlanFeature(access, "staff.accounts");
  const params = await searchParams;
  const tab = params.tab === "positions" ? "positions" : "employees";
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const positionId = typeof params.position === "string" ? params.position : "";
  const status = params.status === "archived" || params.status === "all" ? params.status : "active";
  const [employees, positions, accounts, groups, links, roles, quota] = await Promise.all([
    listEmployees(supabase), listEmployeePositions(supabase), listStaffAccounts(supabase),
    listGroups(supabase), listStaffGroupLinks(supabase), listAccessRoles(supabase),
    canManage ? resourceQuota(supabase, "employees") : Promise.resolve(null),
  ]);
  const roleById = new Map(roles.map((role) => [role.id, role]));
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const active = employees.filter((e) => e.active);
  const accountEnabled = active.filter((e) => e.profile_id && accountById.get(e.profile_id)?.access_enabled);
  const unassigned = accountEnabled.filter((e) => roleById.get(accountById.get(e.profile_id!)?.access_role_id ?? "")?.group_scope !== "all" && !links.some((link) => link.profile_id === e.profile_id)).length;
  const visible = employees.filter((e) => {
    const account = e.profile_id ? accountById.get(e.profile_id) : undefined;
    const match = !q || [e.full_name, e.position, account?.login ?? ""].some((value) => value.toLowerCase().includes(q));
    return match && (!positionId || e.position_id === positionId) && (status === "all" || e.active === (status === "active"));
  });
  const activePositions = positions.filter((position) => position.active);

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div><h1>Xodimlar</h1><p className="mt-0.5 text-sm text-slate-500">Xodimlar, lavozimlar, kirish huquqlari va maosh</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPermission(access,"expenses.view") && <Link href="/expenses?tab=salary" className="btn-light">Maosh hisob-kitobi</Link>}
          {profile.role === "owner" && hasPlanFeature(access, "roles.manage") && <Link href="/roles" className="btn-light">Rollar va ruxsatlar</Link>}
          {canManage && !quotaFull(quota) && activePositions.length > 0 && <CreateModal triggerLabel="+ Yangi xodim" title="Yangi xodim" subtitle="Lavozim va maoshni belgilang. Kirish huquqi xodim kartasidan sozlanadi.">
            <EmployeeForm positions={positions} />
          </CreateModal>}
        </div>
      </header>
      {profile.role === "owner" && !owner && <div><Upgrade feature="staff.accounts" label="Xodimlarga login berish" hint="Xodimlar o‘z loginlari bilan ishlashi uchun mos tarifni tanlang." /></div>}
      <QuotaNotice quota={quota} owner={profile.role === "owner"} />

      <nav aria-label="Xodimlar bo'limlari" className="flex gap-1 rounded-2xl border border-slate-200 bg-white p-1.5">
        <Link href="/staff" aria-current={tab === "employees" ? "page" : undefined} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === "employees" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"}`}>Xodimlar ro&apos;yxati</Link>
        <Link href="/staff?tab=positions" aria-current={tab === "positions" ? "page" : undefined} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === "positions" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"}`}>Lavozimlar</Link>
      </nav>

      {tab === "positions" ? <PositionSettings positions={positions} employees={employees} canManage={canManage} /> : <>
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryCard label="Faol xodimlar" value={`${active.length} nafar`} tone="indigo" />
          <SummaryCard label="Tizimga kiradiganlar" value={`${accountEnabled.length} nafar`} tone="emerald" />
          <SummaryCard label="Guruh biriktirilmagan" value={`${unassigned} nafar`} tone="amber" />
          <SummaryCard label="Faol xodimlar oyligi" value={money(active.reduce((sum, e) => sum + e.monthly_salary, 0))} />
        </section>
        <section className="card grid gap-4 p-3 sm:p-4">
          <header className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2>Xodimlar ro&apos;yxati</h2><span className="text-sm text-slate-500">{visible.length} ta xodim</span>
          </header>
          <form className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <input name="q" aria-label="Xodim qidirish" defaultValue={typeof params.q === "string" ? params.q : ""} placeholder="Ism, lavozim yoki login..." className="input col-span-2 min-w-0 sm:w-64" />
            <select name="position" aria-label="Lavozim bo'yicha filtrlash" defaultValue={positionId} className="input min-w-0 sm:w-44">
              <option value="">Barcha lavozimlar</option>{positions.map((p) => <option value={p.id} key={p.id}>{p.name}{!p.active && " (arxiv)"}</option>)}
            </select>
            <select name="status" aria-label="Xodim holati" defaultValue={status} className="input min-w-0 sm:w-40">
              <option value="active">Faol xodimlar</option><option value="archived">Arxivlangan</option><option value="all">Barchasi</option>
            </select>
            <button className="btn-light">Qidirish</button>
            {(q || positionId || status !== "active") && <Link href="/staff" className="btn-light">Tozalash</Link>}
          </form>
          {!activePositions.length && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Xodim qo&apos;shish uchun avval <Link className="font-semibold underline" href="/staff?tab=positions">faol lavozim yarating</Link>.</p>}
          {visible.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((employee) => {
                const account = employee.profile_id ? accountById.get(employee.profile_id) : undefined;
                const assigned = links.filter((l) => l.profile_id === employee.profile_id).map((l) => l.group_id);
                const groupNames = groups.filter((g) => assigned.includes(g.id)).map((g) => g.name);
                const assignedRole = account?.access_role_id ? roleById.get(account.access_role_id) : undefined;
                const enabled = !!account?.access_enabled && employee.active && !!assignedRole?.active;
                const roleLabel = !enabled ? account ? "Kirish bloklangan" : "Kirish huquqi yo'q"
                  : assignedRole?.name ?? "Rol belgilanmagan";
                return <article key={employee.id} className="flex min-w-0 flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <header className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-lg font-bold text-indigo-700">{employee.full_name.slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-base font-bold text-slate-900">{employee.full_name}</h3>
                      <p className="mt-0.5 break-words text-sm text-slate-500">{employee.position}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${employee.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{employee.active ? "Faol" : "Arxiv"}</span>
                  </header>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50/80 p-3">
                    <div className="min-w-0"><p className="text-xs text-slate-500">Oylik maosh</p><p className="mt-0.5 break-words text-sm font-bold text-slate-900">{employee.monthly_salary ? money(employee.monthly_salary) : "Belgilanmagan"}</p></div>
                    <div><p className="text-xs text-slate-500">To&apos;lov kuni</p><p className="mt-0.5 font-semibold text-slate-900">{employee.pay_day}-kun</p></div>
                  </div>
                  <div className="grid gap-1.5 border-b border-slate-100 pb-3">
                    <span className={`w-fit rounded-full px-2 py-1 text-xs font-semibold ${enabled ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{roleLabel}</span>
                    {account && <p className="break-words text-sm text-slate-500">@{account.login}</p>}
                    {account && <p className={`break-words text-xs ${enabled && !groupNames.length ? "font-medium text-amber-700" : "text-slate-500"}`}>{assignedRole?.group_scope === "all" ? "Barcha guruhlar" : groupNames.length ? groupNames.join(", ") : "Guruh biriktirilmagan"}</p>}
                  </div>
                  <div className="mt-auto grid grid-cols-2 gap-2">
                    {canManage && <CreateModal triggerLabel="Tahrirlash" title={employee.full_name} buttonClass="btn-light px-2.5 text-xs"><EmployeeForm employee={employee} positions={positions} /></CreateModal>}
                    {owner && (employee.active ? <CreateModal triggerLabel={account ? "Rol va ruxsat" : "Rol berish"} title={`${employee.full_name} — kirish huquqlari`} buttonClass="btn px-2.5 text-xs">
                      <StaffAccessForm employee={employee} account={account} groups={groups} assigned={assigned} roles={roles} />
                    </CreateModal> : <span className="rounded-xl bg-slate-50 p-2 text-center text-xs text-slate-500">Kirish huquqi o&apos;chiq</span>)}
                    {owner && account && account.access_enabled && <RecoveryCode target="employee" id={account.id} />}
                    {owner && account && <CreateModal triggerLabel="Parolni yangilash" title={`${employee.full_name} — yangi parol`} buttonClass="btn-light px-2.5 text-xs">
                      <ActionForm action={resetStaffPassword.bind(null, employee.id)} submit="Parolni saqlash" className="grid gap-3" closeOnSuccess>
                        <label className="label">Yangi parol<PasswordInput name="password" autoComplete="new-password" minLength={8} required /></label>
                      </ActionForm>
                    </CreateModal>}
                    {canManage && <ActionForm action={toggleEmployee.bind(null, employee.id, !employee.active)} submit={employee.active ? "Arxivlash" : "Faollashtirish"}
                      confirm={employee.active ? "Xodim arxivlanadi, kirishi bloklanadi va keyingi oylarda maosh hisoblanmaydi. Tarix saqlanadi." : undefined}
                      className="grid" buttonClass="btn-light px-2.5 text-xs" />}
                    {owner && account && <ActionForm action={removeStaffAccount.bind(null, employee.id)} submit="Kirish hisobini o'chirish"
                      confirm="Xodimning login hisobi o'chirilsinmi? Xodim, maosh va to'lov tarixi saqlanadi."
                      className="col-span-2 grid" buttonClass="btn-danger px-2.5 text-xs" />}
                  </div>
                </article>;
              })}
            </div>
          ) : <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
            {employees.length ? "Filtrga mos xodim topilmadi." : "Hali xodim qo'shilmagan. Yangi xodim yaratishdan boshlang."}
          </div>}
        </section>
      </>}
    </div>
  );
}

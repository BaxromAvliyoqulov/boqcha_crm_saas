import Link from "next/link";
import { money } from "@/lib/format";
import { listEmployees } from "@/lib/expense-management";
import { EmployeeForm } from "../expenses/finance-forms";
import { toggleEmployee } from "../expenses/actions";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { NameInput } from "@/components/name-input";
import { PasswordInput } from "@/components/password-input";
import { requireOwner } from "@/lib/auth";
import { createTeacher, deleteTeacher, saveTeacher } from "./actions";

export default async function StaffPage() {
  const { supabase } = await requireOwner();
  const [teachersRes, linksRes, employees] = await Promise.all([
    supabase.from("profiles").select("id, full_name, login, can_take_payments").eq("role", "teacher").order("full_name"),
    supabase.from("group_staff").select("group_id, profile_id"),
    listEmployees(supabase),
  ]);

  const teachers = teachersRes.data ?? [];
  const links = linksRes.data ?? [];
  const canPayCount = teachers.filter((t) => t.can_take_payments).length;
  const assignedCount = new Set(links.map((l) => l.profile_id)).size;

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <h1>Xodimlar</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Xodimlar, oylik maosh va tizimga kirish huquqlari
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CreateModal triggerLabel="+ Yangi xodim" title="Yangi xodim" subtitle="Kirish hisobi talab qilinmaydigan xodim">
            <EmployeeForm />
          </CreateModal>
          <CreateModal
          triggerLabel="+ Yangi tarbiyachi"
          title="Yangi tarbiyachi qo'shish"
          subtitle="Tarbiyachi faqat o'ziga biriktirilgan guruhlarni ko'radi"
        >
          <ActionForm action={createTeacher} submit="Tarbiyachini saqlash" reset className="grid gap-3">
            <label className="label">Ism familiya<NameInput name="full_name" placeholder="Masalan: Dilnoza Aliyeva" required /></label>
            <label className="label">Login<input className="input" name="login" autoCapitalize="none" autoComplete="off" placeholder="dilnoza" required /></label>
            <label className="label">Parol (kamida 8 belgi)<PasswordInput name="password" autoComplete="new-password" minLength={8} required /></label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 text-sm font-medium text-slate-700">
              <input type="checkbox" name="can_take_payments" className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
              To&apos;lov qabul qila oladi
            </label>
          </ActionForm>
        </CreateModal>
        </div>
      </header>

      <section className="card grid gap-4 p-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Xodimlar va maosh sozlamalari</h2>
            <p className="mt-1 text-sm text-slate-500">Tarbiyachi, oshpaz, farrosh va boshqa xodimlarning oyligi.</p>
          </div>
          <Link href="/expenses?tab=salary" className="btn-light text-xs">Maosh hisob-kitobi →</Link>
        </header>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3">
            <p className="text-xs font-semibold text-indigo-700">Faol xodimlar</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-indigo-900">{employees.filter((e) => e.active).length} ta</p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <p className="text-xs font-semibold text-emerald-700">Jami kelishilgan oylik</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-900">{money(employees.filter((e) => e.active).reduce((sum, e) => sum + e.monthly_salary, 0))}</p>
          </div>
        </div>
        {employees.length ? <div className="overflow-x-auto"><table className="table min-w-[580px]">
          <thead><tr><th>Xodim</th><th>Lavozim</th><th>Oylik maosh</th><th>To&apos;lov kuni</th><th>Holat</th><th>Amal</th></tr></thead>
          <tbody>{employees.map((e) => <tr key={e.id}>
            <td><b className="text-slate-900">{e.full_name}</b>{e.profile_id && <p className="text-xs text-slate-500">Kirish hisobi bor</p>}</td>
            <td className="text-slate-600">{e.position}</td>
            <td className="font-semibold whitespace-nowrap tabular-nums">{e.monthly_salary ? money(e.monthly_salary) : "Belgilanmagan"}</td>
            <td className="whitespace-nowrap">{e.pay_day}-kun</td>
            <td><span className={`rounded-full px-2 py-1 text-xs font-semibold ${e.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{e.active ? "Faol" : "Arxiv"}</span></td>
            <td><div className="flex flex-wrap gap-1">
              <CreateModal triggerLabel="Tahrirlash" title={e.full_name} buttonClass="btn-light px-2.5 py-1.5 text-xs"><EmployeeForm employee={e} /></CreateModal>
              <ActionForm action={toggleEmployee.bind(null, e.id, !e.active)} submit={e.active ? "Arxivlash" : "Faollashtirish"}
                confirm={e.active ? "Keyingi oylarda maosh hisoblanmasinmi? Hisoblangan maosh va kirish huquqi saqlanadi." : undefined}
                className="inline" buttonClass="btn-light px-2.5 py-1.5 text-xs" />
            </div></td>
          </tr>)}</tbody>
        </table></div> : <p className="rounded-xl border border-dashed border-slate-200 py-7 text-center text-sm text-slate-500">Hali xodimlar yo&apos;q.</p>}
      </section>

      <div className="flex items-center justify-between gap-2">
        <div><h2>Tarbiyachilar va kirish huquqlari</h2><p className="text-xs text-slate-500">Tizimga kiradigan tarbiyachilar, guruhlar va ruxsatlar.</p></div>
      </div>

      {/* test.me-style watermark KPI cards */}
      <section className="grid grid-cols-3 gap-3">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-indigo-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(79,70,229,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-indigo-500/10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m17 11 2 2 4-4" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m17 11 2 2 4-4" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-indigo-600">Jami</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">{teachers.length}</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(16,185,129,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-emerald-500/10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-emerald-600">To&apos;lov huquqi</p>
            <p className="text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">{canPayCount}</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-sky-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(14,165,233,0.06)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-sky-500/10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-md shadow-sky-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-sky-600">Guruhda</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">{assignedCount}</p>
          </div>
        </div>
      </section>

      {teachers.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
          {teachers.map((t) => {
            const gCount = links.filter((l) => l.profile_id === t.id).length;
            return (
              <section key={t.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700">
                    {t.full_name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-bold text-slate-900">{t.full_name}</h2>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">@{t.login}</span>
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700 tabular-nums">{gCount} guruh</span>
                      {t.can_take_payments && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">To&apos;lov</span>
                      )}
                    </div>
                  </div>
                </div>

                <ActionForm action={saveTeacher.bind(null, t.id)} submit="Saqlash" className="grid gap-3">
                  <label className="label">Ism familiya<NameInput name="full_name" defaultValue={t.full_name} required /></label>
                  <label className="label">Yangi parol (ixtiyoriy)<PasswordInput name="password" autoComplete="new-password" placeholder="O'zgartirish shart emas" /></label>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 text-sm font-medium text-slate-700">
                    <input type="checkbox" name="can_take_payments" defaultChecked={t.can_take_payments} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                    To&apos;lov qabul qila oladi
                  </label>
                </ActionForm>

                <ActionForm
                  action={deleteTeacher.bind(null, t.id)}
                  submit="Hisobni o'chirish"
                  confirm={`${t.full_name} hisobi o'chirilsinmi?`}
                  className="border-t border-slate-100 pt-3"
                  buttonClass="btn-danger w-full"
                />
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card grid justify-items-center gap-2 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">Hali tarbiyachi qo&apos;shilmagan.</p>
          <p className="text-xs text-slate-400">Yuqoridagi &quot;+ Yangi tarbiyachi&quot; tugmasidan qo&apos;shing.</p>
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { CreateModal } from "@/components/create-modal";
import { resourceQuota } from "@/lib/plan-quota";
import { quotaFull, QuotaNotice } from "@/components/quota-notice";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { fetchAll, listGroups } from "@/lib/data";
import { listStaffGroupLinks } from "@/lib/staff";
import { createGroup, deleteGroup, saveGroup } from "./actions";

export default async function GroupsPage() {
  const { supabase, access, profile } = await requirePermission("groups.view");
  const canManage = hasPermission(access, "groups.manage");
  const [groups, counts, teachers, links, quota] = await Promise.all([
    listGroups(supabase),
    supabase.rpc("group_child_counts"),
    fetchAll<{ id: string; full_name: string; access_enabled: boolean }>((a, b) => supabase.from("profiles").select("id,full_name,access_enabled").eq("role", "teacher").order("full_name").order("id").range(a, b)),
    listStaffGroupLinks(supabase),
    canManage ? resourceQuota(supabase, "groups") : Promise.resolve(null),
  ]);

  const enabledIds = new Set(teachers.filter((t) => t.access_enabled).map((t) => t.id));
  if (counts.error) throw new Error(counts.error.message);
  const childCountByGroup = new Map<string, number>((counts.data ?? []).map((c: { group_id: string; child_count: number }) => [c.group_id, Number(c.child_count)]));
  const activeChildrenCount = [...childCountByGroup.values()].reduce((sum, count) => sum + count, 0);
  const totalAssignedTeachers = new Set(links.filter((l) => enabledIds.has(l.profile_id)).map((l) => l.profile_id)).size;

  return (
    <div className="grid gap-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <h1>Guruhlar</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Guruh yaratish, nomini tahrirlash va xodimlarni biriktirish
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPermission(access, "staff.view") && <Link href="/staff" className="btn-light">Xodimlar</Link>}
          {canManage && !quotaFull(quota) && <CreateModal
            triggerLabel="+ Yangi guruh"
            title="Yangi guruh yaratish"
            subtitle="Guruh nomini kiriting — keyin xodim biriktirish mumkin"
          >
            <ActionForm action={createGroup} submit="Guruhni saqlash" reset className="grid gap-3">
              <label className="label">
                Guruh nomi
                <input className="input" name="name" placeholder="Masalan: Kichik guruh (Quyoshcha)" required />
              </label>
            </ActionForm>
          </CreateModal>}
        </div>
      </header>
      <QuotaNotice quota={quota} owner={profile.role === "owner"} />

      {/* test.me-style watermark KPI cards */}
      <section className="grid grid-cols-3 gap-3">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-indigo-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(79,70,229,0.06)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-indigo-500/10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-indigo-600">Guruhlar</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">{groups.length}</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(16,185,129,0.06)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-emerald-500/10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-emerald-600">Faol bolalar</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">{activeChildrenCount}</p>
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-sky-200/70 bg-white p-4 shadow-[0_2px_10px_rgba(14,165,233,0.06)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-sky-500/10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="m17 11 2 2 4-4" />
          </svg>
          <span className="relative z-10 flex h-9 w-9 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-md shadow-sky-500/25">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="m17 11 2 2 4-4" />
            </svg>
          </span>
          <div className="relative z-10 mt-3">
            <p className="text-xs font-semibold text-sky-600">Guruh xodimlari</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
              {totalAssignedTeachers} / {enabledIds.size}
            </p>
          </div>
        </div>
      </section>

      {/* Scalable Fluid Group Cards Grid */}
      {groups.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
          {groups.map((g) => {
            const kidsCount = childCountByGroup.get(g.id) ?? 0;
            const assignedCount = links.filter((l) => l.group_id === g.id && enabledIds.has(l.profile_id)).length;
            return (
              <section
                key={g.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-bold text-slate-900">{g.name}</h2>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 tabular-nums">
                        {kidsCount} bola
                      </span>
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700 tabular-nums">
                        {assignedCount} faol xodim
                      </span>
                    </div>
                  </div>
                  {hasPermission(access, "children.view") && <Link href={`/children?group=${g.id}`} className="text-xs font-semibold text-indigo-600 hover:underline">
                    Bolalar →
                  </Link>}
                </div>

                {canManage ? <><ActionForm action={saveGroup.bind(null, g.id)} submit="Saqlash" className="grid gap-3">
                  <label className="label">
                    Guruh nomi
                    <input className="input" name="name" defaultValue={g.name} required />
                  </label>
                  <div className="grid gap-1.5">
                    <p className="text-xs font-semibold text-slate-500">Biriktirilgan xodimlar</p>
                    {teachers.length > 0 ? (
                      <div className="grid max-h-40 gap-1.5 overflow-y-auto pr-1">
                        {teachers.map((t) => (
                          <label
                            key={t.id}
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40"
                          >
                            <input
                              type="checkbox"
                              name="staff"
                              value={t.id}
                              defaultChecked={links.some((l) => l.group_id === g.id && l.profile_id === t.id)}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            <span className="min-w-0 flex-1 truncate">{t.full_name}</span>{!t.access_enabled && <span className="shrink-0 text-xs text-amber-700">Kirish bloklangan</span>}
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs text-slate-500">
                        Hali kirish huquqli xodim qo&apos;shilmagan.{" "}
                        <Link href="/staff" className="font-semibold text-indigo-600 underline">Qo&apos;shish</Link>
                      </p>
                    )}
                  </div>
                </ActionForm>

                <ActionForm
                  action={deleteGroup.bind(null, g.id)}
                  submit="Guruhni o'chirish"
                  confirm={`"${g.name}" guruhi o'chirilsinmi?`}
                  className="border-t border-slate-100 pt-3"
                  buttonClass="btn-danger w-full"
                /></> : <p className="text-sm text-slate-500">{teachers.filter((t) => links.some((l) => l.group_id === g.id && l.profile_id === t.id)).map((t) => t.full_name).join(", ") || "Xodim biriktirilmagan"}</p>}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card grid justify-items-center gap-2 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">Hali birorta guruh yaratilmagan.</p>
          {canManage && <p className="text-xs text-slate-400">Yuqoridagi maydondan birinchi guruhni qo&apos;shing.</p>}
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { CustomSelect } from "@/components/custom-select";
import { PasswordInput } from "@/components/password-input";
import type { Employee } from "@/lib/expense-management";
import type { Group } from "@/lib/data";
import type { AccessRole, StaffAccount } from "@/lib/staff";
import { saveStaffAccess } from "./actions";

export function StaffAccessForm({ employee, account, groups, assigned, roles }: {
  employee: Employee; account?: StaffAccount; groups: Group[]; assigned: string[]; roles: AccessRole[];
}) {
  const available = roles.filter((r) => r.active);
  const [role, setRole] = useState(account ? account.access_enabled ? account.access_role_id ?? "disabled" : "disabled"
    : available.find((r) => r.system_key === "teacher")?.id ?? available[0]?.id ?? "disabled");
  const selectedRole = available.find((r) => r.id === role);
  const enabled = !!selectedRole;
  const allGroups = selectedRole?.group_scope === "all";
  return (
    <ActionForm action={saveStaffAccess.bind(null, employee.id)} submit="Rol va ruxsatlarni saqlash" closeOnSuccess className="grid gap-4">
      <div className="label">Tizim roli
        <CustomSelect name="access_role" ariaLabel="Tizim roli" value={role} onChange={setRole}
          options={[{ value: "disabled", label: "Kirish huquqi yo'q" }, ...available.map((r) => ({ value: r.id, label: r.name }))]} />
      </div>
      {account && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><span className="text-xs text-slate-500">Login</span><p className="font-semibold">@{account.login}</p></div>}
      {!account && enabled && <>
        <label className="label">Login<input className="input" name="login" autoCapitalize="none" autoComplete="off" placeholder="xodim.login" required minLength={3} maxLength={32} /></label>
        <label className="label">Parol (kamida 8 belgi)<PasswordInput name="password" autoComplete="new-password" minLength={8} required /></label>
      </>}
      {enabled && !allGroups ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold text-slate-700">Biriktirilgan guruhlar</legend>
          {groups.length ? <div className="grid max-h-48 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2">
            {groups.map((group) => <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50" key={group.id}>
              <input type="checkbox" name="group_id" value={group.id} defaultChecked={assigned.includes(group.id)} className="h-4 w-4 accent-indigo-600" />
              {group.name}
            </label>)}
          </div> : <p className="text-sm text-slate-500">Hali guruhlar yaratilmagan.</p>}
          <p className="text-xs text-slate-500">Xodim roli ruxsat bergan amallarni faqat tanlangan guruhlarda bajaradi.</p>
        </fieldset>
      ) : enabled ? <div className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-800">
        {assigned.map((id) => <input key={id} type="hidden" name="group_id" value={id} />)} Bu rol bog&apos;chaning barcha guruhlariga kirishi mumkin.
      </div> : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Kirish o&apos;chirilganda xodimning ma&apos;lumotlari, maoshi va guruhlari saqlanadi.</p>}
    </ActionForm>
  );
}

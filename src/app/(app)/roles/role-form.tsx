"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { ALL_GROUP_PERMISSIONS, PERMISSION_SECTIONS, type GroupScope, type Permission } from "@/lib/permissions";
import type { AccessRole } from "@/lib/staff";
import { addRole, saveRole } from "./actions";

export function RoleForm({ role }: { role?: AccessRole }) {
  const [selected, setSelected] = useState<Permission[]>(role?.permissions ?? []);
  const [scope, setScope] = useState<GroupScope>(role?.group_scope ?? "assigned");

  function changePage(page: Permission, actions: readonly { key: Permission }[], enabled: boolean) {
    setSelected((current) => enabled ? [...new Set([...current, page])]
      : current.filter((p) => p !== page && !actions.some((a) => a.key === p)));
  }

  function changeAction(permission: Permission, enabled: boolean) {
    setSelected((current) => enabled ? [...new Set([...current, permission])] : current.filter((p) => p !== permission));
  }

  const needsAll = scope === "assigned" && ALL_GROUP_PERMISSIONS.some((permission) => selected.includes(permission));
  return (
    <ActionForm action={role ? saveRole.bind(null, role.id) : addRole} submit={role ? "Ruxsatlarni saqlash" : "Rol yaratish"} className="grid gap-5">
      <label className="label">Rol nomi<input className="input" name="name" required maxLength={80} defaultValue={role?.name} placeholder="Masalan: Administrator yordamchisi" /></label>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold text-slate-700">Guruhlarga kirish</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[{ value: "assigned", label: "Faqat biriktirilgan guruhlar" }, { value: "all", label: "Bog'chaning barcha guruhlari" }].map((option) => (
            <label key={option.value} className={`flex items-center gap-3 rounded-xl border p-3 text-sm font-medium ${scope === option.value ? "border-indigo-300 bg-indigo-50 text-indigo-800" : "border-slate-200 text-slate-700"}`}>
              <input type="radio" name="group_scope" value={option.value} checked={scope === option.value} onChange={() => setScope(option.value as GroupScope)} className="accent-indigo-600" />
              {option.label}
            </label>
          ))}
        </div>
        {needsAll && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Bosh sahifa, hisobot, xodimlar yoki guruhlarni boshqarish huquqi uchun barcha guruhlarga kirishni tanlang.</p>}
      </fieldset>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Bo&apos;limlar va amallar</h2><span className="text-xs font-semibold text-slate-500">{selected.length} ta ruxsat</span>
        </div>
        {PERMISSION_SECTIONS.map((section) => {
          const pageEnabled = selected.includes(section.page);
          return <fieldset key={section.page} className={`rounded-xl border p-3 sm:p-4 ${pageEnabled ? "border-indigo-200 bg-indigo-50/20" : "border-slate-200"}`}>
            <label className="flex cursor-pointer items-center gap-3 font-semibold text-slate-900">
              <input type="checkbox" name="permission" value={section.page} checked={pageEnabled}
                onChange={(e) => changePage(section.page, section.actions, e.target.checked)} className="h-4 w-4 accent-indigo-600" />
              <span className="flex-1">{section.title}</span><span className="text-xs font-normal text-slate-500">Sahifani ko&apos;rish</span>
            </label>
            {section.actions.length > 0 && <div className="mt-3 grid gap-2 border-t border-slate-200/60 pt-3 pl-2.5">
              {section.actions.map((action) => <label key={action.key} className={`flex items-start gap-2.5 text-sm ${pageEnabled ? "cursor-pointer text-slate-700" : "text-slate-400"}`}>
                <input type="checkbox" name="permission" value={action.key} checked={selected.includes(action.key)} disabled={!pageEnabled}
                  onChange={(e) => changeAction(action.key, e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600" />
                <span>{action.label}</span>
              </label>)}
            </div>}
          </fieldset>;
        })}
      </div>
      <p className="text-xs text-slate-500">Xodim amaldagi roli va bog&apos;chaning tarifida ruxsat berilgan funksiyalardan foydalanadi.</p>
    </ActionForm>
  );
}

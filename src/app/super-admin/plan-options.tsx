"use client";

import { useState } from "react";
import { ALL_PLAN_FEATURES, PLAN_FEATURE_SECTIONS, QUOTA_LABELS, type PlanFeature } from "@/lib/plan-features";
import type { Plan } from "@/lib/saas";

export function PlanLimits({ plan }: { plan?: Plan }) {
  const keys = [["children", "max_children"], ["employees", "max_employees"], ["groups", "max_groups"]] as const;
  return <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-3">
    <legend className="px-1 text-sm font-semibold text-slate-800">Miqdor limitlari</legend>
    <p className="text-xs text-slate-500">Bo&apos;sh maydon cheklanmagan. 0 soni yangi yozuv qo&apos;shishni bloklaydi.</p>
    <div className="grid gap-3 sm:grid-cols-3">{keys.map(([key, field]) => <label key={key} className="label">{QUOTA_LABELS[key]}
      <input name={field} type="number" min={0} max={1000000} defaultValue={plan?.[field] ?? ""} placeholder="Cheklanmagan" className="input" />
    </label>)}</div>
  </fieldset>;
}

export function PlanFeatures({ plan }: { plan?: Plan }) {
  const [features, setFeatures] = useState<PlanFeature[]>(plan?.features ?? ALL_PLAN_FEATURES);
  function toggle(feature: PlanFeature, checked: boolean) {
    setFeatures((current) => {
      if (checked) return [...new Set([...current, feature])];
      const section = PLAN_FEATURE_SECTIONS.find((s) => s.page === feature);
      const removed = new Set<PlanFeature>([feature, ...(section?.actions.map((a) => a.key) ?? [])]);
      if (feature === "attendance.manage") removed.add("attendance.face");
      return current.filter((value) => !removed.has(value));
    });
  }
  return <fieldset className="grid gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2>Tarifdagi funksiyalar</h2><div className="flex gap-2 text-xs"><button type="button" className="btn-light px-2 py-1" onClick={() => setFeatures([...ALL_PLAN_FEATURES])}>Hammasi</button><button type="button" className="btn-light px-2 py-1" onClick={() => setFeatures([])}>Tozalash</button></div></div>
    <p className="text-xs text-slate-500">{features.length} ta funksiya tanlangan. Ushbu tarifga ulangan bog&apos;chalarda o&apos;zgarishlar darhol amal qiladi.</p>
    {PLAN_FEATURE_SECTIONS.map((section) => {
      const enabled = features.includes(section.page);
      return <div key={section.page} className={"rounded-xl border p-3 " + (enabled ? "border-indigo-200 bg-indigo-50/30" : "border-slate-200")}>
        <label className="flex items-center gap-3 font-semibold"><input name="feature" value={section.page} type="checkbox" checked={enabled} onChange={(e) => toggle(section.page, e.target.checked)} className="h-4 w-4 accent-indigo-600" />{section.title}</label>
        {section.actions.length > 0 && <div className="mt-3 grid gap-2 border-t border-slate-200 pt-2 pl-2">{section.actions.map((action) => {
          const disabled = !enabled || (action.key === "attendance.face" && !features.includes("attendance.manage"));
          return <label key={action.key} className={"flex items-start gap-2 text-sm " + (disabled ? "text-slate-400" : "text-slate-700")}><input name="feature" value={action.key} type="checkbox" checked={features.includes(action.key)} disabled={disabled} onChange={(e) => toggle(action.key, e.target.checked)} className="mt-0.5 h-4 w-4 accent-indigo-600" />{action.label}</label>;
        })}</div>}
      </div>;
    })}
  </fieldset>;
}

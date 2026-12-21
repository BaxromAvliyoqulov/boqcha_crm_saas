import { ALL_PERMISSIONS, PERMISSION_SECTIONS, type Permission } from "./permissions";

export type PlanFeature = Permission | "attendance.face" | "roles.manage" | "staff.accounts";

export const PLAN_FEATURE_SECTIONS: { title: string; page: Permission; actions: { key: PlanFeature; label: string }[] }[] =
  PERMISSION_SECTIONS.map((section) => ({
    title: section.title, page: section.page,
    actions: [
      ...section.actions,
      ...(section.page === "attendance.view" ? [{ key: "attendance.face" as const, label: "Yuz orqali davomat" }] : []),
      ...(section.page === "staff.view" ? [
        { key: "staff.accounts" as const, label: "Xodimlarning tizimga kirishi va login boshqaruvi" },
        { key: "roles.manage" as const, label: "Rollar va ruxsatlarni sozlash" },
      ] : []),
    ],
  }));

export const ALL_PLAN_FEATURES: PlanFeature[] = [...ALL_PERMISSIONS, "attendance.face", "roles.manage", "staff.accounts"];

export function validPlanFeatures(values: string[]): values is PlanFeature[] {
  return values.every((value) => ALL_PLAN_FEATURES.includes(value as PlanFeature))
    && PLAN_FEATURE_SECTIONS.every((section) => values.includes(section.page) || !section.actions.some((a) => values.includes(a.key)))
    && (!values.includes("attendance.face") || values.includes("attendance.manage"));
}

export function hasPlanFeature(access: { plan_features: PlanFeature[] }, feature: PlanFeature) {
  return access.plan_features.includes(feature);
}

export const QUOTA_LABELS = {
  children: "Faol bolalar",
  employees: "Faol xodimlar",
  groups: "Guruhlar",
} as const;

export type PlanUsage = {
  name: string;
  features: PlanFeature[];
  starts_on: string;
  ends_on: string | null;
  children: { used: number; limit: number | null };
  employees: { used: number; limit: number | null };
  groups: { used: number; limit: number | null };
};

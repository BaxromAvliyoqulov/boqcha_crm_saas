import type { PlanFeature } from "./plan-features";

/** Stable capabilities checked by the application and the database. Role names are tenant data. */
export const PERMISSION_SECTIONS = [
  { title: "Bosh sahifa", page: "dashboard.view", path: "/", actions: [] },
  { title: "Davomat", page: "attendance.view", path: "/attendance", actions: [
    { key: "attendance.manage", label: "Davomatni belgilash va bekor qilish" },
  ] },
  { title: "Bolalar", page: "children.view", path: "/children", actions: [
    { key: "children.create", label: "Bola qo'shish" },
    { key: "children.manage", label: "Bola, badal va qarzni tahrirlash, arxivlash" },
    { key: "children.face", label: "Rasm va yuz ma'lumotini saqlash" },
    { key: "payments.receive", label: "To'lov qabul qilish" },
    { key: "payments.delete", label: "To'lovni bekor qilish" },
  ] },
  { title: "Guruhlar", page: "groups.view", path: "/groups", actions: [
    { key: "groups.manage", label: "Guruhlarni yaratish, tahrirlash, xodim biriktirish va o'chirish" },
  ] },
  { title: "Xodimlar", page: "staff.view", path: "/staff", actions: [
    { key: "staff.manage", label: "Xodim, lavozim, maosh va arxivni boshqarish" },
  ] },
  { title: "Xarajatlar", page: "expenses.view", path: "/expenses", actions: [
    { key: "expenses.add", label: "Xarajat kiritish va tahrirlash" },
    { key: "expenses.delete", label: "Xarajat va to'lovni bekor qilish" },
    { key: "expenses.categories", label: "Xarajat toifalarini boshqarish" },
    { key: "expenses.recurring", label: "Doimiy to'lov rejalarini boshqarish" },
    { key: "expenses.settle", label: "Maosh va doimiy to'lov summalarini to'lash va sozlash" },
  ] },
  { title: "Hisobotlar", page: "reports.view", path: "/reports", actions: [
    { key: "reports.export", label: "Excel yuklab olish va chop etish" },
  ] },
] as const;

export type PagePermission = (typeof PERMISSION_SECTIONS)[number]["page"];
export type Permission = PagePermission | (typeof PERMISSION_SECTIONS)[number]["actions"][number]["key"];
export type GroupScope = "all" | "assigned";
export type AccessContext = { role_name: string; permissions: Permission[]; group_scope: GroupScope; plan_features: PlanFeature[] };

export const ALL_PERMISSIONS: Permission[] = PERMISSION_SECTIONS.flatMap((s) => [s.page, ...s.actions.map((a) => a.key)]);
export const ALL_GROUP_PERMISSIONS: Permission[] = ["dashboard.view", "reports.view", "groups.manage", "staff.view"];

export function hasPermission(access: Pick<AccessContext, "permissions">, permission: Permission) {
  return access.permissions.includes(permission);
}

export function firstAllowedPath(access: Pick<AccessContext, "permissions">) {
  return PERMISSION_SECTIONS.find((section) => hasPermission(access, section.page))?.path ?? "/no-access";
}

export function validPermissions(values: string[], groupScope: GroupScope): values is Permission[] {
  return values.every((p) => ALL_PERMISSIONS.includes(p as Permission))
    && (groupScope === "all" || !ALL_GROUP_PERMISSIONS.some((p) => values.includes(p)))
    && PERMISSION_SECTIONS.every((s) => values.includes(s.page) || !s.actions.some((a) => values.includes(a.key)));
}

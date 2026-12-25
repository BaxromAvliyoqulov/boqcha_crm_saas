import { ChildImport } from "./child-import";
import { resourceQuota } from "@/lib/plan-quota";
import { quotaFull, QuotaNotice } from "@/components/quota-notice";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { fetchAll, getBalances, listChildren, listGroups, photoUrls } from "@/lib/data";
import { time, today } from "@/lib/format";
import { ChildrenList, type ChildRow } from "./children-list";

export default async function ChildrenPage({ searchParams }: PageProps<"/children">) {
  const params = await searchParams;
  const q = String(params.q ?? "");
  const group = String(params.group ?? "");
  const show = String(params.show ?? "active");
  const initialFilter = show === "left" || show === "debt" || show === "no_face" ? show : "active";

  const { supabase, access, profile } = await requirePermission("children.view");
  const day = today();
  const [all, groups, balances, faceRows, todayMarks, quota] = await Promise.all([
    listChildren(supabase),
    listGroups(supabase),
    getBalances(supabase),
    fetchAll<{ child_id: string }>((a, b) =>
      supabase.rpc("child_face_counts").select("child_id").order("child_id").range(a, b)),
    fetchAll<{ child_id: string; marked_at: string }>((a, b) =>
      supabase.from("attendance").select("child_id, marked_at").eq("date", day).order("child_id").range(a, b)),
    hasPermission(access, "children.create") ? resourceQuota(supabase, "children") : Promise.resolve(null),
  ]);
  const photos = await photoUrls(supabase, all.map((c) => c.photo_path));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const faceSet = new Set(faceRows.map((f) => f.child_id));
  const arrivedMap = new Map(todayMarks.map((m) => [m.child_id, time(m.marked_at)]));

  const rows: ChildRow[] = all.map((c) => {
    const b = balances.get(c.id);
    return {
      id: c.id,
      name: `${c.last_name} ${c.first_name}`,
      phone: c.phone,
      secondPhone: c.second_phone,
      groupId: c.group_id,
      groupName: groupName.get(c.group_id) ?? "",
      status: c.status,
      monthlyFee: c.monthly_fee,
      photo: photos.get(c.photo_path ?? ""),
      debt: b?.debt ?? 0,
      currentDue: b?.current_due ?? 0,
      advance: b?.advance ?? 0,
      hasFace: faceSet.has(c.id),
      arrivedAt: arrivedMap.get(c.id) ?? null,
      enrolledOn: c.admitted_on,
    };
  });

  return (
    <div className="grid gap-4"><QuotaNotice quota={quota} owner={profile.role === "owner"} />{hasPermission(access,"children.create") && hasPermission(access,"children.manage") && !quotaFull(quota) && <div className="justify-self-end"><ChildImport groups={groups.map(g=>g.name)} /></div>}<ChildrenList
      rows={rows}
      canCreate={hasPermission(access, "children.create") && !quotaFull(quota)}
      groups={groups}
      initialFilter={initialFilter}
      initialGroup={group}
      initialQuery={q}
    /></div>
  );
}

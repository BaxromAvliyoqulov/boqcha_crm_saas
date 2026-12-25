import { available } from "@/lib/child-finance";
import { Upgrade } from "@/components/upgrade";
import { requirePermission } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plan-features";
import { hasPermission } from "@/lib/permissions";
import { dayInfo } from "@/lib/calendar";
import { fetchAll, listChildren, listGroups, photoUrls } from "@/lib/data";
import { date, time, today } from "@/lib/format";
import { Scanner } from "./scanner";

export default async function AttendancePage() {
  const { supabase, access, profile } = await requirePermission("attendance.view");
  const day = today();
  const canManage = hasPermission(access, "attendance.manage");
  const canFace = canManage && hasPlanFeature(access, "attendance.face");
  const info = dayInfo(day);
  const [all, groups, marks, faces] = await Promise.all([
    listChildren(supabase),
    listGroups(supabase),
    fetchAll<{ child_id: string; method: "face" | "manual"; marked_at: string }>((a, b) =>
      supabase.from("attendance").select("child_id, method, marked_at").eq("date", day).order("child_id").range(a, b)),
    canFace ? fetchAll<{ child_id: string; embedding: number[] }>((a, b) =>
      supabase.from("child_faces").select("child_id, embedding").order("id").range(a, b)) : Promise.resolve([]),
  ]);
  const active = all.filter((c) => available(c,day));
  const photos = await photoUrls(supabase, active.map((c) => c.photo_path));
  const markMap = new Map(marks.map((m) => [m.child_id, { method: m.method, markedAt: time(m.marked_at) }]));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  return (
    <>
    {profile.role === "owner" && !canFace && <div><Upgrade feature="attendance.face" label="Face ID davomat" hint="Kamera orqali bolalarni tanib, davomatni avtomatik belgilang. Quyidagi tariflarda mavjud." /></div>}
    <Scanner
      canManage={canManage}
      canFace={canFace}
      canViewChildren={hasPermission(access, "children.view")}
      canCreateChildren={hasPermission(access, "children.create")}
      date={day}
      dateLabel={date(day)}
      dayKind={info.kind}
      dayLabel={info.label}
      groups={groups}
      faces={faces.map((f) => ({ childId: f.child_id, embedding: f.embedding }))}
      kids={active.map((c) => {
        const m = markMap.get(c.id);
        return {
          id: c.id,
          name: `${c.last_name} ${c.first_name}`,
          groupId: c.group_id,
          groupName: groupName.get(c.group_id) ?? "",
          photo: photos.get(c.photo_path ?? ""),
          method: m?.method ?? null,
          markedAt: m?.markedAt ?? null,
        };
      })}
    />
    </>
  );
}

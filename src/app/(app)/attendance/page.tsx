import { getSession } from "@/lib/auth";
import { dayInfo } from "@/lib/calendar";
import { fetchAll, listChildren, listGroups, photoUrls } from "@/lib/data";
import { date, time, today } from "@/lib/format";
import { Scanner } from "./scanner";

export default async function AttendancePage() {
  const { supabase } = await getSession();
  const day = today();
  const info = dayInfo(day);
  const [all, groups, marks, faces] = await Promise.all([
    listChildren(supabase),
    listGroups(supabase),
    fetchAll<{ child_id: string; method: "face" | "manual"; marked_at: string }>((a, b) =>
      supabase.from("attendance").select("child_id, method, marked_at").eq("date", day).order("child_id").range(a, b)),
    fetchAll<{ child_id: string; embedding: number[] }>((a, b) =>
      supabase.from("child_faces").select("child_id, embedding").order("id").range(a, b)),
  ]);
  const active = all.filter((c) => c.status === "active");
  const photos = await photoUrls(supabase, active.map((c) => c.photo_path));
  const markMap = new Map(marks.map((m) => [m.child_id, { method: m.method, markedAt: time(m.marked_at) }]));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  return (
    <Scanner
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
  );
}

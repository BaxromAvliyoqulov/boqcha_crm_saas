import { getSession } from "@/lib/auth";
import { fetchAll, listChildren, listGroups, photoUrls } from "@/lib/data";
import { date, today } from "@/lib/format";
import { Scanner } from "./scanner";

export default async function AttendancePage() {
  const { supabase } = await getSession();
  const day = today();
  const [all, groups, marks, faces] = await Promise.all([
    listChildren(supabase),
    listGroups(supabase),
    fetchAll<{ child_id: string; method: "face" | "manual" }>((a, b) =>
      supabase.from("attendance").select("child_id, method").eq("date", day).order("child_id").range(a, b)),
    fetchAll<{ child_id: string; embedding: number[] }>((a, b) =>
      supabase.from("child_faces").select("child_id, embedding").order("id").range(a, b)),
  ]);
  const active = all.filter((c) => c.status === "active");
  const photos = await photoUrls(supabase, active.map((c) => c.photo_path));
  const methods = new Map(marks.map((m) => [m.child_id, m.method]));

  return (
    <>
      <h1>Davomat, {date(day)}</h1>
      <Scanner
        date={day}
        groups={groups}
        faces={faces.map((f) => ({ childId: f.child_id, embedding: f.embedding }))}
        kids={active.map((c) => ({
          id: c.id,
          name: `${c.last_name} ${c.first_name}`,
          groupId: c.group_id,
          photo: photos.get(c.photo_path ?? ""),
          method: methods.get(c.id) ?? null,
        }))}
      />
    </>
  );
}

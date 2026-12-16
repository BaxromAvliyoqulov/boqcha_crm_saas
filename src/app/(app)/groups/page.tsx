import { ActionForm } from "@/components/action-form";
import { requireOwner } from "@/lib/auth";
import { listGroups } from "@/lib/data";
import { createGroup, deleteGroup, saveGroup } from "./actions";

export default async function GroupsPage() {
  const { supabase } = await requireOwner();
  const [groups, teachers, links] = await Promise.all([
    listGroups(supabase),
    supabase.from("profiles").select("id, full_name").eq("role", "teacher").order("full_name"),
    supabase.from("group_staff").select("group_id, profile_id"),
  ]);

  return (
    <>
      <h1>Guruhlar</h1>
      <ActionForm action={createGroup} submit="Qo'shish" reset>
        <label className="label">
          Yangi guruh nomi
          <input className="input" name="name" required />
        </label>
      </ActionForm>
      {groups.map((g) => (
        <section key={g.id} className="card grid gap-2">
          <ActionForm action={saveGroup.bind(null, g.id)} submit="Saqlash" className="grid gap-2">
            <input className="input" name="name" defaultValue={g.name} required aria-label="Guruh nomi" />
            <p className="text-sm text-slate-500">Biriktirilgan tarbiyachilar:</p>
            {teachers.data?.map((t) => (
              <label key={t.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="staff"
                  value={t.id}
                  defaultChecked={links.data?.some((l) => l.group_id === g.id && l.profile_id === t.id)}
                />
                {t.full_name}
              </label>
            ))}
            {!teachers.data?.length && <p className="text-sm">Hali tarbiyachi qo&apos;shilmagan.</p>}
          </ActionForm>
          <ActionForm
            action={deleteGroup.bind(null, g.id)}
            submit="Guruhni o'chirish"
            confirm={`"${g.name}" guruhi o'chirilsinmi?`}
            className="grid justify-items-start gap-1"
            buttonClass="btn-danger"
          />
        </section>
      ))}
    </>
  );
}

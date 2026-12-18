import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { FaceCapture } from "@/components/face-capture";
import { getSession } from "@/lib/auth";
import { listGroups } from "@/lib/data";
import { createChild } from "../actions";

export default async function NewChildPage() {
  const { supabase, profile } = await getSession();
  const groups = await listGroups(supabase);
  return (
    <>
      <h1>Yangi bola</h1>
      {groups.length === 0 ? (
        <p className="card">
          Avval guruh kerak. <Link href="/groups" className="underline">Guruhlar</Link>
        </p>
      ) : (
        <ActionForm action={createChild} submit="Saqlash">
          <label className="label">Ism<input className="input" name="first_name" required /></label>
          <label className="label">Familiya<input className="input" name="last_name" required /></label>
          <label className="label">Telefon<input className="input" name="phone" type="tel" required /></label>
          <label className="label">
            Guruh
            <select className="input" name="group_id" required>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
          <label className="label">Oylik badal (so&apos;m)<input className="input" name="monthly_fee" inputMode="numeric" /></label>
          {profile.role === "owner" && (
            <label className="label">Eski qarz (so&apos;m)<input className="input" name="opening_debt" inputMode="numeric" placeholder="0" /></label>
          )}
          <FaceCapture />
        </ActionForm>
      )}
    </>
  );
}

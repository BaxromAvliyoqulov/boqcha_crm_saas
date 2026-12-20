import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { FaceCapture } from "@/components/face-capture";
import { MoneyInput } from "@/components/money-input";
import { NameInput } from "@/components/name-input";
import { PhoneInput } from "@/components/phone-input";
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
          <label className="label">Ism<NameInput name="first_name" placeholder="Masalan: Ali" required /></label>
          <label className="label">Familiya<NameInput name="last_name" placeholder="Masalan: Karimov" required /></label>
          <label className="label">Telefon (ota-ona)<PhoneInput name="phone" required /></label>
          <label className="label">
            Guruh
            <select className="input" name="group_id" required>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
          <label className="label">Oylik badal<MoneyInput name="monthly_fee" placeholder="500 000" /></label>
          {profile.role === "owner" && (
            <details className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-600">
                Eski qarz kiritish (ixtiyoriy)
              </summary>
              <label className="label mt-2">
                Avvalgi oylardan qolgan qarz
                <MoneyInput name="opening_debt" placeholder="0" />
              </label>
            </details>
          )}
          <FaceCapture />
        </ActionForm>
      )}
    </>
  );
}

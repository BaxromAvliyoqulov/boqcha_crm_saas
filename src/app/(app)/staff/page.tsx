import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { requireOwner } from "@/lib/auth";
import { createTeacher, deleteTeacher, saveTeacher } from "./actions";

export default async function StaffPage() {
  const { supabase } = await requireOwner();
  const { data: teachers } = await supabase
    .from("profiles")
    .select("id, full_name, login, can_take_payments")
    .eq("role", "teacher")
    .order("full_name");

  return (
    <>
      <h1>Tarbiyachilar</h1>
      <ActionForm action={createTeacher} submit="Qo'shish" reset>
        <h2>Yangi tarbiyachi</h2>
        <label className="label">Ism familiya<input className="input" name="full_name" required /></label>
        <label className="label">Login<input className="input" name="login" autoCapitalize="none" autoComplete="off" required /></label>
        <label className="label">Parol<PasswordInput name="password" autoComplete="new-password" minLength={8} required /></label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="can_take_payments" /> To&apos;lov qabul qila oladi
        </label>
      </ActionForm>
      {teachers?.map((t) => (
        <section key={t.id} className="card grid gap-2">
          <p className="text-sm text-slate-500">Login: {t.login}</p>
          <ActionForm action={saveTeacher.bind(null, t.id)} submit="Saqlash" className="grid gap-2">
            <input className="input" name="full_name" defaultValue={t.full_name} required aria-label="Ism familiya" />
            <PasswordInput name="password" autoComplete="new-password" placeholder="Yangi parol (o'zgartirish shart emas)" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="can_take_payments" defaultChecked={t.can_take_payments} /> To&apos;lov qabul qila oladi
            </label>
          </ActionForm>
          <ActionForm
            action={deleteTeacher.bind(null, t.id)}
            submit="O'chirish"
            confirm={`${t.full_name} hisobi o'chirilsinmi?`}
            className="grid justify-items-start gap-1"
            buttonClass="btn-danger"
          />
        </section>
      ))}
    </>
  );
}

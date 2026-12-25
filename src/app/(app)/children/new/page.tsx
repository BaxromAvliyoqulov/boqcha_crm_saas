import { Admission } from "../payment-form";
import { today } from "@/lib/format";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { CustomSelect } from "@/components/custom-select";
import { FaceCapture } from "@/components/face-capture";
import { MoneyInput } from "@/components/money-input";
import { NameInput } from "@/components/name-input";
import { PhoneInput } from "@/components/phone-input";
import { resourceQuota } from "@/lib/plan-quota";
import { quotaFull, QuotaNotice } from "@/components/quota-notice";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { listGroups } from "@/lib/data";
import { createChild } from "../actions";

export default async function NewChildPage() {
  const { supabase, access, profile } = await requirePermission("children.create");
  const [groups, quota] = await Promise.all([listGroups(supabase), resourceQuota(supabase, "children")]);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <Link href="/children" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition hover:text-indigo-600">
            ← Bolalar ro&apos;yxatiga qaytish
          </Link>
          <h1>Yangi bola qo&apos;shish</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {hasPermission(access, "children.face") ? "Asosiy ma’lumotlarni kiriting va xohlasangiz yuz suratini oling" : "Asosiy ma’lumotlarni kiriting"}
          </p>
        </div>
        <Link href="/children" className="btn-light">Bekor qilish</Link>
      </div>

      <QuotaNotice quota={quota} owner={profile.role === "owner"} />
      {quotaFull(quota) ? null : groups.length === 0 ? (
        <div className="card grid justify-items-center gap-3 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">
            Bola qo&apos;shishdan oldin kamida bitta guruh yaratish kerak.
          </p>
          {hasPermission(access, "groups.manage") ? <Link href="/groups" className="btn">+ Guruh yaratish</Link> : <p className="text-xs text-slate-500">Guruh biriktirish uchun egasiga murojaat qiling.</p>}
        </div>
      ) : (
        <ActionForm action={createChild} submit="Bolani saqlash" className="grid gap-5" buttonClass="btn w-full sm:w-auto sm:justify-self-end sm:px-8">
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <section className="card grid gap-4 lg:col-span-7">
              <div>
                <h2>Asosiy ma&apos;lumotlar</h2>
                <p className="text-xs text-slate-500">Guruh, aloqa va hisob boshlanishini tekshiring</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="label">
                  Ism
                  <NameInput name="first_name" placeholder="Masalan: Ali" required />
                </label>
                <label className="label">
                  Familiya
                  <NameInput name="last_name" placeholder="Masalan: Karimov" required />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="label">
                  Ota yoki ona telefoni
                  <PhoneInput name="phone" required />
                </label>
                <div className="label">
                  Guruh
                  <CustomSelect
                    name="group_id"
                    defaultValue={groups[0]?.id}
                    required
                    ariaLabel="Guruh"
                    options={groups.map((g) => ({ value: g.id, label: g.name }))}
                  />
                </div>
              </div>

              <label className="label">Ikkinchi ota-ona telefoni (ixtiyoriy)<PhoneInput name="second_phone" /></label>
              <input type="hidden" name="request_id" value={crypto.randomUUID()} />
              <Admission day={today()} />
              <label className="label">
                Oylik badal
                <MoneyInput name="monthly_fee" placeholder="500 000" />
              </label>

              <label className="label">Oylik chegirma, so‘m<MoneyInput name="discount" placeholder="0" /></label>
              {hasPermission(access, "children.manage") && (
                <details className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3.5">
                  <summary className="cursor-pointer text-sm font-medium text-slate-600">
                    Boshlang‘ich qarz yoki avans
                  </summary>
                  <label className="label mt-2.5">
                    Avvalgi oylardan qolgan qarz
                    <MoneyInput name="opening_debt" placeholder="0" />
                  </label>
                <label className="label mt-2">Avval to‘langan avans<MoneyInput name="opening_credit" placeholder="0" /></label>
                </details>
              )}
            </section>

            {hasPermission(access, "children.face") && <section className="card grid gap-3 lg:col-span-5">
              <div>
                <h2>Rasm va yuz tanish</h2>
                <p className="text-xs text-slate-500">Ixtiyoriy — keyinroq ham qo&apos;shish mumkin</p>
              </div>
              <FaceCapture />
            </section>}
          </div>
        </ActionForm>
      )}
    </div>
  );
}

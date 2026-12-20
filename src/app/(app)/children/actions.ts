"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbError, text, type ActionState } from "@/lib/action";
import { getSession, requirePermission } from "@/lib/auth";
import { parseFaceInput } from "@/lib/face/parse";
import { cleanName, money, normalizeUzPhone, parseAmount } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";


type Db = Awaited<ReturnType<typeof getSession>>["supabase"];

const saveOpeningDebt = (db: Db, child: string, amount: number) => db.rpc("set_opening_debt", { child, amount });

function readFace(data: FormData) {
  const face = parseFaceInput(text(data, "photo"), text(data, "embeddings"));
  if (face === "invalid") return { error: "Rasm ma'lumoti noto'g'ri, qayta suratga oling." };
  if (face && data.get("consent") !== "on") return { error: "Rasm saqlash uchun ota-ona roziligini belgilang." };
  return { face };
}

/** Rasmni yuklaydi, yuz imzolarini almashtiradi. Xato bo'lsa matn qaytaradi. */
async function saveFace(db: Db, orgId: string, childId: string, face: { jpeg: string; embeddings: number[][] }) {
  const path = `${orgId}/${childId}/${crypto.randomUUID()}.jpg`;
  const upload = await db.storage.from("photos").upload(path, Buffer.from(face.jpeg, "base64"), { contentType: "image/jpeg" });
  if (upload.error) return "Rasm yuklanmadi.";
  const old = await db.from("child_faces").delete().eq("child_id", childId);
  if (old.error) return "Yuz ma'lumoti saqlanmadi.";
  const added = await db.from("child_faces").insert(face.embeddings.map((embedding) => ({ child_id: childId, embedding })));
  if (added.error) return "Yuz ma'lumoti saqlanmadi.";
  // Tarbiyachida children jadvalini o'zgartirish huquqi yo'q, shu sababli tor funksiya.
  const attached = await db.rpc("set_child_photo", { cid: childId, path });
  return attached.error ? "Rasm saqlanmadi." : null;
}

export async function createChild(_: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile, access } = await requirePermission("children.create");
  const first_name = cleanName(text(data, "first_name"));
  const last_name = cleanName(text(data, "last_name"));
  const phone = normalizeUzPhone(text(data, "phone"));
  const group_id = text(data, "group_id");
  const monthly_fee = parseAmount(text(data, "monthly_fee") || "0");
  const opening_debt = parseAmount(text(data, "opening_debt") || "0");
  if (!first_name || !last_name) return { error: "Ism va familiya faqat harflardan (kamida 2 belgi) iborat bo'lsin." };
  if (!phone) return { error: "Telefon raqamni to'liq kiriting: +998 90 123 45 67." };
  if (!group_id) return { error: "Guruhni tanlang." };
  if (monthly_fee === null) return { error: "Badal faqat raqam bo'lsin." };
  if (opening_debt === null) return { error: "Eski qarz faqat raqam bo'lsin." };
  if (opening_debt > 0 && !hasPermission(access,"children.manage")) return { error: "Eski qarzni kiritish huquqi yo'q." };
  const { face, error: faceError } = readFace(data);
  if (faceError) return { error: faceError };
  if (face && !hasPermission(access,"children.face")) return { error: "Rasm saqlash huquqi yo'q." };

  const id = crypto.randomUUID();
  const { error } = await supabase
    .from("children")
    .insert({ id, org_id: profile.org_id, group_id, first_name, last_name, phone, monthly_fee });
  if (error) return dbError(error);
  if (opening_debt > 0) {
    const debtRes = await saveOpeningDebt(supabase, id, opening_debt);
    if (debtRes.error) return dbError(debtRes.error);
  }

  const warning = face && (await saveFace(supabase, profile.org_id, id, face)) ? "?photo=failed" : "";
  revalidatePath("/children");
  redirect(`/children/${id}${warning}`);
}

export async function updateFace(childId: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase, profile } = await requirePermission("children.face");
  const { face, error } = readFace(data);
  if (error) return { error };
  if (!face) return { error: "Avval suratga oling." };
  const child = await supabase.from("children").select("status").eq("id", childId).maybeSingle();
  if (child.data?.status !== "active") return { error: "Faol bola topilmadi." };
  const failed = await saveFace(supabase, profile.org_id, childId, face);
  if (failed) return { error: failed };
  revalidatePath(`/children/${childId}`);
  return { ok: "Rasm yangilandi." };
}

export async function updateChild(childId: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("children.manage");
  const monthly_fee = parseAmount(text(data, "monthly_fee"));
  const opening_debt = parseAmount(text(data, "opening_debt") || "0");
  const first_name = cleanName(text(data, "first_name"));
  const last_name = cleanName(text(data, "last_name"));
  const phone = normalizeUzPhone(text(data, "phone"));
  const group_id = text(data, "group_id");
  if (!first_name || !last_name) return { error: "Ism va familiya faqat harflardan (kamida 2 belgi) iborat bo'lsin." };
  if (!phone) return { error: "Telefon raqamni to'liq kiriting: +998 90 123 45 67." };
  if (!group_id || monthly_fee === null || opening_debt === null) {
    return { error: "Maydonlarni to'g'ri to'ldiring." };
  }
  const values = { first_name, last_name, phone, group_id };
  const { data: saved, error } = await supabase.from("children").update({ ...values, monthly_fee }).eq("id", childId).select("id").maybeSingle();
  if (error) return dbError(error);
  if (!saved) return { error: "Bola topilmadi yoki ruxsat yo'q." };
  const debtRes = await saveOpeningDebt(supabase, childId, opening_debt);
  if (debtRes.error) return dbError(debtRes.error);
  revalidatePath(`/children/${childId}`);
  return { ok: "Saqlandi." };
}

export async function setStatus(childId: string, status: "active" | "left"): Promise<ActionState> {
  const { supabase } = await requirePermission("children.manage");
  const { error } = await supabase.from("children").update({ status }).eq("id", childId);
  if (error) return dbError(error);
  revalidatePath(`/children/${childId}`);
  return null;
}

export async function addPayment(childId: string, _: ActionState, data: FormData): Promise<ActionState> {
  const { supabase } = await requirePermission("payments.receive");
  const amount = parseAmount(text(data, "amount"));
  if (!amount) return { error: "Summani kiriting." };
  const { error } = await supabase.from("payments").insert({ child_id: childId, amount, note: text(data, "note") });
  if (error) return dbError(error);
  revalidatePath(`/children/${childId}`);
  return { ok: `${money(amount)} qabul qilindi.` };
}

export async function deletePayment(childId: string, paymentId: string): Promise<ActionState> {
  const { supabase } = await requirePermission("payments.delete");
  const { error } = await supabase.from("payments").delete().eq("id", paymentId).eq("child_id", childId);
  if (error) return dbError(error);
  revalidatePath(`/children/${childId}`);
  return null;
}

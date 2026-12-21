import "server-only";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { createAdmin } from "./supabase/server";

export function issue(step: string) {
  const id = randomUUID().slice(0,8);
  console.error("billing", step, id);
  return "Amalni tekshirib bo‘lmadi. Kod " + id;
}

export async function picture(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024) return null;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 20000000 });
    const { format, width, height } = await image.metadata();
    if (!["jpeg","png","webp"].includes(format) || width < 80 || height < 80) return null;
    return await image.rotate().resize(1800,1800,{ fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  } catch { return null; }
}

export async function publicBilling() {
  const { data, error } = await createAdmin().from("billing_config").select("phone,username,pay_url,qr").eq("id",1).single();
  if (error) throw new Error(issue("settings"));
  return data as { phone: string; username: string; pay_url: string; qr: string };
}

export async function decide(id: string, reviewer: string, approve: boolean, source: "panel" | "telegram") {
  const { data, error } = await createAdmin().rpc("decide_payment",{ pid:id, reviewer, approve, source });
  if (error) throw new Error(issue("decision"));
  return data as "approved" | "rejected" | "conflict";
}

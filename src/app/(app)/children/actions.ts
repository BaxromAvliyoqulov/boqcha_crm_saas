"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbError, text, type ActionState } from "@/lib/action";
import { getSession, requireOwner, requirePermission } from "@/lib/auth";
import { parseFaceInput } from "@/lib/face/parse";
import { childFields, validDay } from "@/lib/child-finance";
import { listGroups, listChildren } from "@/lib/data";
import { money, today, parseAmount } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";


type Db = Awaited<ReturnType<typeof getSession>>["supabase"];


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
  const fields=childFields(Object.fromEntries(Array.from(data.keys(),k=>[k,text(data,k)])));
  if(typeof fields==="string") return {error:fields};
  if((fields.opening_debt || fields.opening_credit) && !hasPermission(access,"children.manage")) return {error:"Boshlang‘ich qoldiq kiritish uchun ruxsat yo‘q."};
  const { face, error: faceError } = readFace(data);
  if (faceError) return { error: faceError };
  if (face && !hasPermission(access,"children.face")) return {error:"Rasm saqlash huquqi yo‘q."};
  const id=text(data,"request_id");
  const {error}=await supabase.rpc("save_children",{batch:[{...fields,id,org_id:profile.org_id}],editing:false});
  if(error) return dbError(error);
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
  const fields=childFields(Object.fromEntries(Array.from(data.keys(),k=>[k,text(data,k)])),true);
  if(typeof fields==="string") return {error:fields};
  const {error}=await supabase.rpc("save_children",{batch:[{...fields,id:childId}],editing:true});
  if(error) return dbError(error);
  refreshChild(childId);
  return {ok:"Saqlandi."};
}

export async function setStatus(childId: string, status: "active" | "left"): Promise<ActionState> {
  const { supabase } = await requirePermission("children.manage");
  const {data,error}=await supabase.from("children").update({status}).eq("id",childId).select("id").maybeSingle();
  if(error) return dbError(error);
  if(!data) return {error:"Bola topilmadi yoki ruxsat yo‘q."};
  refreshChild(childId);
  return null;
}

function refreshChild(id:string) {
  for (const path of ["/","/children","/finance","/reports","/children/"+id,"/attendance"]) revalidatePath(path);
}

export async function addPayment(childId:string, _:ActionState, data:FormData): Promise<ActionState> {
  const {supabase}=await requirePermission("payments.receive");
  const total=parseAmount(text(data,"amount")), day=text(data,"paid_on"), channel=text(data,"method");
  const kid=childId || text(data,"child_id");
  if (!kid || !total || !validDay(day) || day>today() || !["cash","card","transfer"].includes(channel)) return {error:"Bola, sana, summa va to‘lov turini tekshiring."};
  const {error}=await supabase.rpc("receive_payment",{kid,receipt:text(data,"request_id"),total,day,channel,memo:text(data,"note")});
  if(error) return dbError(error);
  refreshChild(kid);
  return {ok:money(total)+" qabul qilindi."};
}

export async function deletePayment(childId:string,paymentId:string,_:ActionState,data:FormData): Promise<ActionState> {
  const {supabase}=await requirePermission("payments.delete");
  const {error}=await supabase.rpc("cancel_payment",{kid:childId,receipt:paymentId,reason:text(data,"reason")});
  if(error) return dbError(error);
  refreshChild(childId);
  return {ok:"To‘lov bekor qilindi. Sabab tarixga yozildi."};
}

export async function closeFinance(scope:string,day:string,income:number,expense:number,cash:number):Promise<ActionState> {
  const {supabase}=await requireOwner("reports.view");
  const {error}=await supabase.rpc("close_finance",{scope,day,expected_income:income,expected_expense:expense,expected_cash:cash});
  if(error) return dbError(error);
  revalidatePath("/finance");
  return {ok:"Davr yopildi."};
}

export async function importChildren(_:ActionState,data:FormData):Promise<ActionState> {
  const {supabase,profile,access}=await requirePermission("children.create");
  if(!hasPermission(access,"children.manage")) return {error:"Bolalarni boshqarish huquqi kerak."};
  const raw=text(data,"rows");
  if(raw.length>250000) return {error:"Jadval hajmi juda katta."};
  let rows;
  try { rows=JSON.parse(raw); } catch { return {error:"Jadvalni qayta tanlang."}; }
  if(!Array.isArray(rows)||!rows.length||rows.length>200) return {error:"1–200 ta satr yuklang."};
  const groups=await listGroups(supabase);
  const batch=[];
  const known=new Set((await listChildren(supabase)).map(c=>[c.first_name,c.last_name,c.phone].join("|").toLowerCase()));
  for(const [index,row] of rows.entries()){
    if(!row || typeof row!=="object" || Object.values(row).some(v=>typeof v!=="string")) return {error:"Jadval formati noto‘g‘ri."};
    const group=groups.find(g=>g.name.toLowerCase()===row.group?.toLowerCase());
    const entry=childFields({...row,group_id:group?.id});
    if(typeof entry==="string") return {error:(index+2)+"-satr. "+entry};
    const key=[entry.first_name,entry.last_name,entry.phone].join("|").toLowerCase();
    if(known.has(key)) return {error:(index+2)+"-satr. Ism, familiya va telefon bo‘yicha takroriy bola."};
    known.add(key);
    batch.push({...entry,id:crypto.randomUUID(),org_id:profile.org_id});
  }
  const {error}=await supabase.rpc("save_children",{batch,editing:false});
  if(error) return dbError(error);
  revalidatePath("/children");
  return {ok:batch.length+" ta bola saqlandi."};
}

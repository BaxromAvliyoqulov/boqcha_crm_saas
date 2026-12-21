export type ActionState = { error?: string; ok?: string } | null;

export function text(data: FormData, key: string): string {
  return String(data.get(key) ?? "").trim();
}

export function dbError(error: { code?: string; message: string } | null): ActionState {
  if (!error) return null;
  if (error.code === "P0001" && error.message.startsWith("plan_limit_")) {
    const names: Record<string, string> = { plan_limit_children: "Faol bolalar", plan_limit_employees: "Faol xodimlar", plan_limit_groups: "Guruhlar" };
    return { error: (names[error.message] ?? "Tarif") + " limiti to'lgan. Tarifni yangilang yoki joy bo'shating." };
  }
  if (error.code === "23505") return { error: "Bunday yozuv allaqachon bor." };
  if (error.code === "23503") return { error: "Bu yozuvga boshqa ma'lumotlar bog'langan, o'chirib bo'lmaydi." };
  if (error.code === "42501") return { error: "Sizda bu amal uchun ruxsat yo'q." };
  console.error(error);
  return { error: "Saqlashda xatolik yuz berdi." };
}

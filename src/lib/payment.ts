import { money } from "./format";

export type Payment = {
  id: string; org_id: string; org_name: string; owner_name: string; phone: string; plan_name: string;
  price: number; days: number; state: "pending" | "approved" | "rejected"; created_at: string;
  paid_on?:string|null; payment_ref?:string|null; manual_note?:string|null;
  decided_at: string | null; channel: string | null; notified: boolean;
};
export const states = { pending: "Kutilmoqda", approved: "Tasdiqlangan", rejected: "Rad etilgan" };
export const reference = (id: string) => "#" + id.slice(0, 8).toUpperCase();
export function caption(p: Payment) {
  const line = (s: string) => s.replace(/[\r\n\u202a-\u202e\u2066-\u2069]/g, " ").slice(0,120);
  return ["🔔 Yangi to‘lov so‘rovi " + reference(p.id), "", "🏫 Bog‘cha — " + line(p.org_name),
    "👤 Egasi — " + line(p.owner_name), "📞 Aloqa — " + p.phone, "💎 Tarif — " + line(p.plan_name),
    "📅 Muddat — " + p.days + " kun", "💰 Summa — " + money(p.price), "🧾 Chek biriktirilgan",
    "", "Tasdiqlashdan oldin hisobga pul tushganini tekshiring."].join("\n");
}

export type Callback = { id: string; data?: string; from?: {id: number}; message?: { message_id: number; chat: {type: string; id: number} } };
export function parseDecision(query: Callback, chat: string) {
  const m = /^(yes|no):([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.exec(query?.data ?? "");
  if (!m || !chat || query.message?.chat?.type !== "private" || String(query.message.chat.id) !== chat || String(query.from?.id) !== chat) return null;
  return { id: m[2], approve: m[1] === "yes" };
}

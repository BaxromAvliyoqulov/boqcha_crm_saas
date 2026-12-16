const TZ = "Asia/Tashkent";

/** YYYY-MM-DD, O'zbekiston vaqti bo'yicha. */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
}

/** "YYYY-MM" ni tekshiradi va oyning birinchi hamda keyingi oyning birinchi kunini qaytaradi. */
export function monthRange(month: string | undefined, now = new Date()) {
  const value = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : today(now).slice(0, 7);
  const [y, m] = value.split("-").map(Number);
  const end = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { month: value, start: `${value}-01`, end };
}

export function money(value: number): string {
  return `${String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so'm`;
}

export function date(value: string): string {
  const [y, m, d] = value.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

/** "1 200 000" -> 1200000. Noto'g'ri bo'lsa null. */
export function parseAmount(value: unknown): number | null {
  const s = String(value ?? "").replace(/[\s']/g, "");
  if (!/^\d{1,12}$/.test(s)) return null;
  return Number(s);
}

export function loginToEmail(login: string): string | null {
  const s = login.trim().toLowerCase();
  return /^[a-z0-9._-]{3,32}$/.test(s) ? `${s}@users.boqcha.app` : null;
}

/** CSV katagi; Excel formulasi sifatida ishga tushmasligi uchun himoyalangan. */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

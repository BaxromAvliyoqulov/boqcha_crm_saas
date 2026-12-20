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

/** ISO timestamptz -> "08:15", O'zbekiston vaqti bo'yicha. */
export function time(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

/** "1 200 000" -> 1200000. Noto'g'ri bo'lsa null. */
export function parseAmount(value: unknown): number | null {
  const s = String(value ?? "").replace(/[\s']/g, "");
  if (!/^\d{1,12}$/.test(s)) return null;
  return Number(s);
}

/** Raqamlarni "2 000 000" ko'rinishida ajratadi (input uchun). */
export function formatAmount(value: string | number): string {
  const digits = String(value ?? "").replace(/\D/g, "").slice(0, 12);
  if (!digits) return "";
  const cleaned = digits.replace(/^0+(?=\d)/, "");
  return cleaned.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** O'zbekiston telefon raqamini "+998 90 123 45 67" ko'rinishiga keltiradi. */
export function formatUzPhone(value: string): string {
  const raw = value.replace(/\D/g, "");
  if (!raw) return "";
  const local = (raw.startsWith("998") ? raw.slice(3) : raw).slice(0, 9);
  const parts = [local.slice(0, 2), local.slice(2, 5), local.slice(5, 7), local.slice(7, 9)].filter(Boolean);
  return parts.length ? `+998 ${parts.join(" ")}` : "+998";
}

/** To'liq O'zbekiston raqamini tekshiradi ("+998 90 123 45 67"), aks holda null. */
export function normalizeUzPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  const full = digits.length === 9 ? `998${digits}` : digits;
  if (!/^998\d{9}$/.test(full)) return null;
  return formatUzPhone(full);
}

/** Ism/familiyani tozalaydi va bosh harfini katta qiladi; noto'g'ri bo'lsa null. */
export function cleanName(value: string): string | null {
  const s = value.replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 50) return null;
  if (!/^[\p{L}'’`ʻ\- ]+$/u.test(s)) return null;
  return s
    .split(" ")
    .map((w) => (w ? w[0].toLocaleUpperCase("uz-UZ") + w.slice(1) : ""))
    .join(" ");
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

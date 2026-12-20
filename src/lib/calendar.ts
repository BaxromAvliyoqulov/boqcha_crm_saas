const TZ = "Asia/Tashkent";

const UZ_HOLIDAYS: Record<string, string> = {
  "01-01": "Yangi yil",
  "03-08": "Xotin-qizlar kuni",
  "03-21": "Navro'z",
  "05-09": "Xotira kuni",
  "09-01": "Mustaqillik kuni",
  "10-01": "O'qituvchilar kuni",
  "12-08": "Konstitutsiya kuni",
};

const WEEKDAYS = ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"];

export type DayKind = "work" | "weekend" | "holiday";

export function dayInfo(isoDate: string): { kind: DayKind; shortDay: string; label?: string } {
  const mmdd = isoDate.slice(5, 10);
  const d = new Date(`${isoDate}T12:00:00Z`);
  const dow = d.getUTCDay();
  const shortDay = WEEKDAYS[dow];
  const holiday = UZ_HOLIDAYS[mmdd];
  if (holiday) return { kind: "holiday", shortDay, label: holiday };
  if (dow === 0 || dow === 6) return { kind: "weekend", shortDay, label: "Dam olish" };
  return { kind: "work", shortDay };
}

/**
 * Ish haftasining 5 kunini (Dushanba–Juma) qaytaradi.
 * Shanba kuni va yakshanba soat 12:00 gacha (Toshkent) eski/joriy hafta ko'rsatiladi.
 * Yakshanba soat 12:00 dan keyin avtomatik keyingi haftaga o'tadi.
 */
export function activeWorkWeek(now = new Date()): { dates: string[]; isNextWeek: boolean } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const y = get("year");
  const m = get("month");
  const day = get("day");
  const hour = get("hour");

  const d = new Date(Date.UTC(y, m - 1, day, 12));
  const dow = d.getUTCDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + mondayOffset);

  const isNextWeek = dow === 0 && hour >= 12;
  if (isNextWeek) d.setUTCDate(d.getUTCDate() + 7);

  const dates: string[] = [];
  for (let i = 0; i < 5; i++) {
    const cur = new Date(d.getTime());
    cur.setUTCDate(d.getUTCDate() + i);
    dates.push(cur.toISOString().slice(0, 10));
  }
  return { dates, isNextWeek };
}

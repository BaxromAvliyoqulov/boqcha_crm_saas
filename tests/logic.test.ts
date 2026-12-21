import { describe, expect, it } from "vitest";
import { activeWorkWeek, dayInfo } from "../src/lib/calendar";
import { findMatch, type KnownFace } from "../src/lib/face/match";
import { extractLivenessMetrics, isLiveSequence, type Point } from "../src/lib/face/liveness";
import { parseFaceInput } from "../src/lib/face/parse";
import { cleanName, csvCell, formatAmount, formatUzPhone, loginToEmail, monthRange, normalizeUzPhone, parseAmount, today } from "../src/lib/format";

const vec = (x: number) => [x, 0, 0];
const known: KnownFace[] = [
  { childId: "ali", embedding: vec(0) },
  { childId: "ali", embedding: vec(0.1) },
  { childId: "vali", embedding: vec(1) },
];

describe("yuz moslashtirish", () => {
  it("yaqin yuzni topadi", () => expect(findMatch(vec(0.05), known)).toBe("ali"));
  it("uzoq yuzni tanimaydi", () => expect(findMatch(vec(3), known)).toBeNull());
  it("ikki bola deyarli teng bo'lsa tanimaydi", () =>
    expect(findMatch(vec(0.2), [{ childId: "a", embedding: vec(0) }, { childId: "b", embedding: vec(0.41) }])).toBeNull());
  it("bazada yuz bo'lmasa null", () => expect(findMatch(vec(0), [])).toBeNull());
});

describe("yuz ma'lumotini tekshirish", () => {
  const photo = "data:image/jpeg;base64,AAAA";
  const e = JSON.stringify([Array(128).fill(0.1)]);
  it("to'g'ri ma'lumot", () => expect(parseFaceInput(photo, e)).toMatchObject({ jpeg: "AAAA" }));
  it("bo'sh bo'lsa null", () => expect(parseFaceInput("", "")).toBeNull());
  it("noto'g'ri bo'lsa rad etadi", () => {
    expect(parseFaceInput(photo, "[[1,2]]")).toBe("invalid");
    expect(parseFaceInput(photo, "xx")).toBe("invalid");
    expect(parseFaceInput("data:text/html;base64,AAAA", e)).toBe("invalid");
  });
});

describe("formatlar", () => {
  it("sana Toshkent vaqtida", () => expect(today(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01"));
  it("oy chegarasi", () => {
    expect(monthRange("2026-12")).toEqual({ month: "2026-12", start: "2026-12-01", end: "2027-01-01" });
    expect(monthRange("2026-13", new Date("2026-05-10T00:00:00Z")).month).toBe("2026-05");
  });
  it("summa", () => {
    expect(parseAmount("1 200 000")).toBe(1200000);
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
  it("login", () => {
    expect(loginToEmail(" Opa.1 ")).toBe("opa.1@users.boqcha.app");
    expect(loginToEmail("a@b")).toBeNull();
  });
  it("CSV formulaga aylanmaydi", () => expect(csvCell("=1+1")).toBe(`"'=1+1"`));
  it("summa ajratish", () => {
    expect(formatAmount("2000")).toBe("2 000");
    expect(formatAmount("2000000")).toBe("2 000 000");
    expect(formatAmount("200abc000")).toBe("200 000");
    expect(formatAmount("")).toBe("");
  });
  it("O'zbekiston telefoni", () => {
    expect(formatUzPhone("998990746257")).toBe("+998 99 074 62 57");
    expect(formatUzPhone("901234567")).toBe("+998 90 123 45 67");
    expect(normalizeUzPhone("90 123 45 67")).toBe("+998 90 123 45 67");
    expect(normalizeUzPhone("+998 90 123 45 67")).toBe("+998 90 123 45 67");
    expect(normalizeUzPhone("+998 +998 90 123 45 67")).toBeNull();
    expect(normalizeUzPhone("90123")).toBeNull();
  });
  it("ism tozalash", () => {
    expect(cleanName("  ali  ")).toBe("Ali");
    expect(cleanName("o'ktam")).toBe("O'ktam");
    expect(cleanName("Test123")).toBeNull();
    expect(cleanName("A")).toBeNull();
  });
  it("dam olish va bayram kunlari", () => {
    expect(dayInfo("2026-12-20").kind).toBe("weekend");
    expect(dayInfo("2026-12-19").kind).toBe("weekend");
    expect(dayInfo("2026-12-21").kind).toBe("work");
    expect(dayInfo("2026-03-21").kind).toBe("holiday");
  });
  it("ish haftasi yakshanba 12:00 dan keyin keyingi haftaga o'tadi", () => {
    // 2026-12-20 yakshanba; 06:00Z = 11:00 Toshkent, 07:00Z = 12:00 Toshkent
    const beforeNoon = activeWorkWeek(new Date("2026-12-20T06:00:00Z"));
    expect(beforeNoon.isNextWeek).toBe(false);
    expect(beforeNoon.dates).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
    const afterNoon = activeWorkWeek(new Date("2026-12-20T07:05:00Z"));
    expect(afterNoon.isNextWeek).toBe(true);
    expect(afterNoon.dates).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]);
  });
});

describe("yuz jonliligi", () => {
  const sample = { ear: 0.3, yaw: 0, pitch: 0.2, mouth: 0.05 };
  it("bir xil (statik rasm) kadrlarni jonli deb hisoblamaydi", () => {
    expect(isLiveSequence([sample, sample, sample])).toBe(false);
    expect(isLiveSequence([sample, sample])).toBe(false);
  });
  it("ko'z pirpiratish yoki bosh burilishini jonli deb tan oladi", () => {
    expect(isLiveSequence([sample, { ...sample, ear: 0.18 }, sample])).toBe(true);
    expect(isLiveSequence([sample, { ...sample, yaw: 0.07 }, sample])).toBe(true);
  });
  it("68 nuqtadan ko'rsatkichlarni hisoblaydi", () => {
    const pts: Point[] = Array.from({ length: 68 }, () => ({ x: 50, y: 50 }));
    pts[36] = { x: 20, y: 40 }; pts[39] = { x: 30, y: 40 };
    pts[37] = { x: 23, y: 38 }; pts[41] = { x: 23, y: 42 };
    pts[38] = { x: 27, y: 38 }; pts[40] = { x: 27, y: 42 };
    pts[42] = { x: 70, y: 40 }; pts[45] = { x: 80, y: 40 };
    pts[43] = { x: 73, y: 38 }; pts[47] = { x: 73, y: 42 };
    pts[44] = { x: 77, y: 38 }; pts[46] = { x: 77, y: 42 };
    pts[30] = { x: 50, y: 55 };
    pts[62] = { x: 50, y: 70 }; pts[66] = { x: 50, y: 74 };
    const m = extractLivenessMetrics(pts);
    expect(m).not.toBeNull();
    expect(m!.ear).toBeCloseTo(0.4, 2);
    expect(extractLivenessMetrics(pts.slice(0, 10))).toBeNull();
  });
});

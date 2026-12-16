import { describe, expect, it } from "vitest";
import { findMatch, type KnownFace } from "../src/lib/face/match";
import { parseFaceInput } from "../src/lib/face/parse";
import { csvCell, loginToEmail, monthRange, parseAmount, today } from "../src/lib/format";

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
});

import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { createReportWorkbook } from "../src/lib/report-workbook";

const report = {
  month: "2026-12",
  income: 500000,
  expense: 125000,
  studyDays: 12,
  byCategory: [],
  rows: [{
    id: "child-1", name: "=1+1", group: "Bog'cha", phone: "+998 90 123 45 67",
    active: true, days: 10, debt: 200000, currentDue: 150000, advance: 0,
  }],
};

describe("Excel hisobot", () => {
  it("xlsx faylida ustunlar, qiymatlar, formatlar va telefon saqlanadi", async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await createReportWorkbook(report).xlsx.writeBuffer());
    const sheet = workbook.getWorksheet("Oylik hisobot")!;

    expect(sheet.getCell("A4").value).toBe(500000);
    expect(sheet.getCell("C4").value).toBe(125000);
    expect(sheet.getCell("E4").value).toBe(375000);
    expect(sheet.getRow(7).values).toEqual([, "Bola", "Guruh", "Telefon", "Kelgan kunlar", "O'qish kunlari", "Qarz", "Shu oy qoldig'i", "Avans"]);
    expect(sheet.getCell("A8").value).toBe("=1+1");
    expect(sheet.getCell("A8").type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getCell("C8").value).toBe(report.rows[0].phone);
    expect(sheet.getCell("D8").value).toBe(10);
    expect(sheet.getCell("E8").value).toBe(12);
    expect(sheet.getCell("F8").value).toBe(200000);
    expect(sheet.getCell("G8").value).toBe(150000);
    expect(sheet.getCell("H8").value).toBe(0);
    expect(sheet.getCell("F8").numFmt).toContain("so'm");
    expect(sheet.getCell("A7").font.bold).toBe(true);
    expect(sheet.views[0].state).toBe("frozen");
    expect(sheet.autoFilter).toBe("A7:H8");
  });

  it("bo'sh hisobotda ham sarlavha va jamilar bor", async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await createReportWorkbook({ ...report, rows: [], income: 0, expense: 0, studyDays: 0 }).xlsx.writeBuffer());
    const sheet = workbook.getWorksheet("Oylik hisobot")!;

    expect(sheet.rowCount).toBe(7);
    expect(sheet.getCell("A4").value).toBe(0);
    expect(sheet.getCell("A7").value).toBe("Bola");
    expect(sheet.autoFilter).toBe("A7:H7");
  });
});

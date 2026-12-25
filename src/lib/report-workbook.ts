import ExcelJS from "exceljs";
import type { monthReport } from "./report";
import type { ExpenseDue } from "./expense-management";

type Report = Awaited<ReturnType<typeof monthReport>>;

const currencyFormat = '#,##0 "so\'m"';
const headerColor = "FF312E81";

export function createReportWorkbook(report: Report, financialDues: ExpenseDue[] = []) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Oylik hisobot", {
    views: [{ state: "frozen", ySplit: 7, showGridLines: false }],
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:7" },
  });

  sheet.columns = [
    { width: 40 },
    { width: 26 },
    { width: 24 },
    { width: 19 },
    { width: 19 },
    { width: 22 },
    { width: 24 },
    { width: 22 },
  ];

  sheet.mergeCells("A1:H1");
  const title = sheet.getCell("A1");
  title.value = "Bog'cha CRM — Oylik hisobot";
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } };
  title.font = { name: "Calibri", size: 20, bold: true, color: { argb: "FFFFFFFF" } };
  title.alignment = { vertical: "middle", indent: 1 };
  sheet.getRow(1).height = 36;

  sheet.mergeCells("A2:H2");
  const period = sheet.getCell("A2");
  period.value = `Oy: ${report.month}  |  O'qish kunlari: ${report.studyDays}`;
  period.font = { name: "Calibri", size: 11, color: { argb: "FF475569" } };
  period.alignment = { vertical: "middle", indent: 1 };
  sheet.getRow(2).height = 27;

  const summaries = [
    { labelRange: "A3:B3", valueRange: "A4:B4", label: "Tushum", value: report.income, color: "FF047857", background: "FFECFDF5" },
    { labelRange: "C3:D3", valueRange: "C4:D4", label: "Xarajat", value: report.expense, color: "FFB45309", background: "FFFFFBEB" },
    { labelRange: "E3:H3", valueRange: "E4:H4", label: "Farq (Sof)", value: report.income - report.expense, color: report.income < report.expense ? "FFB91C1C" : "FF4338CA", background: "FFEEF2FF" },
  ];
  for (const summary of summaries) {
    sheet.mergeCells(summary.labelRange);
    sheet.mergeCells(summary.valueRange);
    const label = sheet.getCell(summary.labelRange.split(":")[0]);
    const value = sheet.getCell(summary.valueRange.split(":")[0]);
    label.value = summary.label;
    value.value = summary.value;
    for (const cell of [label, value]) {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: summary.background } };
      cell.alignment = { vertical: "middle", indent: 1 };
      cell.font = { name: "Calibri", size: cell === label ? 11 : 18, bold: true, color: { argb: summary.color } };
    }
    value.numFmt = currencyFormat;
  }
  sheet.getRow(3).height = 23;
  sheet.getRow(4).height = 33;
  sheet.getRow(5).height = 12;

  sheet.mergeCells("A6:H6");
  const section = sheet.getCell("A6");
  section.value = "Bolalar — davomat, tanlangan oy bo‘yicha qarz va avans";
  section.font = { name: "Calibri", size: 12, bold: true, color: { argb: headerColor } };
  section.alignment = { vertical: "middle" };
  sheet.getRow(6).height = 27;

  const headers = sheet.getRow(7);
  headers.values = ["Bola", "Guruh", "Telefon", "Kelgan kunlar", "O'qish kunlari", "Qarz", "Shu oy qoldig'i", "Avans"];
  headers.height = 29;
  headers.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } };
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true, indent: 1 };
  });

  for (const entry of report.rows) {
    // ExcelJS string values are stored as text, including phone numbers and formula-like names.
    const row = sheet.addRow([entry.name, entry.group, entry.phone, entry.days, report.studyDays, entry.debt, entry.currentDue, entry.advance]);
    row.height = 25;
    row.eachCell({ includeEmpty: true }, (cell, column) => {
      cell.font = {
        name: "Calibri", size: 11,
        color: { argb: column === 8 && Number(cell.value)>0 ? "FF047857" : column >= 6 && Number(cell.value) > 0 ? "FFB91C1C" : "FF1E293B" },
      };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: row.number % 2 === 0 ? "FFF1F5F9" : "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: column <= 3 ? "left" : column <= 5 ? "center" : "right", indent: column <= 3 || column >= 6 ? 1 : 0 };
      if (column >= 6) cell.numFmt = currencyFormat;
      if (column === 3) cell.numFmt = "@";
    });
  }
  sheet.autoFilter = `A7:H${sheet.rowCount}`;
  const finance = workbook.addWorksheet("Xarajatlar", { views: [{ state: "frozen", ySplit: 2, showGridLines: false }] });
  finance.columns = [{ width: 38 }, { width: 28 }, { width: 20 }, { width: 20 }, { width: 22 }, { width: 22 }];
  finance.mergeCells("A1:F1");
  finance.getCell("A1").value = `Xarajatlar hisoboti — ${report.month}`;
  finance.getCell("A1").font = { name: "Calibri", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
  finance.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } };
  finance.getCell("A1").alignment = { vertical: "middle", indent: 1 };
  finance.getRow(1).height = 34;
  const styleFinanceHeader = (row: ExcelJS.Row) => {
    row.height = 25;
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", indent: 1 };
    });
  };
  styleFinanceHeader(finance.addRow(["Toifa", "Haqiqiy chiqim"]));
  for (const [name, amount] of report.byCategory) {
    const row = finance.addRow([name, amount]);
    row.getCell(2).numFmt = currencyFormat;
  }
  const totalRow = finance.addRow(["Jami", report.expense]);
  totalRow.font = { bold: true };
  totalRow.getCell(2).numFmt = currencyFormat;
  finance.addRow([]);
  styleFinanceHeader(finance.addRow(["Nomi", "Toifa", "Muddat", "Hisoblangan", "To'langan", "Qoldiq"]));
  for (const due of financialDues) {
    const row = finance.addRow([due.label, due.category, due.due_on, due.expected, due.paid, due.remaining]);
    for (const column of [4, 5, 6]) row.getCell(column).numFmt = currencyFormat;
  }

  return workbook;
}

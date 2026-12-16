import type { NextRequest } from "next/server";
import { requireOwner } from "@/lib/auth";
import { csvCell } from "@/lib/format";
import { monthReport } from "@/lib/report";

export async function GET(request: NextRequest) {
  const { supabase } = await requireOwner();
  const r = await monthReport(supabase, request.nextUrl.searchParams.get("month") ?? undefined);
  const table: (string | number)[][] = [
    ["Oy", r.month],
    ["Tushum", r.income],
    ["Xarajat", r.expense],
    ["Farq", r.income - r.expense],
    [],
    ["Bola", "Guruh", "Telefon", "Kelgan kunlar", "O'qish kunlari", "Qarz", "Shu oy qoldig'i"],
    ...r.rows.map((x) => [x.name, x.group, x.phone, x.days, r.studyDays, x.debt, x.currentDue]),
  ];
  // BOM: Excel o'zbekcha harflarni to'g'ri ochishi uchun.
  const csv = "\uFEFF" + table.map((row) => row.map(csvCell).join(";")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="hisobot-${r.month}.csv"`,
    },
  });
}

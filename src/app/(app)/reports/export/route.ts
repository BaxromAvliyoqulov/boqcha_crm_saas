import type { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { monthReport } from "@/lib/report";
import { listExpenseDues } from "@/lib/expense-management";
import { createReportWorkbook } from "@/lib/report-workbook";

export async function GET(request: NextRequest) {
  const { supabase } = await requirePermission("reports.export");
  const report = await monthReport(supabase, request.nextUrl.searchParams.get("month") ?? undefined);
  const financialDues = await listExpenseDues(supabase, report.month);
  const workbook = createReportWorkbook(report, financialDues);
  const file = new Uint8Array(await workbook.xlsx.writeBuffer());

  return new Response(file, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="hisobot-${report.month}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

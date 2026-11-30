// OSSZ ATELIER — single payroll period.
// GET   /api/atelier/accounting/payroll/[id]          — accounting.salaries
// PATCH /api/atelier/accounting/payroll/[id]
//   { action: "approve" }    — accounting.approve (DRAFT → APPROVED)
//   { action: "updateNotes", notes } — accounting.salaries

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializePayrollPeriod, type PayrollPeriodRow } from "@/lib/atelier/finance";

async function loadPeriodWithLines(id: string): Promise<PayrollPeriodRow> {
  const period = await db.payrollPeriod.findUnique({ where: { id } });
  if (!period) throw new ApiError(404, "Payroll period not found.");
  const lines = await db.payrollLine.findMany({
    where: { payrollPeriodId: id },
    orderBy: { staffName: "asc" },
  });
  return serializePayrollPeriod(
    period,
    {
      lineCount: lines.length,
      totalNetPay: lines.reduce((s, l) => s + l.netPay, 0),
      paidTotal: lines.filter((l) => l.paymentStatus === "PAID").reduce((s, l) => s + l.netPay, 0),
    },
    lines
  );
}

export const GET = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    await requirePermission("accounting.salaries");
    const { id } = await params;
    return json({ period: await loadPeriodWithLines(id) });
  }
);

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({
    action: z.literal("updateNotes"),
    notes: z.string().trim().max(2000).optional(),
  }),
]);

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const body = await parseBody(req, patchSchema);

    const existing = await db.payrollPeriod.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Payroll period not found.");

    if (body.action === "approve") {
      const user = await requirePermission("accounting.approve");
      if (existing.status !== "DRAFT") {
        throw new ApiError(400, "Only draft payroll periods can be approved.");
      }
      await db.payrollPeriod.update({
        where: { id },
        data: {
          status: "APPROVED",
          approvedById: user.id,
          approvedByName: user.name,
          approvedAt: new Date(),
        },
      });
      await logAudit(user, "PAYROLL_APPROVED", "PAYROLL_PERIOD", id, {
        label: existing.label,
      });
      return json({ period: await loadPeriodWithLines(id) });
    }

    // updateNotes
    const user = await requirePermission("accounting.salaries");
    await db.payrollPeriod.update({
      where: { id },
      data: { notes: body.notes || null },
    });
    await logAudit(user, "PAYROLL_NOTES_UPDATED", "PAYROLL_PERIOD", id, {
      label: existing.label,
    });
    return json({ period: await loadPeriodWithLines(id) });
  }
);

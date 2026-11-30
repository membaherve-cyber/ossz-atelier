// OSSZ ATELIER — payroll line editing & salary payment recording.
// PATCH /api/atelier/accounting/payroll/[id]/lines/[lineId]
//   (a) { baseSalary?, allowances?, deductions?, advancesRecovered?, bonuses?, remarks? }
//       — accounting.salaries; ONLY while the period is DRAFT; netPay is recomputed;
//         advancesRecovered may not exceed the staff's outstanding advances.
//   (b) { action: "markPaid", paymentDate?, paymentMethod?, transactionRef? }
//       — accounting.salaries; ONLY while the period is APPROVED or PARTIALLY_PAID.
//         Records the salary payment, creates PAYROLL AdvanceRecovery rows
//         (FIFO against the staff's outstanding advances) and updates the
//         period status. Recovered advances are NOT new expenses.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { notifyUsers } from "@/lib/atelier/notify";
import {
  serializePayrollLine,
  serializePayrollPeriod,
  type PayrollLineRow,
  type PayrollPeriodRow,
} from "@/lib/atelier/finance";
import { PAYMENT_METHODS } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

const editSchema = z.object({
  baseSalary: z.number().int().min(0).max(10_000_000).optional(),
  allowances: z.number().int().min(0).max(5_000_000).optional(),
  deductions: z.number().int().min(0).max(10_000_000).optional(),
  advancesRecovered: z.number().int().min(0).max(10_000_000).optional(),
  bonuses: z.number().int().min(0).max(10_000_000).optional(),
  remarks: z.string().trim().max(2000).optional(),
});

const markPaidSchema = z.object({
  action: z.literal("markPaid"),
  paymentDate: isoDate.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  transactionRef: z.string().trim().max(100).optional(),
});

const patchSchema = z.union([markPaidSchema, editSchema]);

type Period = {
  id: string;
  label: string;
  periodStart: Date;
  periodEnd: Date;
  status: string;
  notes: string | null;
  createdByName: string | null;
  approvedByName: string | null;
  approvedAt: Date | null;
};

async function periodPayload(period: Period): Promise<PayrollPeriodRow> {
  const lines = await db.payrollLine.findMany({
    where: { payrollPeriodId: period.id },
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

export const PATCH = withApi(
  async (
    req: Request,
    { params }: { params: Promise<{ id: string; lineId: string }> }
  ) => {
    const { id, lineId } = await params;
    const body = await parseBody(req, patchSchema);

    const period = (await db.payrollPeriod.findUnique({ where: { id } })) as Period | null;
    if (!period) throw new ApiError(404, "Payroll period not found.");
    const line = await db.payrollLine.findUnique({ where: { id: lineId } });
    if (!line || line.payrollPeriodId !== id) {
      throw new ApiError(404, "Payroll line not found in this period.");
    }

    // ------------------------------------------------------------------ edit
    if (!("action" in body)) {
      const user = await requirePermission("accounting.salaries");
      if (period.status !== "DRAFT") {
        throw new ApiError(400, "Payroll lines can only be edited while the period is a draft.");
      }

      const next = {
        baseSalary: body.baseSalary ?? line.baseSalary,
        allowances: body.allowances ?? line.allowances,
        deductions: body.deductions ?? line.deductions,
        advancesRecovered: body.advancesRecovered ?? line.advancesRecovered,
        bonuses: body.bonuses ?? line.bonuses,
        remarks: body.remarks ?? line.remarks,
      };

      if (next.advancesRecovered > 0) {
        const advances = await db.staffAdvance.findMany({
          where: {
            staffId: line.staffId,
            status: { in: ["DISBURSED", "PARTIALLY_RECOVERED"] },
          },
          select: { amount: true, recoveredAmount: true },
        });
        const outstanding = advances.reduce(
          (s, a) => s + Math.max(0, a.amount - a.recoveredAmount),
          0
        );
        if (next.advancesRecovered > outstanding) {
          throw new ApiError(
            400,
            `The advance recovery amount exceeds the staff's outstanding advance balance of ${outstanding} FCFA.`
          );
        }
      }

      const netPay =
        next.baseSalary + next.allowances + next.bonuses - next.deductions - next.advancesRecovered;

      const updated = await db.payrollLine.update({
        where: { id: lineId },
        data: { ...next, netPay },
      });

      await logAudit(user, "PAYROLL_LINE_UPDATED", "PAYROLL_LINE", lineId, {
        periodLabel: period.label,
        staffName: line.staffName,
        previousNetPay: line.netPay,
        netPay,
      });

      const payload: PayrollLineRow = serializePayrollLine(updated);
      return json({ line: payload });
    }

    // ------------------------------------------------------------- markPaid
    const user = await requirePermission("accounting.salaries");
    if (period.status !== "APPROVED" && period.status !== "PARTIALLY_PAID") {
      throw new ApiError(400, "Salaries can only be paid after the period is approved.");
    }
    if (line.paymentStatus === "PAID") {
      throw new ApiError(400, "This salary line has already been paid.");
    }

    const paymentDate = body.paymentDate ? new Date(body.paymentDate) : new Date();
    const paymentMethod = body.paymentMethod ?? null;
    const transactionRef = body.transactionRef || null;

    // Pre-compute the FIFO advance recovery plan OUTSIDE the transaction.
    const staffAdvances = await db.staffAdvance.findMany({
      where: {
        staffId: line.staffId,
        status: { in: ["DISBURSED", "PARTIALLY_RECOVERED"] },
      },
      orderBy: [{ dateIssued: "asc" }, { createdAt: "asc" }],
      select: { id: true, amount: true, recoveredAmount: true },
    });
    let remaining = line.advancesRecovered;
    const recoveries = staffAdvances
      .map((a) => {
        const outstanding = Math.max(0, a.amount - a.recoveredAmount);
        const take = Math.min(remaining, outstanding);
        remaining -= take;
        return { advance: a, take };
      })
      .filter((r) => r.take > 0);

    // Pre-fetch the other lines to recompute the period status after commit.
    // Once this line becomes PAID, the period is fully paid when every other
    // line is already PAID.
    const otherLines = await db.payrollLine.findMany({
      where: { payrollPeriodId: id },
      select: { id: true, paymentStatus: true },
    });
    const othersPaid = otherLines
      .filter((l) => l.id !== lineId)
      .every((l) => l.paymentStatus === "PAID");
    const nextPeriodStatus = othersPaid ? "PAID" : "PARTIALLY_PAID";

    const updatedLine = await db.$transaction(async (tx) => {
      const paid = await tx.payrollLine.update({
        where: { id: lineId },
        data: {
          paymentStatus: "PAID",
          paymentDate,
          paymentMethod,
          transactionRef,
        },
      });

      // FIFO advance recoveries (source PAYROLL) — never new expenses.
      for (const r of recoveries) {
        const newRecovered = r.advance.recoveredAmount + r.take;
        await tx.advanceRecovery.create({
          data: {
            advanceId: r.advance.id,
            amount: r.take,
            date: paymentDate,
            source: "PAYROLL",
            payrollPeriodId: id,
            recordedById: user.id,
            recordedByName: user.name,
            note: `Payroll recovery — ${period.label}`,
          },
        });
        await tx.staffAdvance.update({
          where: { id: r.advance.id },
          data: {
            recoveredAmount: newRecovered,
            status: newRecovered >= r.advance.amount ? "FULLY_RECOVERED" : "PARTIALLY_RECOVERED",
          },
        });
      }

      if (nextPeriodStatus !== period.status) {
        await tx.payrollPeriod.update({
          where: { id },
          data: { status: nextPeriodStatus },
        });
      }

      return paid;
    });

    // Notifications & audit AFTER the commit (best-effort).
    await notifyUsers(
      [line.staffId],
      "SALARY_PAID",
      "Salary paid",
      `Your salary for ${period.label} has been recorded as paid.`
    );
    await logAudit(user, "PAYROLL_LINE_PAID", "PAYROLL_LINE", lineId, {
      periodLabel: period.label,
      staffName: line.staffName,
      netPay: line.netPay,
      paymentDate: paymentDate.toISOString(),
      paymentMethod,
      advancesRecovered: recoveries.reduce((s, r) => s + r.take, 0),
      periodStatus: nextPeriodStatus,
    });

    const freshPeriod = (await db.payrollPeriod.findUnique({ where: { id } })) as Period;
    return json({
      line: serializePayrollLine(updatedLine),
      period: await periodPayload(freshPeriod),
    });
  }
);

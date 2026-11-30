// OSSZ ATELIER — payroll periods (confidential).
// GET  /api/atelier/accounting/payroll — accounting.salaries (periods with aggregates)
// POST /api/atelier/accounting/payroll — accounting.salaries (create period + auto lines)

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import {
  outstandingAdvancesForStaff,
  serializePayrollPeriod,
  type PayrollPeriodRow,
} from "@/lib/atelier/finance";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

export const GET = withApi(async () => {
  await requirePermission("accounting.salaries");

  const periods = await db.payrollPeriod.findMany({
    orderBy: { periodStart: "desc" },
  });
  const lines = await db.payrollLine.findMany({
    select: { payrollPeriodId: true, netPay: true, paymentStatus: true },
  });

  const statsByPeriod = new Map<string, { lineCount: number; totalNetPay: number; paidTotal: number }>();
  for (const l of lines) {
    const cur = statsByPeriod.get(l.payrollPeriodId) ?? { lineCount: 0, totalNetPay: 0, paidTotal: 0 };
    cur.lineCount += 1;
    cur.totalNetPay += l.netPay;
    if (l.paymentStatus === "PAID") cur.paidTotal += l.netPay;
    statsByPeriod.set(l.payrollPeriodId, cur);
  }

  const periodsPayload: PayrollPeriodRow[] = periods.map((p) =>
    serializePayrollPeriod(
      p,
      statsByPeriod.get(p.id) ?? { lineCount: 0, totalNetPay: 0, paidTotal: 0 }
    )
  );

  return json({ periods: periodsPayload });
});

// ---------------------------------------------------------------------------
// POST — create a payroll period with auto-computed lines:
//   baseSalary   = profile.rate (MONTHLY_FIXED) else 0 (management edits later)
//   allowances   = profile.allowance
//   advancesRecovered = suggested outstanding advance balance (capped at
//                      baseSalary + allowances)
//   bonuses/deductions = 0
//   netPay = base + allowances + bonuses - deductions - advancesRecovered
// ---------------------------------------------------------------------------

const createSchema = z.object({
  label: z.string().trim().min(1, "Label is required").max(100),
  periodStart: isoDate,
  periodEnd: isoDate,
  notes: z.string().trim().max(2000).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.salaries");
  const body = await parseBody(req, createSchema);

  const start = new Date(body.periodStart);
  const end = new Date(body.periodEnd);
  if (end < start) {
    throw new ApiError(400, "The period end date must be after the period start date.");
  }

  // Pre-computed reads OUTSIDE the transaction.
  const clash = await db.payrollPeriod.findUnique({ where: { label: body.label } });
  if (clash) throw new ApiError(409, "A payroll period with this label already exists.");

  // Latest ACTIVE profile per staff member.
  const profiles = await db.salaryProfile.findMany({
    where: { status: "ACTIVE" },
    include: { staff: { select: { id: true, name: true } } },
    orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
  });
  const latestByStaff = new Map<string, (typeof profiles)[number]>();
  for (const p of profiles) {
    if (!latestByStaff.has(p.staffId)) latestByStaff.set(p.staffId, p);
  }

  // Suggested advance recovery: outstanding balance per staff.
  const outstanding = await outstandingAdvancesForStaff([...latestByStaff.keys()]);

  const lineRows = [...latestByStaff.values()].map((profile) => {
    const baseSalary = profile.remunerationType === "MONTHLY_FIXED" ? profile.rate : 0;
    const allowances = profile.allowance;
    const cap = baseSalary + allowances;
    const outstandingAdvance = outstanding.get(profile.staffId) ?? 0;
    const advancesRecovered = Math.min(outstandingAdvance, cap);
    const bonuses = 0;
    const deductions = 0;
    const netPay = baseSalary + allowances + bonuses - deductions - advancesRecovered;
    return {
      staffId: profile.staffId,
      staffName: profile.staff.name,
      baseSalary,
      allowances,
      deductions,
      advancesRecovered,
      bonuses,
      netPay,
    };
  });
  const totalNetPay = lineRows.reduce((s, l) => s + l.netPay, 0);

  const period = await db.$transaction(async (tx) => {
    const created = await tx.payrollPeriod.create({
      data: {
        label: body.label,
        periodStart: start,
        periodEnd: end,
        notes: body.notes || null,
        createdById: user.id,
        createdByName: user.name,
      },
    });
    if (lineRows.length > 0) {
      await tx.payrollLine.createMany({
        data: lineRows.map((l) => ({ ...l, payrollPeriodId: created.id })),
      });
    }
    return created;
  });

  await logAudit(user, "PAYROLL_CREATED", "PAYROLL_PERIOD", period.id, {
    label: period.label,
    lineCount: lineRows.length,
    totalNetPay,
    advancesRecovered: lineRows.reduce((s, l) => s + l.advancesRecovered, 0),
  });

  const lines = await db.payrollLine.findMany({
    where: { payrollPeriodId: period.id },
    orderBy: { staffName: "asc" },
  });

  const payload: PayrollPeriodRow = serializePayrollPeriod(
    period,
    { lineCount: lines.length, totalNetPay, paidTotal: 0 },
    lines
  );

  return json({ period: payload }, 201);
});

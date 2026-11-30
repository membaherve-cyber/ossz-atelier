// OSSZ ATELIER — staff advances.
// GET  /api/atelier/accounting/advances?staffId=&status= — list with recoveries
// POST /api/atelier/accounting/advances — record (accounting.manage)
// Advances are money already handed to an employee; recovery is a repayment,
// never a new expense.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { nextAdvanceRef, serializeAdvance, type AdvanceRow } from "@/lib/atelier/finance";
import { ADVANCE_STATUSES, PAYMENT_METHODS } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

// ---------------------------------------------------------------------------
// GET — advances with their recovery history
// ---------------------------------------------------------------------------

const listQuerySchema = z.object({
  staffId: z.string().optional(),
  status: z.enum(ADVANCE_STATUSES).optional(),
});

export const GET = withApi(async (req: Request) => {
  await requirePermission("accounting.view");
  const q = parseQuery(req, listQuerySchema);

  const where: Record<string, unknown> = {};
  if (q.staffId) where.staffId = q.staffId;
  if (q.status) where.status = q.status;

  const advances = await db.staffAdvance.findMany({
    where,
    include: {
      staff: { select: { name: true } },
      recoveries: { orderBy: [{ date: "asc" }, { createdAt: "asc" }] },
    },
    orderBy: [{ dateIssued: "desc" }, { createdAt: "desc" }],
  });

  const rows: AdvanceRow[] = advances.map((a) => serializeAdvance(a, a.recoveries));
  return json({ advances: rows });
});

// ---------------------------------------------------------------------------
// POST — record an advance request/disbursement proposal (accounting.manage)
// ---------------------------------------------------------------------------

const createSchema = z.object({
  staffId: z.string().min(1, "Staff account is required"),
  amount: z
    .number()
    .int("Amount must be a whole number")
    .min(1, "Amount must be at least 1 FCFA")
    .max(50_000_000, "Amount cannot exceed 50,000,000 FCFA"),
  dateIssued: isoDate,
  reason: z.string().trim().max(500).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  repaymentPlan: z.string().trim().max(500).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const body = await parseBody(req, createSchema);

  const staff = await db.user.findUnique({ where: { id: body.staffId } });
  if (!staff || !staff.isActive) {
    throw new ApiError(400, "The selected staff account is invalid or inactive.");
  }

  const reference = await nextAdvanceRef();

  const created = await db.$transaction(async (tx) =>
    tx.staffAdvance.create({
      data: {
        reference,
        staffId: body.staffId,
        amount: body.amount,
        dateIssued: new Date(body.dateIssued),
        reason: body.reason || null,
        paymentMethod: body.paymentMethod ?? null,
        repaymentPlan: body.repaymentPlan || null,
        recoveredAmount: 0,
        status: "PENDING_APPROVAL",
        recordedById: user.id,
        recordedByName: user.name,
      },
    })
  );

  await logAudit(user, "ADVANCE_RECORDED", "STAFF_ADVANCE", created.id, {
    reference,
    staffName: staff.name,
    amount: body.amount,
  });

  const fresh = await db.staffAdvance.findUnique({
    where: { id: created.id },
    include: { staff: { select: { name: true } }, recoveries: true },
  });
  if (!fresh) throw new ApiError(404, "Advance not found.");

  return json({ advance: serializeAdvance(fresh) }, 201);
});

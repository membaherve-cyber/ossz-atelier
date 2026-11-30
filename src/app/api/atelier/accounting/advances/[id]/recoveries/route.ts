// OSSZ ATELIER — manual advance recovery recording.
// POST /api/atelier/accounting/advances/[id]/recoveries — accounting.manage
// Records a repayment (source MANUAL), updates the advance's recoveredAmount
// and status. Recovered advances are NOT new expenses.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeAdvance, serializeRecovery } from "@/lib/atelier/finance";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

const createSchema = z.object({
  amount: z
    .number()
    .int("Amount must be a whole number")
    .min(1, "Amount must be at least 1 FCFA")
    .max(50_000_000, "Amount cannot exceed 50,000,000 FCFA"),
  date: isoDate,
  note: z.string().trim().max(500).optional(),
});

export const POST = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const user = await requirePermission("accounting.manage");
    const body = await parseBody(req, createSchema);

    const advance = await db.staffAdvance.findUnique({
      where: { id },
      include: { staff: { select: { name: true } } },
    });
    if (!advance) throw new ApiError(404, "Advance not found.");
    if (advance.status !== "DISBURSED" && advance.status !== "PARTIALLY_RECOVERED") {
      throw new ApiError(400, "Recoveries can only be recorded against disbursed advances.");
    }

    const outstanding = Math.max(0, advance.amount - advance.recoveredAmount);
    if (body.amount > outstanding) {
      throw new ApiError(
        400,
        `The recovery amount exceeds the outstanding balance of ${outstanding} FCFA.`
      );
    }

    const newRecovered = advance.recoveredAmount + body.amount;
    const newStatus = newRecovered >= advance.amount ? "FULLY_RECOVERED" : "PARTIALLY_RECOVERED";

    const recovery = await db.$transaction(async (tx) => {
      const created = await tx.advanceRecovery.create({
        data: {
          advanceId: advance.id,
          amount: body.amount,
          date: new Date(body.date),
          source: "MANUAL",
          recordedById: user.id,
          recordedByName: user.name,
          note: body.note || null,
        },
      });
      await tx.staffAdvance.update({
        where: { id: advance.id },
        data: { recoveredAmount: newRecovered, status: newStatus },
      });
      return created;
    });

    await logAudit(user, "ADVANCE_RECOVERED", "STAFF_ADVANCE", advance.id, {
      reference: advance.reference,
      staffName: advance.staff.name,
      recovered: body.amount,
      recoveredTotal: newRecovered,
      outstandingAfter: Math.max(0, advance.amount - newRecovered),
      source: "MANUAL",
    });

    const fresh = await db.staffAdvance.findUnique({
      where: { id: advance.id },
      include: { staff: { select: { name: true } }, recoveries: true },
    });
    if (!fresh) throw new ApiError(404, "Advance not found.");

    return json(
      {
        recovery: serializeRecovery(recovery),
        advance: serializeAdvance(fresh, fresh.recoveries),
      },
      201
    );
  }
);

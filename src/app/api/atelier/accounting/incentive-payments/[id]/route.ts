// OSSZ ATELIER — incentive payment recording (accounting side).
// PATCH /api/atelier/accounting/incentive-payments/[id]
//   { action: "markPaid", paymentDate?, paymentMethod? } — incentives.payment
// Updates the IncentivePayment AND mirrors the payment to the source
// IncentiveRecord (paymentStatus PAID + paymentDate). Staff is notified.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { notifyUsers } from "@/lib/atelier/notify";
import { serializeIncentivePayment } from "@/lib/atelier/finance";
import { PAYMENT_METHODS } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

const patchSchema = z.object({
  action: z.literal("markPaid"),
  paymentDate: isoDate.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
});

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const user = await requirePermission("incentives.payment");
    const body = await parseBody(req, patchSchema);

    const incentive = await db.incentivePayment.findUnique({ where: { id } });
    if (!incentive) throw new ApiError(404, "Incentive payment not found.");
    if (incentive.paymentStatus === "PAID") {
      throw new ApiError(400, "This incentive payment has already been recorded as paid.");
    }

    const paymentDate = body.paymentDate ? new Date(body.paymentDate) : new Date();
    const paymentMethod = body.paymentMethod ?? null;

    const updated = await db.$transaction(async (tx) => {
      const paid = await tx.incentivePayment.update({
        where: { id },
        data: { paymentStatus: "PAID", paymentDate, paymentMethod },
      });
      // Mirror to the source incentive record (if it still exists).
      await tx.incentiveRecord.updateMany({
        where: { id: incentive.incentiveRecordId },
        data: { paymentStatus: "PAID", paymentDate },
      });
      return paid;
    });

    await logAudit(user, "INCENTIVE_PAID", "INCENTIVE_PAYMENT", id, {
      incentiveRecordId: incentive.incentiveRecordId,
      staffName: incentive.staffName,
      period: incentive.period,
      amount: incentive.amount,
      paymentDate: paymentDate.toISOString(),
      paymentMethod,
    });

    await notifyUsers(
      [incentive.staffId],
      "INCENTIVE_PAID",
      "Incentive paid",
      `Your incentive of ${incentive.amount} FCFA for ${incentive.period} has been paid.`
    );

    return json({ incentive: serializeIncentivePayment(updated) });
  }
);

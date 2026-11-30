// OSSZ ATELIER — purchase payment update.
// PATCH /api/atelier/accounting/purchases/[id] — accounting.manage
//   { paidAmount?, paymentMethod? } → paymentStatus recomputed server-side.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { derivePurchasePaymentStatus, serializePurchase } from "@/lib/atelier/finance";
import { PAYMENT_METHODS } from "@/lib/atelier/constants";

const patchSchema = z.object({
  paidAmount: z
    .number()
    .int("Paid amount must be a whole number")
    .min(0)
    .max(100_000_000)
    .optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
});

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const user = await requirePermission("accounting.manage");
    const body = await parseBody(req, patchSchema);

    const existing = await db.purchase.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Purchase not found.");

    const paidAmount = body.paidAmount ?? existing.paidAmount;
    if (paidAmount > existing.totalCost) {
      throw new ApiError(400, "The paid amount cannot exceed the total cost of the purchase.");
    }
    const paymentStatus = derivePurchasePaymentStatus(paidAmount, existing.totalCost);

    const data: Record<string, unknown> = { paidAmount, paymentStatus };
    if (body.paymentMethod !== undefined) data.paymentMethod = body.paymentMethod;

    await db.purchase.update({ where: { id }, data });
    await logAudit(user, "PURCHASE_PAYMENT_UPDATED", "PURCHASE", id, {
      reference: existing.reference,
      paidAmount,
      previousPaidAmount: existing.paidAmount,
      paymentStatus,
      paymentMethod: body.paymentMethod ?? existing.paymentMethod,
    });

    const fresh = await db.purchase.findUnique({
      where: { id },
      include: {
        supplier: { select: { name: true } },
        order: { select: { orderNumber: true } },
        items: true,
      },
    });
    if (!fresh) throw new ApiError(404, "Purchase not found.");

    return json({ purchase: serializePurchase(fresh) });
  }
);

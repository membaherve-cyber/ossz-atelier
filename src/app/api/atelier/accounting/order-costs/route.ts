// OSSZ ATELIER — explicit labour cost allocations per order.
// POST   /api/atelier/accounting/order-costs — accounting.manage
//        { orderId, amount, note? } → OrderLabourAllocation
// DELETE /api/atelier/accounting/order-costs?id=... — accounting.manage
//
// Recorded expenses and purchases linked to the order are aggregated
// automatically; labour needs a transparent, explicit allocation.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";

const createSchema = z.object({
  orderId: z.string().min(1, "Order is required"),
  amount: z
    .number()
    .int("Amount must be a whole number")
    .min(1, "Amount must be at least 1 FCFA")
    .max(50_000_000, "Amount cannot exceed 50,000,000 FCFA"),
  note: z.string().trim().max(500).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const body = await parseBody(req, createSchema);

  const order = await db.order.findUnique({ where: { id: body.orderId } });
  if (!order) throw new ApiError(404, "Order not found.");

  const date = new Date();
  const created = await db.orderLabourAllocation.create({
    data: {
      orderId: order.id,
      amount: body.amount,
      method: "MANUAL",
      note: body.note || null,
      date,
      allocatedById: user.id,
      allocatedByName: user.name,
    },
  });

  await logAudit(user, "LABOUR_ALLOCATED", "ORDER", order.id, {
    orderNumber: order.orderNumber,
    allocationId: created.id,
    amount: body.amount,
  });

  return json(
    {
      allocation: {
        id: created.id,
        orderId: created.orderId,
        amount: created.amount,
        note: created.note,
        date: date.toISOString(),
        allocatedByName: created.allocatedByName,
      },
    },
    201
  );
});

export const DELETE = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const { id } = parseQuery(req, z.object({ id: z.string().min(1) }));

  const existing = await db.orderLabourAllocation.findUnique({
    where: { id },
    include: { order: { select: { orderNumber: true } } },
  });
  if (!existing) throw new ApiError(404, "Labour allocation not found.");

  await db.orderLabourAllocation.delete({ where: { id } });
  await logAudit(user, "LABOUR_ALLOCATION_REMOVED", "ORDER", existing.orderId, {
    orderNumber: existing.order.orderNumber,
    allocationId: id,
    amount: existing.amount,
  });

  return json({ ok: true });
});

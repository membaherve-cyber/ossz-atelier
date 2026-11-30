// OSSZ ATELIER — customer payments (income) list & recording.
// GET  /api/atelier/accounting/payments — filters: search, orderId, from, to, method
// POST /api/atelier/accounting/payments — record a payment (accounting.manage)
//
// Payments are NEVER edited or deleted: financial history is immutable.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { nextPaymentRef, serializePayment, type PaymentRow } from "@/lib/atelier/finance";
import { PAYMENT_METHODS, isPaymentMethod } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

// ---------------------------------------------------------------------------
// GET — payment ledger with running outstanding balance per order.
// ---------------------------------------------------------------------------

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  orderId: z.string().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  method: z
    .string()
    .refine((v) => isPaymentMethod(v), "Invalid payment method")
    .optional(),
});

export const GET = withApi(async (req: Request) => {
  await requirePermission("accounting.view");
  const q = parseQuery(req, listQuerySchema);

  const where: Record<string, unknown> = {};
  if (q.orderId) where.orderId = q.orderId;
  if (q.method) where.method = q.method;
  if (q.from || q.to) {
    where.paymentDate = {
      ...(q.from ? { gte: new Date(q.from) } : {}),
      ...(q.to ? { lte: new Date(q.to) } : {}),
    };
  }
  if (q.search) {
    const s = q.search;
    where.OR = [
      { reference: { contains: s } },
      { transactionRef: { contains: s } },
      { order: { orderNumber: { contains: s } } },
      { order: { customer: { name: { contains: s } } } },
    ];
  }

  const payments = await db.payment.findMany({
    where,
    include: { order: { include: { customer: true } } },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
  });

  // Running "paid before this payment" per order: pull the full payment
  // history of every order involved (ascending), then map each payment to
  // the total recorded before it.
  const orderIds = [...new Set(payments.map((p) => p.orderId))];
  const history = orderIds.length
    ? await db.payment.findMany({
        where: { orderId: { in: orderIds } },
        select: { id: true, orderId: true, amount: true },
        orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }, { reference: "asc" }],
      })
    : [];
  const priorPaidById = new Map<string, number>();
  const running = new Map<string, number>();
  for (const p of history) {
    priorPaidById.set(p.id, running.get(p.orderId) ?? 0);
    running.set(p.orderId, (running.get(p.orderId) ?? 0) + p.amount);
  }

  const rows: PaymentRow[] = payments.map((p) =>
    serializePayment(p, priorPaidById.get(p.id) ?? 0)
  );

  return json({ payments: rows });
});

// ---------------------------------------------------------------------------
// POST — record money received against an order (accounting.manage).
// ---------------------------------------------------------------------------

const createSchema = z.object({
  orderId: z.string().min(1, "Order is required"),
  amount: z
    .number()
    .int("Amount must be a whole number")
    .min(1, "Amount must be at least 1 FCFA")
    .max(100_000_000, "Amount cannot exceed 100,000,000 FCFA"),
  paymentDate: isoDate,
  method: z.enum(PAYMENT_METHODS),
  transactionRef: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const body = await parseBody(req, createSchema);

  // Pre-computed reads OUTSIDE the transaction.
  const order = await db.order.findUnique({
    where: { id: body.orderId },
    include: { customer: true },
  });
  if (!order) throw new ApiError(404, "Order not found.");
  if (order.isDraft) throw new ApiError(400, "Payments cannot be recorded on a draft order.");
  if (order.totalValue == null) {
    throw new ApiError(400, "Set the order value before recording payments.");
  }

  const prior = await db.payment.findMany({
    where: { orderId: order.id },
    select: { amount: true },
  });
  const priorPaid = prior.reduce((s, p) => s + p.amount, 0);
  const outstanding = order.totalValue - priorPaid;
  if (body.amount > outstanding) {
    throw new ApiError(
      409,
      `Payment exceeds the outstanding balance of ${outstanding} FCFA`
    );
  }

  const reference = await nextPaymentRef();

  const created = await db.$transaction(async (tx) =>
    tx.payment.create({
      data: {
        reference,
        orderId: order.id,
        amount: body.amount,
        paymentDate: new Date(body.paymentDate),
        method: body.method,
        transactionRef: body.transactionRef || null,
        notes: body.notes || null,
        recordedById: user.id,
        recordedByName: user.name,
      },
    })
  );

  await logAudit(user, "PAYMENT_RECORDED", "PAYMENT", created.id, {
    reference,
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customer.name,
    amount: body.amount,
    method: body.method,
    outstandingAfter: Math.max(0, outstanding - body.amount),
  });

  const fresh = await db.payment.findUnique({
    where: { id: created.id },
    include: { order: { include: { customer: true } } },
  });
  if (!fresh) throw new ApiError(404, "Payment not found.");

  return json({ payment: serializePayment(fresh, priorPaid) }, 201);
});

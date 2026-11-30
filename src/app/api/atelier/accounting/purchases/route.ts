// OSSZ ATELIER — material purchases.
// GET  /api/atelier/accounting/purchases — filters: supplierId, orderId,
//      paymentStatus, from, to (purchaseDate)
// POST /api/atelier/accounting/purchases — record a purchase (accounting.manage)
// Line totals are computed SERVER-SIDE: lineTotal = round(quantity × unitPrice).

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import {
  derivePurchasePaymentStatus,
  nextPurchaseRef,
  serializePurchase,
  type PurchaseRow,
} from "@/lib/atelier/finance";
import { PAYMENT_METHODS, PURCHASE_PAYMENT_STATUSES } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

/** Base64 data-URL receipt attachment (~700KB max). */
const receiptDataSchema = z
  .string()
  .max(950_000, "Receipt file is too large (maximum ~700KB)")
  .refine((v) => v.startsWith("data:"), "Receipt must be a base64 data URL");

// ---------------------------------------------------------------------------
// GET — purchase list with items
// ---------------------------------------------------------------------------

const listQuerySchema = z.object({
  supplierId: z.string().optional(),
  orderId: z.string().optional(),
  paymentStatus: z.enum(PURCHASE_PAYMENT_STATUSES).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const GET = withApi(async (req: Request) => {
  await requirePermission("accounting.view");
  const q = parseQuery(req, listQuerySchema);

  const where: Record<string, unknown> = {};
  if (q.supplierId) where.supplierId = q.supplierId;
  if (q.orderId) where.orderId = q.orderId;
  if (q.paymentStatus) where.paymentStatus = q.paymentStatus;
  if (q.from || q.to) {
    where.purchaseDate = {
      ...(q.from ? { gte: new Date(q.from) } : {}),
      ...(q.to ? { lte: new Date(q.to) } : {}),
    };
  }

  const purchases = await db.purchase.findMany({
    where,
    include: {
      supplier: { select: { name: true } },
      order: { select: { orderNumber: true } },
      items: true,
    },
    orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
  });

  const rows: PurchaseRow[] = purchases.map((p) =>
    serializePurchase({
      ...p,
      items: p.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
    })
  );

  return json({ purchases: rows });
});

// ---------------------------------------------------------------------------
// POST — record a purchase (accounting.manage)
// ---------------------------------------------------------------------------

const itemSchema = z.object({
  description: z.string().trim().min(1, "Item description is required").max(200),
  quantity: z
    .number()
    .min(0.01, "Quantity must be at least 0.01")
    .max(10_000, "Quantity cannot exceed 10,000"),
  unitPrice: z
    .number()
    .int("Unit price must be a whole number")
    .min(0)
    .max(10_000_000, "Unit price cannot exceed 10,000,000 FCFA"),
});

const createSchema = z.object({
  supplierId: z.string().min(1, "Supplier is required"),
  purchaseDate: isoDate,
  description: z.string().trim().min(1, "Description is required").max(300),
  orderId: z.string().optional(),
  items: z.array(itemSchema).min(1, "At least one item is required").max(50),
  paidAmount: z
    .number()
    .int("Paid amount must be a whole number")
    .min(0)
    .max(100_000_000)
    .default(0),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  receiptData: receiptDataSchema.optional(),
  receiptName: z.string().trim().max(200).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const body = await parseBody(req, createSchema);

  // Pre-computed validations OUTSIDE the transaction.
  const supplier = await db.supplier.findUnique({ where: { id: body.supplierId } });
  if (!supplier || !supplier.isActive) {
    throw new ApiError(400, "The selected supplier is invalid or inactive.");
  }
  if (body.orderId) {
    const order = await db.order.findUnique({ where: { id: body.orderId } });
    if (!order) throw new ApiError(400, "The linked order was not found.");
  }

  const computedItems = body.items.map((it) => ({
    description: it.description,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    lineTotal: Math.round(it.quantity * it.unitPrice),
  }));
  const totalCost = computedItems.reduce((s, it) => s + it.lineTotal, 0);
  if (body.paidAmount > totalCost) {
    throw new ApiError(400, "The paid amount cannot exceed the total cost of the purchase.");
  }
  const paymentStatus = derivePurchasePaymentStatus(body.paidAmount, totalCost);

  const reference = await nextPurchaseRef();

  const created = await db.$transaction(async (tx) => {
    const purchase = await tx.purchase.create({
      data: {
        reference,
        supplierId: body.supplierId,
        purchaseDate: new Date(body.purchaseDate),
        description: body.description,
        totalCost,
        paidAmount: body.paidAmount,
        paymentStatus,
        paymentMethod: body.paymentMethod ?? null,
        orderId: body.orderId || null,
        receiptData: body.receiptData ?? null,
        receiptName: body.receiptName || null,
        recordedById: user.id,
        recordedByName: user.name,
      },
    });
    await tx.purchaseItem.createMany({
      data: computedItems.map((it) => ({ ...it, purchaseId: purchase.id })),
    });
    return purchase;
  });

  await logAudit(user, "PURCHASE_RECORDED", "PURCHASE", created.id, {
    reference,
    supplierName: supplier.name,
    totalCost,
    paidAmount: body.paidAmount,
    paymentStatus,
    itemCount: computedItems.length,
    orderId: body.orderId ?? null,
  });

  const fresh = await db.purchase.findUnique({
    where: { id: created.id },
    include: {
      supplier: { select: { name: true } },
      order: { select: { orderNumber: true } },
      items: true,
    },
  });
  if (!fresh) throw new ApiError(404, "Purchase not found.");

  return json({ purchase: serializePurchase(fresh) }, 201);
});

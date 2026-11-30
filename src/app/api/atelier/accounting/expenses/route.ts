// OSSZ ATELIER — workshop expenses list & recording.
// GET  /api/atelier/accounting/expenses — filters: search, categoryId, status,
//      orderId, staffId, from, to (dateIncurred)
// POST /api/atelier/accounting/expenses — record an expense (accounting.manage)

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { nextExpenseRef, serializeExpense, type ExpenseRow } from "@/lib/atelier/finance";
import { EXPENSE_STATUSES, PAYMENT_METHODS } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

/** Base64 data-URL receipt attachment (~700KB max). */
const receiptDataSchema = z
  .string()
  .max(950_000, "Receipt file is too large (maximum ~700KB)")
  .refine((v) => v.startsWith("data:"), "Receipt must be a base64 data URL");

// ---------------------------------------------------------------------------
// GET — expense list
// ---------------------------------------------------------------------------

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().optional(),
  status: z.enum(EXPENSE_STATUSES).optional(),
  orderId: z.string().optional(),
  staffId: z.string().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

const expenseInclude = {
  category: true,
  order: { select: { orderNumber: true } },
  staff: { select: { name: true } },
} as const;

export const GET = withApi(async (req: Request) => {
  await requirePermission("accounting.view");
  const q = parseQuery(req, listQuerySchema);

  const where: Record<string, unknown> = {};
  if (q.categoryId) where.categoryId = q.categoryId;
  if (q.status) where.status = q.status;
  if (q.orderId) where.orderId = q.orderId;
  if (q.staffId) where.staffId = q.staffId;
  if (q.from || q.to) {
    where.dateIncurred = {
      ...(q.from ? { gte: new Date(q.from) } : {}),
      ...(q.to ? { lte: new Date(q.to) } : {}),
    };
  }
  if (q.search) {
    const s = q.search;
    where.OR = [
      { reference: { contains: s } },
      { description: { contains: s } },
      { payee: { contains: s } },
    ];
  }

  const expenses = await db.expense.findMany({
    where,
    include: expenseInclude,
    orderBy: [{ dateIncurred: "desc" }, { createdAt: "desc" }],
  });

  const rows: ExpenseRow[] = expenses.map(serializeExpense);
  return json({ expenses: rows });
});

// ---------------------------------------------------------------------------
// POST — record an expense (accounting.manage)
// ---------------------------------------------------------------------------

const createSchema = z.object({
  categoryId: z.string().min(1, "Category is required"),
  description: z.string().trim().min(1, "Description is required").max(300),
  amount: z
    .number()
    .int("Amount must be a whole number")
    .min(1, "Amount must be at least 1 FCFA")
    .max(100_000_000, "Amount cannot exceed 100,000,000 FCFA"),
  dateIncurred: isoDate,
  paymentDate: isoDate.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  payee: z.string().trim().max(120).optional(),
  orderId: z.string().optional(),
  taskId: z.string().trim().max(100).optional(),
  staffId: z.string().optional(),
  status: z.enum(["DRAFT", "PENDING"]).default("PENDING"),
  remarks: z.string().trim().max(2000).optional(),
  receiptData: receiptDataSchema.optional(),
  receiptName: z.string().trim().max(200).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const body = await parseBody(req, createSchema);

  // Pre-computed validations OUTSIDE the transaction.
  const category = await db.expenseCategory.findUnique({ where: { id: body.categoryId } });
  if (!category || !category.isActive) {
    throw new ApiError(400, "The selected expense category is invalid or inactive.");
  }
  if (body.orderId) {
    const order = await db.order.findUnique({ where: { id: body.orderId } });
    if (!order) throw new ApiError(400, "The linked order was not found.");
  }
  if (body.staffId) {
    const staff = await db.user.findUnique({ where: { id: body.staffId } });
    if (!staff || !staff.isActive) {
      throw new ApiError(400, "The selected staff account is invalid or inactive.");
    }
  }

  const reference = await nextExpenseRef();

  const created = await db.$transaction(async (tx) =>
    tx.expense.create({
      data: {
        reference,
        categoryId: body.categoryId,
        description: body.description,
        amount: body.amount,
        currency: "XAF",
        dateIncurred: new Date(body.dateIncurred),
        paymentDate: body.paymentDate ? new Date(body.paymentDate) : null,
        paymentMethod: body.paymentMethod ?? null,
        payee: body.payee || null,
        orderId: body.orderId || null,
        taskId: body.taskId || null,
        staffId: body.staffId || null,
        status: body.status,
        remarks: body.remarks || null,
        receiptData: body.receiptData ?? null,
        receiptName: body.receiptName || null,
        recordedById: user.id,
        recordedByName: user.name,
      },
    })
  );

  await logAudit(user, "EXPENSE_RECORDED", "EXPENSE", created.id, {
    reference,
    categoryName: category.name,
    amount: body.amount,
    status: body.status,
    orderId: body.orderId ?? null,
    staffId: body.staffId ?? null,
  });

  const fresh = await db.expense.findUnique({ where: { id: created.id }, include: expenseInclude });
  if (!fresh) throw new ApiError(404, "Expense not found.");

  return json({ expense: serializeExpense(fresh) }, 201);
});

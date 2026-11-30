// OSSZ ATELIER — expense review & payment workflow.
// PATCH /api/atelier/accounting/expenses/[id]
//   { action: "update",   ...editable fields }  — accounting.manage (DRAFT/PENDING only)
//   { action: "submit" }                         — accounting.manage (DRAFT → PENDING)
//   { action: "approve" }                        — accounting.approve (PENDING → APPROVED)
//   { action: "reject", reason? }                — accounting.approve (PENDING → REJECTED)
//   { action: "markPaid", paymentDate?, paymentMethod? } — accounting.manage (APPROVED → PAID)

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeExpense } from "@/lib/atelier/finance";
import { PAYMENT_METHODS } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

const expenseInclude = {
  category: true,
  order: { select: { orderNumber: true } },
  staff: { select: { name: true } },
} as const;

async function loadExpense(id: string) {
  const expense = await db.expense.findUnique({ where: { id }, include: expenseInclude });
  if (!expense) throw new ApiError(404, "Expense not found.");
  return expense;
}

const updateSchema = z.object({
  action: z.literal("update"),
  description: z.string().trim().min(1).max(300).optional(),
  amount: z
    .number()
    .int("Amount must be a whole number")
    .min(1)
    .max(100_000_000)
    .optional(),
  categoryId: z.string().min(1).optional(),
  dateIncurred: isoDate.optional(),
  paymentDate: isoDate.nullable().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).nullable().optional(),
  payee: z.string().trim().max(120).nullable().optional(),
  orderId: z.string().nullable().optional(),
  taskId: z.string().trim().max(100).nullable().optional(),
  staffId: z.string().nullable().optional(),
  remarks: z.string().trim().max(2000).nullable().optional(),
});

const patchSchema = z.discriminatedUnion("action", [
  updateSchema,
  z.object({ action: z.literal("submit") }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().max(500).optional() }),
  z.object({
    action: z.literal("markPaid"),
    paymentDate: isoDate.optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  }),
]);

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const body = await parseBody(req, patchSchema);

    // ---- update -------------------------------------------------------------
    if (body.action === "update") {
      const user = await requirePermission("accounting.manage");
      const expense = await loadExpense(id);
      if (expense.status !== "DRAFT" && expense.status !== "PENDING") {
        throw new ApiError(400, "Only draft or pending expenses can be edited.");
      }

      // Validations outside the transaction.
      if (body.categoryId && body.categoryId !== expense.categoryId) {
        const category = await db.expenseCategory.findUnique({ where: { id: body.categoryId } });
        if (!category || !category.isActive) {
          throw new ApiError(400, "The selected expense category is invalid or inactive.");
        }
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

      const data: Record<string, unknown> = {};
      if (body.description !== undefined) data.description = body.description;
      if (body.amount !== undefined) data.amount = body.amount;
      if (body.categoryId !== undefined) data.categoryId = body.categoryId;
      if (body.dateIncurred !== undefined) data.dateIncurred = new Date(body.dateIncurred);
      if (body.paymentDate !== undefined) {
        data.paymentDate = body.paymentDate ? new Date(body.paymentDate) : null;
      }
      if (body.paymentMethod !== undefined) data.paymentMethod = body.paymentMethod ?? null;
      if (body.payee !== undefined) data.payee = body.payee ?? null;
      if (body.orderId !== undefined) data.orderId = body.orderId || null;
      if (body.taskId !== undefined) data.taskId = body.taskId || null;
      if (body.staffId !== undefined) data.staffId = body.staffId || null;
      if (body.remarks !== undefined) data.remarks = body.remarks ?? null;

      await db.expense.update({ where: { id }, data });
      await logAudit(user, "EXPENSE_UPDATED", "EXPENSE", id, {
        reference: expense.reference,
        changedFields: Object.keys(data),
      });
      const fresh = await loadExpense(id);
      return json({ expense: serializeExpense(fresh) });
    }

    // ---- submit (DRAFT → PENDING) ------------------------------------------
    if (body.action === "submit") {
      const user = await requirePermission("accounting.manage");
      const expense = await loadExpense(id);
      if (expense.status !== "DRAFT") {
        throw new ApiError(400, "Only draft expenses can be submitted for approval.");
      }
      await db.expense.update({ where: { id }, data: { status: "PENDING" } });
      await logAudit(user, "EXPENSE_SUBMITTED", "EXPENSE", id, {
        reference: expense.reference,
      });
      const fresh = await loadExpense(id);
      return json({ expense: serializeExpense(fresh) });
    }

    // ---- approve (PENDING → APPROVED) ---------------------------------------
    if (body.action === "approve") {
      const user = await requirePermission("accounting.approve");
      const expense = await loadExpense(id);
      if (expense.status !== "PENDING") {
        throw new ApiError(400, "Only pending expenses can be approved.");
      }
      await db.expense.update({ where: { id }, data: { status: "APPROVED" } });
      await logAudit(user, "EXPENSE_APPROVED", "EXPENSE", id, {
        reference: expense.reference,
        amount: expense.amount,
      });
      const fresh = await loadExpense(id);
      return json({ expense: serializeExpense(fresh) });
    }

    // ---- reject (PENDING → REJECTED) ----------------------------------------
    if (body.action === "reject") {
      const user = await requirePermission("accounting.approve");
      const expense = await loadExpense(id);
      if (expense.status !== "PENDING") {
        throw new ApiError(400, "Only pending expenses can be rejected.");
      }
      const prefix = body.reason ? `Rejected: ${body.reason}` : "Rejected";
      const remarks = expense.remarks ? `${prefix} | ${expense.remarks}` : prefix;
      await db.expense.update({ where: { id }, data: { status: "REJECTED", remarks } });
      await logAudit(user, "EXPENSE_REJECTED", "EXPENSE", id, {
        reference: expense.reference,
        amount: expense.amount,
        reason: body.reason ?? null,
      });
      const fresh = await loadExpense(id);
      return json({ expense: serializeExpense(fresh) });
    }

    // ---- markPaid (APPROVED → PAID) ------------------------------------------
    const user = await requirePermission("accounting.manage");
    const expense = await loadExpense(id);
    if (expense.status !== "APPROVED") {
      throw new ApiError(400, "Only approved expenses can be marked as paid.");
    }
    const paymentDate = body.paymentDate ? new Date(body.paymentDate) : new Date();
    await db.expense.update({
      where: { id },
      data: {
        status: "PAID",
        paymentDate,
        paymentMethod: body.paymentMethod ?? expense.paymentMethod,
      },
    });
    await logAudit(user, "EXPENSE_PAID", "EXPENSE", id, {
      reference: expense.reference,
      amount: expense.amount,
      paymentDate: paymentDate.toISOString(),
      paymentMethod: body.paymentMethod ?? expense.paymentMethod,
    });
    const fresh = await loadExpense(id);
    return json({ expense: serializeExpense(fresh) });
  }
);

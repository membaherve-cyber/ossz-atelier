// OSSZ ATELIER — expense category editing.
// PATCH /api/atelier/accounting/expense-categories/[id] — accounting.manage
// (name?, group?, description?, isActive? — deactivate is always allowed;
//  existing expenses keep their categoryId FK.)

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeExpenseCategory } from "@/lib/atelier/finance";
import { EXPENSE_GROUPS } from "@/lib/atelier/constants";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  group: z.enum(EXPENSE_GROUPS).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const user = await requirePermission("accounting.manage");
    const body = await parseBody(req, patchSchema);

    const existing = await db.expenseCategory.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Expense category not found.");

    if (body.name && body.name.toLowerCase() !== existing.name.toLowerCase()) {
      const allNames = await db.expenseCategory.findMany({
        select: { id: true, name: true },
      });
      if (allNames.some((c) => c.id !== id && c.name.toLowerCase() === body.name!.toLowerCase())) {
        throw new ApiError(409, "An expense category with this name already exists.");
      }
    }

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.group !== undefined) data.group = body.group;
    if (body.description !== undefined) data.description = body.description ?? null;
    if (body.isActive !== undefined) data.isActive = body.isActive;

    if (Object.keys(data).length > 0) {
      await db.expenseCategory.update({ where: { id }, data });
      await logAudit(user, "EXPENSE_CATEGORY_UPDATED", "EXPENSE_CATEGORY", id, {
        name: existing.name,
        changedFields: Object.keys(data),
      });
    }

    const fresh = await db.expenseCategory.findUnique({ where: { id } });
    if (!fresh) throw new ApiError(404, "Expense category not found.");
    const count = await db.expense.count({ where: { categoryId: id } });

    return json({ category: serializeExpenseCategory(fresh, count) });
  }
);

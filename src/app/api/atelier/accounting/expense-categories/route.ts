// OSSZ ATELIER — expense categories.
// GET  /api/atelier/accounting/expense-categories — list with expenseCount (accounting.view)
// POST /api/atelier/accounting/expense-categories — create (accounting.manage)

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeExpenseCategory } from "@/lib/atelier/finance";
import { EXPENSE_GROUPS } from "@/lib/atelier/constants";

export const GET = withApi(async () => {
  await requirePermission("accounting.view");

  const categories = await db.expenseCategory.findMany({
    orderBy: [{ group: "asc" }, { name: "asc" }],
  });
  const grouped = await db.expense.groupBy({ by: ["categoryId"], _count: { _all: true } });
  const counts = new Map(grouped.map((g) => [g.categoryId, g._count._all]));

  return json({
    categories: categories.map((c) => serializeExpenseCategory(c, counts.get(c.id) ?? 0)),
  });
});

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  group: z.enum(EXPENSE_GROUPS),
  description: z.string().trim().max(500).optional(),
  code: z.string().trim().min(1).max(40).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const body = await parseBody(req, createSchema);

  // Duplicate name guard (case-insensitive — SQLite has no insensitive mode).
  const allNames = await db.expenseCategory.findMany({ select: { name: true } });
  if (allNames.some((c) => c.name.toLowerCase() === body.name.toLowerCase())) {
    throw new ApiError(409, "An expense category with this name already exists.");
  }
  if (body.code) {
    const codeClash = await db.expenseCategory.findUnique({ where: { code: body.code } });
    if (codeClash) throw new ApiError(409, "An expense category with this code already exists.");
  }

  // Auto-generated stable code CAT-0001, CAT-0002, ...
  const count = await db.expenseCategory.count();
  const code = body.code ?? `CAT-${String(count + 1).padStart(4, "0")}`;

  const created = await db.expenseCategory.create({
    data: {
      code,
      name: body.name,
      group: body.group,
      description: body.description || null,
    },
  });

  await logAudit(user, "EXPENSE_CATEGORY_CREATED", "EXPENSE_CATEGORY", created.id, {
    name: created.name,
    group: created.group,
    code,
  });

  return json({ category: serializeExpenseCategory(created, 0) }, 201);
});

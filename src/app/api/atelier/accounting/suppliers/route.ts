// OSSZ ATELIER — material suppliers.
// GET  /api/atelier/accounting/suppliers — list with purchase aggregates (accounting.view)
// POST /api/atelier/accounting/suppliers — create (accounting.manage)

import { z } from "zod";
import { db } from "@/lib/db";
import { json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeSupplier, type SupplierRow } from "@/lib/atelier/finance";

export const GET = withApi(async () => {
  await requirePermission("accounting.view");

  const suppliers = await db.supplier.findMany({ orderBy: { name: "asc" } });
  const grouped = await db.purchase.groupBy({
    by: ["supplierId"],
    _count: { _all: true },
    _sum: { totalCost: true },
  });
  const stats = new Map(
    grouped.map((g) => [g.supplierId, { count: g._count._all, total: g._sum.totalCost ?? 0 }])
  );

  const rows: SupplierRow[] = suppliers.map((s) => {
    const stat = stats.get(s.id);
    return serializeSupplier(s, stat?.count ?? 0, stat?.total ?? 0);
  });

  return json({ suppliers: rows });
});

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  email: z.email("Invalid email address").optional(),
  materials: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.manage");
  const body = await parseBody(req, createSchema);

  const created = await db.supplier.create({
    data: {
      name: body.name,
      phone: body.phone || null,
      address: body.address || null,
      email: body.email || null,
      materials: body.materials || null,
      notes: body.notes || null,
    },
  });

  await logAudit(user, "SUPPLIER_CREATED", "SUPPLIER", created.id, {
    name: created.name,
  });

  return json({ supplier: serializeSupplier(created, 0, 0) }, 201);
});

// OSSZ ATELIER — supplier editing.
// PATCH /api/atelier/accounting/suppliers/[id] — accounting.manage

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeSupplier } from "@/lib/atelier/finance";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  email: z.email("Invalid email address").nullable().optional(),
  materials: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const user = await requirePermission("accounting.manage");
    const body = await parseBody(req, patchSchema);

    const existing = await db.supplier.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Supplier not found.");

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.phone !== undefined) data.phone = body.phone ?? null;
    if (body.address !== undefined) data.address = body.address ?? null;
    if (body.email !== undefined) data.email = body.email ?? null;
    if (body.materials !== undefined) data.materials = body.materials ?? null;
    if (body.notes !== undefined) data.notes = body.notes ?? null;
    if (body.isActive !== undefined) data.isActive = body.isActive;

    if (Object.keys(data).length > 0) {
      await db.supplier.update({ where: { id }, data });
      await logAudit(user, "SUPPLIER_UPDATED", "SUPPLIER", id, {
        name: existing.name,
        changedFields: Object.keys(data),
      });
    }

    const fresh = await db.supplier.findUnique({ where: { id } });
    if (!fresh) throw new ApiError(404, "Supplier not found.");
    const grouped = await db.purchase.groupBy({
      by: ["supplierId"],
      where: { supplierId: id },
      _count: { _all: true },
      _sum: { totalCost: true },
    });
    const stat = grouped[0];

    return json({
      supplier: serializeSupplier(
        fresh,
        stat?._count._all ?? 0,
        stat?._sum.totalCost ?? 0
      ),
    });
  }
);

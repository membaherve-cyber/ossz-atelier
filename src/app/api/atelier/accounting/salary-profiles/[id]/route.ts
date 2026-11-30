// OSSZ ATELIER — salary profile editing.
// PATCH /api/atelier/accounting/salary-profiles/[id] — accounting.salaries
// (rate?, allowance?, status ACTIVE|INACTIVE?, remarks?, frequency?, remunerationType?)

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeSalaryProfile } from "@/lib/atelier/finance";
import { REMUNERATION_TYPES } from "@/lib/atelier/constants";

const patchSchema = z.object({
  rate: z.number().int().min(0).max(10_000_000).optional(),
  allowance: z.number().int().min(0).max(5_000_000).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  remarks: z.string().trim().max(2000).nullable().optional(),
  frequency: z.string().trim().min(1).max(50).optional(),
  remunerationType: z.enum(REMUNERATION_TYPES).optional(),
});

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const user = await requirePermission("accounting.salaries");
    const body = await parseBody(req, patchSchema);

    const existing = await db.salaryProfile.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Salary profile not found.");

    const data: Record<string, unknown> = {};
    if (body.rate !== undefined) data.rate = body.rate;
    if (body.allowance !== undefined) data.allowance = body.allowance;
    if (body.status !== undefined) data.status = body.status;
    if (body.remarks !== undefined) data.remarks = body.remarks ?? null;
    if (body.frequency !== undefined) data.frequency = body.frequency;
    if (body.remunerationType !== undefined) data.remunerationType = body.remunerationType;

    if (Object.keys(data).length > 0) {
      await db.salaryProfile.update({ where: { id }, data });
      await logAudit(user, "SALARY_PROFILE_UPDATED", "SALARY_PROFILE", id, {
        changedFields: Object.keys(data),
      });
    }

    const fresh = await db.salaryProfile.findUnique({
      where: { id },
      include: { staff: { select: { name: true } } },
    });
    if (!fresh) throw new ApiError(404, "Salary profile not found.");

    return json({ profile: serializeSalaryProfile(fresh) });
  }
);

// OSSZ ATELIER — confidential salary profiles.
// GET  /api/atelier/accounting/salary-profiles — accounting.salaries
// POST /api/atelier/accounting/salary-profiles — accounting.salaries
// These are the ONLY routes exposing salary data; they all require
// the accounting.salaries permission.

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeSalaryProfile } from "@/lib/atelier/finance";
import { REMUNERATION_TYPES } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

export const GET = withApi(async () => {
  await requirePermission("accounting.salaries");

  const profiles = await db.salaryProfile.findMany({
    include: { staff: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return json({ profiles: profiles.map(serializeSalaryProfile) });
});

const createSchema = z.object({
  staffId: z.string().min(1, "Staff account is required"),
  remunerationType: z.enum(REMUNERATION_TYPES),
  rate: z
    .number()
    .int("Rate must be a whole number")
    .min(0)
    .max(10_000_000, "Rate cannot exceed 10,000,000 FCFA"),
  effectiveDate: isoDate,
  frequency: z.string().trim().min(1).max(50).optional(),
  allowance: z
    .number()
    .int("Allowance must be a whole number")
    .min(0)
    .max(5_000_000, "Allowance cannot exceed 5,000,000 FCFA")
    .default(0),
  remarks: z.string().trim().max(2000).optional(),
});

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("accounting.salaries");
  const body = await parseBody(req, createSchema);

  const staff = await db.user.findUnique({ where: { id: body.staffId } });
  if (!staff || !staff.isActive) {
    throw new ApiError(400, "The selected staff account is invalid or inactive.");
  }

  // One ACTIVE profile per staff is recommended — soft warning, not enforced.
  let warning: string | undefined;
  const activeCount = await db.salaryProfile.count({
    where: { staffId: body.staffId, status: "ACTIVE" },
  });
  if (activeCount > 0) {
    warning = `This staff member already has ${activeCount} active salary profile(s); only one active profile is recommended.`;
  }

  const created = await db.salaryProfile.create({
    data: {
      staffId: body.staffId,
      remunerationType: body.remunerationType,
      rate: body.rate,
      effectiveDate: new Date(body.effectiveDate),
      frequency: body.frequency ?? "MONTHLY",
      allowance: body.allowance,
      status: "ACTIVE",
      remarks: body.remarks || null,
      createdById: user.id,
      createdByName: user.name,
    },
    include: { staff: { select: { name: true } } },
  });

  await logAudit(user, "SALARY_PROFILE_CREATED", "SALARY_PROFILE", created.id, {
    staffName: staff.name,
    remunerationType: created.remunerationType,
    rate: created.rate,
    allowance: created.allowance,
  });

  return json({ profile: serializeSalaryProfile(created), ...(warning ? { warning } : {}) }, 201);
});

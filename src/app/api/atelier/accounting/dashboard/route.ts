// OSSZ ATELIER — financial dashboard.
// GET /api/atelier/accounting/dashboard?range=today|week|month|lastMonth|year|custom&from=&to=

import { z } from "zod";
import { json, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { computeDashboard, resolveRange } from "@/lib/atelier/finance";
import { DATE_RANGES } from "@/lib/atelier/constants";

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

const querySchema = z.object({
  range: z.enum(DATE_RANGES).default("month"),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const GET = withApi(async (req: Request) => {
  await requirePermission("accounting.view");
  const q = parseQuery(req, querySchema);

  const { from, to } = resolveRange(q.range, q.from, q.to);
  const dashboard = await computeDashboard(q.range, from, to);

  return json({ dashboard });
});

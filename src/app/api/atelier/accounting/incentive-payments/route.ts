// OSSZ ATELIER — incentive payables (performance ↔ accounting integration).
// GET /api/atelier/accounting/incentive-payments — accounting.view
// One IncentivePayment record per APPROVED incentive; paid via accounting.

import { db } from "@/lib/db";
import { json, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { serializeIncentivePayment } from "@/lib/atelier/finance";

export const GET = withApi(async () => {
  await requirePermission("accounting.view");

  const incentives = await db.incentivePayment.findMany({
    orderBy: [{ createdAt: "desc" }, { approvedAt: "desc" }],
  });

  return json({ incentives: incentives.map(serializeIncentivePayment) });
});

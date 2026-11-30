// OSSZ ATELIER — advance lifecycle.
// PATCH /api/atelier/accounting/advances/[id] — accounting.approve
//   { action: "approve" }  PENDING_APPROVAL → APPROVED
//   { action: "disburse" } APPROVED → DISBURSED (staff notified)
//   { action: "cancel" }   any non-recovered state → CANCELLED (only when
//                          recoveredAmount == 0)

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { notifyUsers } from "@/lib/atelier/notify";
import { serializeAdvance } from "@/lib/atelier/finance";

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("disburse") }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().max(500).optional() }),
]);

async function loadAdvance(id: string) {
  const advance = await db.staffAdvance.findUnique({
    where: { id },
    include: { staff: { select: { name: true } }, recoveries: true },
  });
  if (!advance) throw new ApiError(404, "Advance not found.");
  return advance;
}

export const PATCH = withApi(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const body = await parseBody(req, patchSchema);
    const user = await requirePermission("accounting.approve");
    const advance = await loadAdvance(id);

    if (body.action === "approve") {
      if (advance.status !== "PENDING_APPROVAL") {
        throw new ApiError(400, "Only advances pending approval can be approved.");
      }
      await db.staffAdvance.update({ where: { id }, data: { status: "APPROVED" } });
      await logAudit(user, "ADVANCE_APPROVED", "STAFF_ADVANCE", id, {
        reference: advance.reference,
        amount: advance.amount,
        staffName: advance.staff.name,
      });
      const fresh = await loadAdvance(id);
      return json({ advance: serializeAdvance(fresh, fresh.recoveries) });
    }

    if (body.action === "disburse") {
      if (advance.status !== "APPROVED") {
        throw new ApiError(400, "Only approved advances can be disbursed.");
      }
      await db.staffAdvance.update({ where: { id }, data: { status: "DISBURSED" } });
      await logAudit(user, "ADVANCE_DISBURSED", "STAFF_ADVANCE", id, {
        reference: advance.reference,
        amount: advance.amount,
        staffName: advance.staff.name,
      });
      await notifyUsers(
        [advance.staffId],
        "ADVANCE_DISBURSED",
        "Advance disbursed",
        `Your advance of ${advance.amount} FCFA (${advance.reference}) has been disbursed.`
      );
      const fresh = await loadAdvance(id);
      return json({ advance: serializeAdvance(fresh, fresh.recoveries) });
    }

    // cancel
    if (advance.status === "PARTIALLY_RECOVERED" || advance.status === "FULLY_RECOVERED") {
      throw new ApiError(400, "Advances with recorded recoveries cannot be cancelled.");
    }
    if (advance.recoveredAmount !== 0) {
      throw new ApiError(400, "Advances with recorded recoveries cannot be cancelled.");
    }
    await db.staffAdvance.update({ where: { id }, data: { status: "CANCELLED" } });
    await logAudit(user, "ADVANCE_CANCELLED", "STAFF_ADVANCE", id, {
      reference: advance.reference,
      amount: advance.amount,
      staffName: advance.staff.name,
      reason: body.reason ?? null,
    });
    const fresh = await loadAdvance(id);
    return json({ advance: serializeAdvance(fresh, fresh.recoveries) });
  }
);

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { serializeTask, taskInclude } from "@/lib/atelier/tasks";
import { computeOrderFinancials, serializePayment } from "@/lib/atelier/finance";
import { PRIORITIES } from "@/lib/atelier/constants";

// ---------------------------------------------------------------------------
// Shared serialization — must stay in sync with /api/atelier/orders.
// ---------------------------------------------------------------------------

const COMPLETED_STATUSES = ["APPROVED", "READY_FOR_PICKUP", "DELIVERED"];

type OrderWithRelations = {
  id: string;
  orderNumber: string;
  customerId: string;
  orderDate: Date;
  expectedDeliveryDate: Date | null;
  description: string;
  garmentCategory: string;
  numberOfPieces: number;
  instructions: string | null;
  priority: string;
  notes: string | null;
  totalValue: number | null;
  isDraft: boolean;
  createdAt: Date;
  customer: { name: string; phone: string; email: string | null; address: string | null; notes: string | null };
  tasks: Array<{ status: string; progress: number }>;
};

function serializeOrder(o: OrderWithRelations) {
  const activeTasks = o.tasks.filter((t) => t.status !== "CANCELLED");
  const taskCount = activeTasks.length;
  const completedTaskCount = activeTasks.filter((t) =>
    (COMPLETED_STATUSES as readonly string[]).includes(t.status)
  ).length;
  const avgProgress =
    taskCount === 0
      ? 0
      : Math.round(activeTasks.reduce((sum, t) => sum + t.progress, 0) / taskCount);
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    customerId: o.customerId,
    customerName: o.customer.name,
    customerPhone: o.customer.phone,
    orderDate: o.orderDate.toISOString(),
    expectedDeliveryDate: o.expectedDeliveryDate?.toISOString() ?? null,
    description: o.description,
    garmentCategory: o.garmentCategory,
    numberOfPieces: o.numberOfPieces,
    instructions: o.instructions,
    priority: o.priority,
    notes: o.notes,
    totalValue: o.totalValue ?? null,
    isDraft: o.isDraft,
    createdAt: o.createdAt.toISOString(),
    taskCount,
    completedTaskCount,
    avgProgress,
  };
}

const orderInclude = { customer: true, tasks: true } as const;

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

// ---------------------------------------------------------------------------
// GET /api/atelier/orders/[id] — full order detail: header + customer extras,
// production tasks, payments (running balance), financials, labour allocations
// and a merged chronological activity feed.
// ---------------------------------------------------------------------------

type ActivityEvent = {
  id: string;
  kind: "ASSIGNMENT" | "STATUS" | "COMMENT" | "PAYMENT" | "LABOUR" | "CREATION";
  label: string;
  userName: string;
  detail: string;
  createdAt: Date;
};

export const GET = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requirePermission("orders.view");
  const { id } = await params;

  const order = await db.order.findUnique({ where: { id }, include: orderInclude });
  if (!order) throw new ApiError(404, "Order not found.");

  const tasks = await db.productionTask.findMany({
    where: { orderId: id },
    include: taskInclude,
    orderBy: { createdAt: "asc" },
  });

  const [payments, financials, labourAllocations] = await Promise.all([
    db.payment.findMany({
      where: { orderId: id },
      include: { order: { include: { customer: true } } },
      orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
    }),
    computeOrderFinancials(id),
    db.orderLabourAllocation.findMany({
      where: { orderId: id },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  // History records for the activity feed (no Prisma relations on these
  // tables — filtered by the order's task ids).
  const taskIds = tasks.map((t) => t.id);
  const assignments = taskIds.length
    ? await db.taskAssignment.findMany({
        where: { taskId: { in: taskIds } },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const statusChanges = taskIds.length
    ? await db.taskStatusChange.findMany({
        where: { taskId: { in: taskIds } },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const comments = taskIds.length
    ? await db.taskComment.findMany({
        where: { taskId: { in: taskIds } },
        orderBy: { createdAt: "desc" },
      })
    : [];

  // Payments serialized with the running outstanding balance.
  let priorPaid = 0;
  const paymentRows = payments.map((p) => {
    const row = serializePayment(p, priorPaid);
    priorPaid += p.amount;
    return row;
  });

  // Merged chronological activity feed (newest first).
  const pieceByTaskId = new Map(tasks.map((t) => [t.id, t.garmentPiece]));
  const events: ActivityEvent[] = [];

  for (const a of assignments) {
    const piece = pieceByTaskId.get(a.taskId) ?? "—";
    events.push({
      id: `assignment-${a.id}`,
      kind: "ASSIGNMENT",
      label:
        a.type === "REASSIGN"
          ? `${piece} reassigned to ${a.staffName}`
          : a.type === "UNASSIGN"
            ? `${piece} unassigned from ${a.staffName}`
            : `${piece} assigned to ${a.staffName}`,
      userName: a.assignedByName,
      detail: a.note ?? "",
      createdAt: a.createdAt,
    });
  }
  for (const s of statusChanges) {
    const piece = pieceByTaskId.get(s.taskId) ?? "—";
    events.push({
      id: `status-${s.id}`,
      kind: "STATUS",
      label: `${piece}: ${s.fromStatus} → ${s.toStatus}`,
      userName: s.userName,
      detail: s.reason ?? "",
      createdAt: s.createdAt,
    });
  }
  for (const c of comments) {
    const piece = pieceByTaskId.get(c.taskId) ?? "—";
    events.push({
      id: `comment-${c.id}`,
      kind: "COMMENT",
      label: `${piece}: comment${c.isIssue ? " (issue)" : ""}`,
      userName: c.userName,
      detail: c.message,
      createdAt: c.createdAt,
    });
  }
  for (const p of payments) {
    events.push({
      id: `payment-${p.id}`,
      kind: "PAYMENT",
      label: `Payment ${p.reference} received`,
      userName: p.recordedByName ?? "—",
      detail: `${p.amount.toLocaleString("en-US")} FCFA · ${p.method}${p.transactionRef ? ` · ${p.transactionRef}` : ""}`,
      createdAt: p.createdAt,
    });
  }
  for (const l of labourAllocations) {
    events.push({
      id: `labour-${l.id}`,
      kind: "LABOUR",
      label: `Labour cost allocated${l.note ? `: ${l.note}` : ""}`,
      userName: l.allocatedByName ?? "—",
      detail: `${l.amount.toLocaleString("en-US")} FCFA`,
      createdAt: l.createdAt,
    });
  }
  // Order creation event (creator name resolved from the user table).
  let creatorName = "System";
  if (order.createdById) {
    const creatorUser = await db.user.findUnique({
      where: { id: order.createdById },
      select: { name: true },
    });
    if (creatorUser) creatorName = creatorUser.name;
  }
  events.push({
    id: `creation-${order.id}`,
    kind: "CREATION",
    label: `Order ${order.orderNumber} created${order.isDraft ? " (draft)" : ""}`,
    userName: creatorName,
    detail: `${order.customer.name} · ${order.garmentCategory}`,
    createdAt: order.createdAt,
  });
  events.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return json({
    order: {
      ...serializeOrder(order),
      customerEmail: order.customer.email ?? null,
      customerAddress: order.customer.address ?? null,
      customerNotes: order.customer.notes ?? null,
    },
    tasks: tasks.map(serializeTask),
    payments: paymentRows,
    financials,
    labourAllocations: labourAllocations.map((l) => ({
      id: l.id,
      amount: l.amount,
      note: l.note,
      date: l.date.toISOString(),
      allocatedByName: l.allocatedByName,
    })),
    activity: events.map((e) => ({
      id: e.id,
      kind: e.kind,
      label: e.label,
      userName: e.userName,
      detail: e.detail,
      createdAt: e.createdAt.toISOString(),
    })),
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/atelier/orders/[id] — edit order details (customer is fixed);
// totalValue is only updated when present (explicit null clears it); the
// "finalizeDraft" action promotes a draft whose pieces are all assigned.
// ---------------------------------------------------------------------------

const optionalDate = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  isoDate.nullable().optional()
);

const updateOrderSchema = z.object({
  orderNumber: z.string().trim().min(1, "Order number is required").max(50).optional(),
  orderDate: isoDate.optional(),
  expectedDeliveryDate: optionalDate,
  description: z.string().trim().min(1, "Description is required").max(500).optional(),
  garmentCategory: z.string().trim().min(1, "Garment category is required").max(80).optional(),
  numberOfPieces: z
    .number()
    .int("Number of pieces must be a whole number")
    .min(1, "At least one piece is required")
    .max(200, "An order cannot exceed 200 pieces")
    .optional(),
  totalValue: z
    .number()
    .int("Order value must be a whole number")
    .min(0, "Order value cannot be negative")
    .max(100_000_000, "Order value cannot exceed 100,000,000 FCFA")
    .nullable()
    .optional(),
  instructions: z.string().trim().max(4000).optional(),
  notes: z.string().trim().max(4000).optional(),
  priority: z.enum(PRIORITIES).optional(),
  action: z.enum(["finalizeDraft"]).optional(),
});

export const PATCH = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("orders.manage");
  const { id } = await params;
  const body = await parseBody(req, updateOrderSchema);

  const existing = await db.order.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Order not found.");

  // Unique order number guard (friendly message on clash).
  if (body.orderNumber !== undefined && body.orderNumber !== existing.orderNumber) {
    const clash = await db.order.findUnique({ where: { orderNumber: body.orderNumber } });
    if (clash && clash.id !== existing.id) {
      throw new ApiError(
        409,
        `An order with number "${body.orderNumber}" already exists. Order numbers must be unique.`
      );
    }
  }

  // finalizeDraft: only a draft whose pieces are ALL assigned can be finalized.
  if (body.action === "finalizeDraft") {
    if (!existing.isDraft) {
      throw new ApiError(400, "Only a draft order can be finalized.");
    }
    const tasks = await db.productionTask.findMany({
      where: { orderId: id },
      select: { assignedStaffId: true, garmentPiece: true },
    });
    const unassigned = tasks.filter((t) => !t.assignedStaffId);
    if (tasks.length === 0 || unassigned.length > 0) {
      const names = unassigned.map((t) => t.garmentPiece).join(", ");
      throw new ApiError(
        400,
        tasks.length === 0
          ? "This draft has no garment pieces. Add pieces before finalizing."
          : `Assign all pieces before finalizing the draft. Unassigned: ${names}.`
      );
    }
  }

  const data: Record<string, unknown> = {};
  const changedFields: string[] = [];
  if (body.orderNumber !== undefined && body.orderNumber !== existing.orderNumber) {
    data.orderNumber = body.orderNumber;
    changedFields.push("orderNumber");
  }
  if (body.orderDate !== undefined) {
    const next = new Date(body.orderDate).getTime();
    if (next !== existing.orderDate.getTime()) {
      data.orderDate = new Date(body.orderDate);
      changedFields.push("orderDate");
    }
  }
  if (body.expectedDeliveryDate !== undefined) {
    const next = body.expectedDeliveryDate ? new Date(body.expectedDeliveryDate).getTime() : null;
    const current = existing.expectedDeliveryDate?.getTime() ?? null;
    if (next !== current) {
      data.expectedDeliveryDate = body.expectedDeliveryDate ? new Date(body.expectedDeliveryDate) : null;
      changedFields.push("expectedDeliveryDate");
    }
  }
  if (body.description !== undefined && body.description !== existing.description) {
    data.description = body.description;
    changedFields.push("description");
  }
  if (body.garmentCategory !== undefined && body.garmentCategory !== existing.garmentCategory) {
    data.garmentCategory = body.garmentCategory;
    changedFields.push("garmentCategory");
  }
  if (body.numberOfPieces !== undefined && body.numberOfPieces !== existing.numberOfPieces) {
    data.numberOfPieces = body.numberOfPieces;
    changedFields.push("numberOfPieces");
  }
  if (body.totalValue !== undefined) {
    if (body.totalValue !== existing.totalValue) {
      data.totalValue = body.totalValue;
      changedFields.push("totalValue");
    }
  }
  if (body.instructions !== undefined && (body.instructions || null) !== existing.instructions) {
    data.instructions = body.instructions || null;
    changedFields.push("instructions");
  }
  if (body.notes !== undefined && (body.notes || null) !== existing.notes) {
    data.notes = body.notes || null;
    changedFields.push("notes");
  }
  if (body.priority !== undefined && body.priority !== existing.priority) {
    data.priority = body.priority;
    changedFields.push("priority");
  }

  if (body.action === "finalizeDraft") {
    data.isDraft = false;
    changedFields.push("isDraft");
  }

  if (changedFields.length > 0) {
    await db.order.update({ where: { id }, data });
    if (body.action === "finalizeDraft") {
      await logAudit(user, "ORDER_FINALIZED", "ORDER", id, {
        orderNumber: body.orderNumber ?? existing.orderNumber,
      });
    } else {
      await logAudit(user, "ORDER_UPDATED", "ORDER", id, {
        orderNumber: body.orderNumber ?? existing.orderNumber,
        changedFields,
      });
    }
  }

  const order = await db.order.findUnique({ where: { id }, include: orderInclude });
  if (!order) throw new ApiError(404, "Order not found.");

  return json({ order: serializeOrder(order) });
});

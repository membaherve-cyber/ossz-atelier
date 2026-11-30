import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseBody, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/atelier/audit";
import { notifyUsers } from "@/lib/atelier/notify";
import { getApplicableStages, nextCustomerCode, serializeTask, taskInclude } from "@/lib/atelier/tasks";
import { PRIORITIES, TASK_CATEGORIES } from "@/lib/atelier/constants";

// ---------------------------------------------------------------------------
// Shared serialization — OrderSummary with production stats computed from the
// order's tasks (CANCELLED tasks are excluded from all figures). MUST stay in
// sync with /api/atelier/orders/[id].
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
  customer: { name: string; phone: string };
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

/** Treat a date-only "to" value as inclusive of the entire day. */
function endOfRange(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T23:59:59.999Z`);
  return new Date(value);
}

// ---------------------------------------------------------------------------
// GET /api/atelier/orders — filterable order list with production summaries.
// ---------------------------------------------------------------------------

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  priority: z.string().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const GET = withApi(async (req: Request) => {
  await requirePermission("orders.view");
  const q = parseQuery(req, listQuerySchema);

  const where: Record<string, unknown> = {};
  if (q.search) {
    const s = q.search;
    where.OR = [
      { orderNumber: { contains: s } },
      { description: { contains: s } },
      { customer: { name: { contains: s } } },
    ];
  }
  if (q.priority && (PRIORITIES as readonly string[]).includes(q.priority)) {
    where.priority = q.priority;
  }
  if (q.from || q.to) {
    where.orderDate = {
      ...(q.from ? { gte: new Date(q.from) } : {}),
      ...(q.to ? { lte: endOfRange(q.to) } : {}),
    };
  }

  const orders = await db.order.findMany({
    where,
    include: orderInclude,
    orderBy: { createdAt: "desc" },
  });

  return json({ orders: orders.map(serializeOrder) });
});

// ---------------------------------------------------------------------------
// POST /api/atelier/orders — unified order creation: customer + order header +
// garment pieces (production tasks with optional staff assignment) in ONE
// transaction. Either an existing customerId or inline newCustomer details must
// be provided. `draft` saves the order with pieces left unassigned; otherwise
// assigned pieces notify their staff immediately.
// ---------------------------------------------------------------------------

const optionalEmail = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.email("Enter a valid email address").optional()
);

const newCustomerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(120),
  phone: z.string().trim().min(3, "Phone number is required").max(40),
  email: optionalEmail,
  address: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(2000).optional(),
});

const pieceSchema = z.object({
  garmentPiece: z.string().trim().min(1, "Garment piece name is required").max(100),
  category: z.enum(TASK_CATEGORIES).default("FULL"),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(500, "Quantity cannot exceed 500 per piece")
    .default(1),
  instructions: z.string().trim().max(2000).optional().nullable(),
  deadline: isoDate.optional().nullable(),
  priority: z.enum(PRIORITIES).optional(),
  assignedStaffId: z.string().optional().nullable(),
});

const createOrderSchema = z
  .object({
    orderNumber: z.string().trim().min(1, "Order number is required").max(50),
    customerId: z.string().min(1).optional(),
    newCustomer: newCustomerSchema.optional(),
    orderDate: isoDate,
    expectedDeliveryDate: isoDate.nullable().optional(),
    description: z.string().trim().min(1, "Description is required").max(500),
    garmentCategory: z.string().trim().min(1, "Garment category is required").max(80),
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
    priority: z.enum(PRIORITIES).default("NORMAL"),
    draft: z.boolean().optional(),
    pieces: z.array(pieceSchema).min(1).max(50).optional(),
  })
  .refine((v) => !!v.customerId || !!v.newCustomer, {
    message: "Select an existing customer or provide new customer details.",
    path: ["customerId"],
  });

function duplicateOrderError(orderNumber: string): ApiError {
  return new ApiError(
    409,
    `An order with number "${orderNumber}" already exists. Order numbers must be unique.`
  );
}

export const POST = withApi(async (req: Request) => {
  const user = await requirePermission("orders.manage");
  const body = await parseBody(req, createOrderSchema);

  // Friendly duplicate check before touching the database.
  const clash = await db.order.findUnique({ where: { orderNumber: body.orderNumber } });
  if (clash) throw duplicateOrderError(body.orderNumber);

  // When reusing an existing customer, make sure it still exists.
  if (!body.newCustomer) {
    const customer = await db.customer.findUnique({ where: { id: body.customerId! } });
    if (!customer) throw new ApiError(400, "The selected customer no longer exists.");
  }

  const pieces = body.pieces ?? [];

  // Duplicate guard: exact duplicates (same name AND category AND staff AND
  // instructions) are rejected; the same piece name is allowed when the
  // responsibilities differ (multi-staff support).
  const seen = new Set<string>();
  for (const p of pieces) {
    const key = [
      p.garmentPiece.trim().toLowerCase(),
      p.category,
      p.assignedStaffId ?? "",
      (p.instructions ?? "").trim().toLowerCase(),
    ].join("|");
    if (seen.has(key)) {
      throw new ApiError(
        400,
        `Duplicate garment piece "${p.garmentPiece}" with identical category, staff and instructions.`
      );
    }
    seen.add(key);
  }

  // Resolve assigned staff accounts (must be ACTIVE users) BEFORE the
  // transaction.
  const staffIds = [...new Set(pieces.map((p) => p.assignedStaffId).filter(Boolean))] as string[];
  const staff = staffIds.length
    ? await db.user.findMany({ where: { id: { in: staffIds }, isActive: true } })
    : [];
  const staffMap = new Map(staff.map((s) => [s.id, s]));
  for (const p of pieces) {
    if (p.assignedStaffId && !staffMap.has(p.assignedStaffId)) {
      throw new ApiError(400, "One of the selected staff accounts is invalid or inactive.");
    }
  }

  // numberOfPieces: explicit value wins; otherwise auto = sum of piece
  // quantities (or 1 when no pieces were supplied).
  const numberOfPieces =
    body.numberOfPieces ??
    (pieces.length > 0
      ? pieces.reduce((sum, p) => sum + p.quantity, 0)
      : 1);

  const isDraft = !!body.draft;

  // Pre-compute codes and applicable stages BEFORE opening the transaction
  // (reads outside, writes inside — avoids SQLite interactive-transaction
  // timeouts from mixing clients).
  const newCustomerCode = body.newCustomer ? await nextCustomerCode() : null;
  const taskCount = await db.productionTask.count();
  const stageCache = new Map<string, Awaited<ReturnType<typeof getApplicableStages>>>();
  for (const p of pieces) {
    if (!stageCache.has(p.category)) {
      stageCache.set(p.category, await getApplicableStages(p.category));
    }
  }

  let createdId: string;
  let createdTaskIds: string[] = [];
  try {
    let counter = taskCount;
    createdId = await db.$transaction(async (tx) => {
      // 1) Customer (only when inline new-customer details were supplied).
      let customerId: string;
      if (body.newCustomer) {
        const code = newCustomerCode!;
        const customer = await tx.customer.create({
          data: {
            code,
            name: body.newCustomer!.name,
            phone: body.newCustomer!.phone,
            email: body.newCustomer!.email ?? null,
            address: body.newCustomer!.address || null,
            notes: body.newCustomer!.notes || null,
            createdById: user.id,
          },
        });
        customerId = customer.id;
      } else {
        customerId = body.customerId!;
      }

      // 2) Order header.
      const order = await tx.order.create({
        data: {
          orderNumber: body.orderNumber,
          customerId,
          orderDate: new Date(body.orderDate),
          expectedDeliveryDate: body.expectedDeliveryDate
            ? new Date(body.expectedDeliveryDate)
            : null,
          description: body.description,
          garmentCategory: body.garmentCategory,
          numberOfPieces,
          instructions: body.instructions || null,
          priority: body.priority,
          notes: body.notes || null,
          totalValue: body.totalValue ?? null,
          isDraft,
          createdById: user.id,
        },
      });

      // 3) Garment pieces → production tasks (+ checklist stages, assignments).
      createdTaskIds = [];
      for (const p of pieces) {
        counter += 1;
        const code = `TASK-${String(counter).padStart(4, "0")}`;
        const assigned = !isDraft && p.assignedStaffId ? staffMap.get(p.assignedStaffId)! : null;
        const task = await tx.productionTask.create({
          data: {
            code,
            orderId: order.id,
            garmentPiece: p.garmentPiece.trim(),
            category: p.category,
            quantity: p.quantity,
            instructions: p.instructions || null,
            deadline: p.deadline ? new Date(p.deadline) : order.expectedDeliveryDate,
            priority: p.priority ?? body.priority,
            status: assigned ? "ASSIGNED" : "UNASSIGNED",
            progress: 0,
            assignedStaffId: assigned?.id ?? null,
            createdById: user.id,
          },
        });
        // Initialize checklist stage states (all NOT_STARTED).
        const stages = stageCache.get(p.category)!;
        if (stages.length > 0) {
          await tx.taskStageState.createMany({
            data: stages.map((s) => ({ taskId: task.id, stageId: s.id, state: "NOT_STARTED" })),
          });
        }
        if (assigned) {
          await tx.taskAssignment.create({
            data: {
              taskId: task.id,
              staffId: assigned.id,
              staffName: assigned.name,
              assignedById: user.id,
              assignedByName: user.name,
              type: "ASSIGN",
            },
          });
          await tx.taskStatusChange.create({
            data: {
              taskId: task.id,
              userId: user.id,
              userName: user.name,
              fromStatus: "UNASSIGNED",
              toStatus: "ASSIGNED",
            },
          });
        }
        createdTaskIds.push(task.id);
      }
      return order.id;
    });
  } catch (err) {
    // Race-safe duplicate guard (Prisma unique constraint on orderNumber).
    if (
      err instanceof Error &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      throw duplicateOrderError(body.orderNumber);
    }
    throw err;
  }

  const order = await db.order.findUnique({
    where: { id: createdId },
    include: orderInclude,
  });
  if (!order) {
    // The order was committed but the immediate re-fetch returned nothing
    // (e.g. replication lag / transient read). This is NOT a server error —
    // the resource exists. Surface it as a retryable 503 so the client can
    // refresh and find the order, rather than a scary 500.
    throw new ApiError(503, "Order was created. Please refresh to view it.");
  }

  const tasks = createdTaskIds.length
    ? await db.productionTask.findMany({
        where: { id: { in: createdTaskIds } },
        include: taskInclude,
        orderBy: { createdAt: "asc" },
      })
    : [];

  // Notifications AFTER the transaction committed (skipped for drafts).
  // Task lookup is index-based (createdTaskIds[i] matches pieces[i]) so two
  // pieces sharing a name with different staff each reference their own task.
  if (!isDraft) {
    const taskById = new Map(tasks.map((t) => [t.id, t]));
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      const assigned = p.assignedStaffId ? staffMap.get(p.assignedStaffId) : null;
      if (assigned) {
        const createdTask = createdTaskIds[i] ? taskById.get(createdTaskIds[i]) : undefined;
        await notifyUsers(
          [assigned.id],
          "TASK_ASSIGNED",
          "New task assigned",
          `You were assigned ${createdTask?.code ?? "a task"} — ${p.garmentPiece} (${order.orderNumber}, ${order.customer.name}).`,
          createdTask?.id,
          order.id
        );
      }
    }
  }

  await logAudit(user, "ORDER_CREATED", "ORDER", order.id, {
    orderNumber: order.orderNumber,
    customerName: order.customer.name,
    priority: order.priority,
    totalValue: order.totalValue,
    isDraft,
    newCustomer: !!body.newCustomer,
    pieces: pieces.map((p) => ({
      piece: p.garmentPiece.trim(),
      category: p.category,
      quantity: p.quantity,
      assigned: (!isDraft && p.assignedStaffId) || null,
    })),
  });

  return json({ order: serializeOrder(order), tasks: tasks.map(serializeTask) }, 201);
});

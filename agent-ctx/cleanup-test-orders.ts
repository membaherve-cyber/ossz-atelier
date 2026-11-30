// Remove test orders created by verify-orders-unified.py (TEST-UNIFIED-*)
// and their dependent records, plus the "Test Client Unified" customers.
// Run: bun prisma/../agent-ctx/cleanup-test-orders.ts
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const orders = await db.order.findMany({
    where: { orderNumber: { startsWith: "TEST-UNIFIED-" } },
    select: { id: true, orderNumber: true },
  });
  for (const o of orders) {
    const tasks = await db.productionTask.findMany({
      where: { orderId: o.id },
      select: { id: true },
    });
    const taskIds = tasks.map((t) => t.id);
    if (taskIds.length) {
      await db.taskStageState.deleteMany({ where: { taskId: { in: taskIds } } });
      await db.taskAssignment.deleteMany({ where: { taskId: { in: taskIds } } });
      await db.taskStatusChange.deleteMany({ where: { taskId: { in: taskIds } } });
      await db.taskComment.deleteMany({ where: { taskId: { in: taskIds } } });
      await db.taskProgressHistory.deleteMany({ where: { taskId: { in: taskIds } } });
      await db.taskStageUpdate.deleteMany({ where: { taskId: { in: taskIds } } });
      await db.inspectionRecord.deleteMany({ where: { taskId: { in: taskIds } } });
      await db.productionTask.deleteMany({ where: { id: { in: taskIds } } });
    }
    await db.payment.deleteMany({ where: { orderId: o.id } });
    await db.orderLabourAllocation.deleteMany({ where: { orderId: o.id } });
    await db.order.deleteMany({ where: { id: o.id } });
    console.log("removed order", o.orderNumber);
  }
  const customers = await db.customer.findMany({
    where: { name: { startsWith: "Test Client Unified" } },
    select: { id: true, name: true },
  });
  for (const c of customers) {
    await db.customer.deleteMany({ where: { id: c.id } });
    console.log("removed customer", c.name);
  }
  console.log("done");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

// OSSZ ATELIER — orders with a set value, for the payment form's order picker.
// GET /api/atelier/accounting/payments/orders
// Returns every order with totalValue != null plus its paid total/outstanding.

import { db } from "@/lib/db";
import { json, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";

export const GET = withApi(async () => {
  await requirePermission("accounting.view");

  const orders = await db.order.findMany({
    where: { totalValue: { not: null } },
    select: {
      id: true,
      orderNumber: true,
      totalValue: true,
      isDraft: true,
      orderDate: true,
      customer: { select: { name: true } },
    },
    orderBy: { orderDate: "desc" },
  });

  const ids = orders.map((o) => o.id);
  const grouped = ids.length
    ? await db.payment.groupBy({
        by: ["orderId"],
        where: { orderId: { in: ids } },
        _sum: { amount: true },
      })
    : [];
  const paidByOrder = new Map(grouped.map((g) => [g.orderId, g._sum.amount ?? 0]));

  const rows = orders.map((o) => {
    const paidTotal = paidByOrder.get(o.id) ?? 0;
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customer.name,
      orderValue: o.totalValue,
      paidTotal,
      outstanding: Math.max(0, (o.totalValue ?? 0) - paidTotal),
      isDraft: o.isDraft,
    };
  });

  return json({ orders: rows });
});

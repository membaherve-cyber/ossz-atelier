// OSSZ ATELIER — financial reports (13 types, real DB data only).
// GET /api/atelier/accounting/reports?type=daily|monthly|annual|expenseCategories|
//     transport|materialPurchases|payrollMonthly|outstandingSalaries|staffAdvances|
//     paymentHistory|outstandingBalances|orderProfitability|operatingPerformance
//     &from=&to= (default: current year)
//
// ReportResult.columns use i18n labelKeys (acc.report.col*) translated by the
// frontend; rows contain primitive values only (string | number | null).

import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, json, parseQuery, withApi } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import {
  computeOrderFinancials,
  resolveRange,
} from "@/lib/atelier/finance";
import { ACCOUNTING_REPORTS, EXPENSE_COUNTED_STATUSES } from "@/lib/atelier/constants";

type ReportRow = Record<string, string | number | null>;
type ReportCol = { key: string; labelKey: string; align?: "left" | "right" };
type ReportTotals = Record<string, number | null>;

type ReportResult = {
  type: string;
  from: string | null;
  to: string | null;
  columns: ReportCol[];
  rows: ReportRow[];
  totals: ReportTotals;
};

const PAYROLL_PAID_STATUSES = ["APPROVED", "PARTIALLY_PAID", "PAID"] as const;

// --- local date keys (business timezone-safe grouping) -----------------------

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

function enumerateDays(from: Date, to: Date): string[] {
  const days: string[] = [];
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  while (cursor <= end && days.length < 800) {
    days.push(dayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function enumerateMonths(from: Date, to: Date): string[] {
  const months: string[] = [];
  const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
  const end = new Date(to.getFullYear(), to.getMonth(), 1);
  while (cursor <= end && months.length < 150) {
    months.push(monthKey(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

const col = (key: string, labelKey: string, align: "left" | "right" = "left"): ReportCol => ({
  key,
  labelKey,
  align,
});

const L = {
  date: "acc.report.colDate",
  reference: "acc.report.colReference",
  description: "acc.report.colDescription",
  order: "acc.report.colOrder",
  customer: "acc.report.colCustomer",
  staff: "acc.report.colStaff",
  supplier: "acc.report.colSupplier",
  amount: "acc.report.colAmount",
  count: "acc.report.colCount",
  category: "acc.report.colCategory",
  group: "acc.report.colGroup",
  status: "acc.report.colStatus",
  period: "acc.report.colPeriod",
  month: "acc.report.colMonth",
  totalCost: "acc.report.colTotalCost",
  paid: "acc.report.colPaid",
  outstanding: "acc.report.colOutstanding",
  method: "acc.report.colMethod",
  revenue: "acc.report.colRevenue",
  payments: "acc.report.colPayments",
  expenses: "acc.report.colExpenses",
  net: "acc.report.colNet",
  salaries: "acc.report.colSalaries",
  netOperating: "acc.report.colNetOperating",
  margin: "acc.report.colMargin",
  orderValue: "acc.report.colOrderValue",
  materials: "acc.report.colMaterials",
  transport: "acc.report.colTransport",
  other: "acc.report.colOther",
  labour: "acc.report.colLabour",
  grossContribution: "acc.report.colGrossContribution",
  staffCount: "acc.report.colStaffCount",
  base: "acc.report.colBase",
  allowances: "acc.report.colAllowances",
  bonuses: "acc.report.colBonuses",
  deductions: "acc.report.colDeductions",
  advancesRecovered: "acc.report.colAdvancesRecovered",
  netPay: "acc.report.colNetPay",
  paidTotal: "acc.report.colPaidTotal",
  since: "acc.report.colSince",
  recoveredAmount: "acc.report.colRecoveredAmount",
  dateIssued: "acc.report.colDateIssued",
} as const;

// --- revenue / payments / expenses buckets shared by several reports --------

async function buckets(from: Date, to: Date) {
  const [orders, payments, expenses] = await Promise.all([
    db.order.findMany({
      where: { orderDate: { gte: from, lte: to }, isDraft: false },
      select: { orderDate: true, totalValue: true },
    }),
    db.payment.findMany({
      where: { paymentDate: { gte: from, lte: to } },
      select: { paymentDate: true, amount: true },
    }),
    db.expense.findMany({
      where: { dateIncurred: { gte: from, lte: to }, status: { in: EXPENSE_COUNTED_STATUSES } },
      select: { dateIncurred: true, amount: true },
    }),
  ]);
  return { orders, payments, expenses };
}

function sumInto(map: Map<string, number>, key: string, value: number) {
  map.set(key, (map.get(key) ?? 0) + value);
}

// ---------------------------------------------------------------------------
// 1. daily — per day: revenue, payments, expenses, net
// ---------------------------------------------------------------------------

async function dailyReport(from: Date, to: Date): Promise<ReportResult> {
  if ((to.getTime() - from.getTime()) / 86_400_000 > 800) {
    throw new ApiError(400, "The daily report supports ranges of up to ~2 years.");
  }
  const { orders, payments, expenses } = await buckets(from, to);
  const revenue = new Map<string, number>();
  const received = new Map<string, number>();
  const spent = new Map<string, number>();
  for (const o of orders) sumInto(revenue, dayKey(o.orderDate), o.totalValue ?? 0);
  for (const p of payments) sumInto(received, dayKey(p.paymentDate), p.amount);
  for (const e of expenses) sumInto(spent, dayKey(e.dateIncurred), e.amount);

  const rows: ReportRow[] = [];
  let tRevenue = 0;
  let tPayments = 0;
  let tExpenses = 0;
  for (const day of enumerateDays(from, to)) {
    const r = revenue.get(day) ?? 0;
    const p = received.get(day) ?? 0;
    const e = spent.get(day) ?? 0;
    tRevenue += r;
    tPayments += p;
    tExpenses += e;
    rows.push({ date: day, revenue: r, payments: p, expenses: e, net: p - e });
  }

  return {
    type: "daily",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("date", L.date),
      col("revenue", L.revenue, "right"),
      col("payments", L.payments, "right"),
      col("expenses", L.expenses, "right"),
      col("net", L.net, "right"),
    ],
    rows,
    totals: {
      revenue: tRevenue,
      payments: tPayments,
      expenses: tExpenses,
      net: tPayments - tExpenses,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. monthly — per month: revenue, payments, expenses, net
// ---------------------------------------------------------------------------

async function monthlyReport(from: Date, to: Date): Promise<ReportResult> {
  const { orders, payments, expenses } = await buckets(from, to);
  const revenue = new Map<string, number>();
  const received = new Map<string, number>();
  const spent = new Map<string, number>();
  for (const o of orders) sumInto(revenue, monthKey(o.orderDate), o.totalValue ?? 0);
  for (const p of payments) sumInto(received, monthKey(p.paymentDate), p.amount);
  for (const e of expenses) sumInto(spent, monthKey(e.dateIncurred), e.amount);

  const rows: ReportRow[] = [];
  let tRevenue = 0;
  let tPayments = 0;
  let tExpenses = 0;
  for (const month of enumerateMonths(from, to)) {
    const r = revenue.get(month) ?? 0;
    const p = received.get(month) ?? 0;
    const e = spent.get(month) ?? 0;
    tRevenue += r;
    tPayments += p;
    tExpenses += e;
    rows.push({ month, revenue: r, payments: p, expenses: e, net: p - e });
  }

  return {
    type: "monthly",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("month", L.month),
      col("revenue", L.revenue, "right"),
      col("payments", L.payments, "right"),
      col("expenses", L.expenses, "right"),
      col("net", L.net, "right"),
    ],
    rows,
    totals: {
      revenue: tRevenue,
      payments: tPayments,
      expenses: tExpenses,
      net: tPayments - tExpenses,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. annual — months of the "to" year: revenue, payments, expenses, salaries, netOperating
// ---------------------------------------------------------------------------

async function annualReport(from: Date, to: Date): Promise<ReportResult> {
  const year = to.getFullYear();
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);

  const [orderRows, paymentRows, expenseRows, periodRows] = await Promise.all([
    db.order.findMany({
      where: { orderDate: { gte: yearStart, lte: yearEnd }, isDraft: false },
      select: { orderDate: true, totalValue: true },
    }),
    db.payment.findMany({
      where: { paymentDate: { gte: yearStart, lte: yearEnd } },
      select: { paymentDate: true, amount: true },
    }),
    db.expense.findMany({
      where: { dateIncurred: { gte: yearStart, lte: yearEnd }, status: { in: EXPENSE_COUNTED_STATUSES } },
      select: { dateIncurred: true, amount: true },
    }),
    db.payrollPeriod.findMany({
      where: { periodStart: { gte: yearStart, lte: yearEnd }, status: { in: [...PAYROLL_PAID_STATUSES] } },
      include: { lines: { select: { netPay: true } } },
    }),
  ]);

  const revenue = new Map<string, number>();
  const received = new Map<string, number>();
  const spent = new Map<string, number>();
  const salaries = new Map<string, number>();
  for (const o of orderRows) sumInto(revenue, monthKey(o.orderDate), o.totalValue ?? 0);
  for (const p of paymentRows) sumInto(received, monthKey(p.paymentDate), p.amount);
  for (const e of expenseRows) sumInto(spent, monthKey(e.dateIncurred), e.amount);
  for (const period of periodRows) {
    sumInto(salaries, monthKey(period.periodStart), period.lines.reduce((s, l) => s + l.netPay, 0));
  }

  const rows: ReportRow[] = [];
  let tRevenue = 0;
  let tPayments = 0;
  let tExpenses = 0;
  let tSalaries = 0;
  for (let m = 0; m < 12; m++) {
    const key = monthKey(new Date(year, m, 1));
    const r = revenue.get(key) ?? 0;
    const p = received.get(key) ?? 0;
    const e = spent.get(key) ?? 0;
    const s = salaries.get(key) ?? 0;
    tRevenue += r;
    tPayments += p;
    tExpenses += e;
    tSalaries += s;
    rows.push({
      month: key,
      revenue: r,
      payments: p,
      expenses: e,
      salaries: s,
      netOperating: p - e - s,
    });
  }

  return {
    type: "annual",
    from: yearStart.toISOString(),
    to: yearEnd.toISOString(),
    columns: [
      col("month", L.month),
      col("revenue", L.revenue, "right"),
      col("payments", L.payments, "right"),
      col("expenses", L.expenses, "right"),
      col("salaries", L.salaries, "right"),
      col("netOperating", L.netOperating, "right"),
    ],
    rows,
    totals: {
      revenue: tRevenue,
      payments: tPayments,
      expenses: tExpenses,
      salaries: tSalaries,
      netOperating: tPayments - tExpenses - tSalaries,
    },
  };
}

// ---------------------------------------------------------------------------
// 4. expenseCategories — per category (in range): amount, count
// ---------------------------------------------------------------------------

async function expenseCategoriesReport(from: Date, to: Date): Promise<ReportResult> {
  const expenses = await db.expense.findMany({
    where: { dateIncurred: { gte: from, lte: to }, status: { in: EXPENSE_COUNTED_STATUSES } },
    select: { amount: true, category: { select: { name: true, group: true } } },
  });
  const map = new Map<string, { category: string; group: string; amount: number; count: number }>();
  for (const e of expenses) {
    const cur = map.get(e.category.name) ?? {
      category: e.category.name,
      group: e.category.group,
      amount: 0,
      count: 0,
    };
    cur.amount += e.amount;
    cur.count += 1;
    map.set(e.category.name, cur);
  }
  const rows = [...map.values()]
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category))
    .map((r) => ({ category: r.category, group: r.group, amount: r.amount, count: r.count }));

  return {
    type: "expenseCategories",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("category", L.category),
      col("group", L.group),
      col("amount", L.amount, "right"),
      col("count", L.count, "right"),
    ],
    rows,
    totals: {
      amount: rows.reduce((s, r) => s + (r.amount as number), 0),
      count: rows.reduce((s, r) => s + (r.count as number), 0),
    },
  };
}

// ---------------------------------------------------------------------------
// 5. transport — TRANSPORT group expenses (in range)
// ---------------------------------------------------------------------------

async function transportReport(from: Date, to: Date): Promise<ReportResult> {
  const expenses = await db.expense.findMany({
    where: {
      dateIncurred: { gte: from, lte: to },
      status: { in: EXPENSE_COUNTED_STATUSES },
      category: { group: "TRANSPORT" },
    },
    include: {
      category: true,
      order: { select: { orderNumber: true } },
      staff: { select: { name: true } },
    },
    orderBy: [{ dateIncurred: "asc" }, { createdAt: "asc" }],
  });

  const rows: ReportRow[] = expenses.map((e) => ({
    date: dayKey(e.dateIncurred),
    reference: e.reference,
    description: e.description,
    orderNumber: e.order?.orderNumber ?? null,
    staffName: e.staff?.name ?? null,
    amount: e.amount,
  }));

  return {
    type: "transport",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("date", L.date),
      col("reference", L.reference),
      col("description", L.description),
      col("orderNumber", L.order),
      col("staffName", L.staff),
      col("amount", L.amount, "right"),
    ],
    rows,
    totals: { amount: expenses.reduce((s, e) => s + e.amount, 0) },
  };
}

// ---------------------------------------------------------------------------
// 6. materialPurchases — purchases (in range)
// ---------------------------------------------------------------------------

async function materialPurchasesReport(from: Date, to: Date): Promise<ReportResult> {
  const purchases = await db.purchase.findMany({
    where: { purchaseDate: { gte: from, lte: to } },
    include: {
      supplier: { select: { name: true } },
      order: { select: { orderNumber: true } },
    },
    orderBy: [{ purchaseDate: "asc" }, { createdAt: "asc" }],
  });

  const rows: ReportRow[] = purchases.map((p) => ({
    date: dayKey(p.purchaseDate),
    reference: p.reference,
    supplierName: p.supplier.name,
    description: p.description,
    totalCost: p.totalCost,
    paidAmount: p.paidAmount,
    orderNumber: p.order?.orderNumber ?? null,
    paymentStatus: p.paymentStatus,
  }));

  return {
    type: "materialPurchases",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("date", L.date),
      col("reference", L.reference),
      col("supplierName", L.supplier),
      col("description", L.description),
      col("totalCost", L.totalCost, "right"),
      col("paidAmount", L.paid, "right"),
      col("orderNumber", L.order),
      col("paymentStatus", L.status),
    ],
    rows,
    totals: {
      totalCost: purchases.reduce((s, p) => s + p.totalCost, 0),
      paidAmount: purchases.reduce((s, p) => s + p.paidAmount, 0),
    },
  };
}

// ---------------------------------------------------------------------------
// 7. payrollMonthly — payroll lines grouped by period (in range)
// ---------------------------------------------------------------------------

async function payrollMonthlyReport(from: Date, to: Date): Promise<ReportResult> {
  const periods = await db.payrollPeriod.findMany({
    where: { periodStart: { gte: from, lte: to } },
    include: { lines: true },
    orderBy: { periodStart: "asc" },
  });

  const rows: ReportRow[] = periods.map((p) => {
    const lines = p.lines;
    const netPay = lines.reduce((s, l) => s + l.netPay, 0);
    const paidTotal = lines.filter((l) => l.paymentStatus === "PAID").reduce((s, l) => s + l.netPay, 0);
    return {
      period: p.label,
      staffCount: lines.length,
      baseSalary: lines.reduce((s, l) => s + l.baseSalary, 0),
      allowances: lines.reduce((s, l) => s + l.allowances, 0),
      bonuses: lines.reduce((s, l) => s + l.bonuses, 0),
      deductions: lines.reduce((s, l) => s + l.deductions, 0),
      advancesRecovered: lines.reduce((s, l) => s + l.advancesRecovered, 0),
      netPay,
      paidTotal,
      outstanding: netPay - paidTotal,
    };
  });

  const sum = (key: keyof (typeof rows)[number]) =>
    rows.reduce((s, r) => s + (r[key] as number), 0);

  return {
    type: "payrollMonthly",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("period", L.period),
      col("staffCount", L.staffCount, "right"),
      col("baseSalary", L.base, "right"),
      col("allowances", L.allowances, "right"),
      col("bonuses", L.bonuses, "right"),
      col("deductions", L.deductions, "right"),
      col("advancesRecovered", L.advancesRecovered, "right"),
      col("netPay", L.netPay, "right"),
      col("paidTotal", L.paidTotal, "right"),
      col("outstanding", L.outstanding, "right"),
    ],
    rows,
    totals: {
      staffCount: sum("staffCount"),
      baseSalary: sum("baseSalary"),
      allowances: sum("allowances"),
      bonuses: sum("bonuses"),
      deductions: sum("deductions"),
      advancesRecovered: sum("advancesRecovered"),
      netPay: sum("netPay"),
      paidTotal: sum("paidTotal"),
      outstanding: sum("outstanding"),
    },
  };
}

// ---------------------------------------------------------------------------
// 8. outstandingSalaries — pending lines on approved periods (snapshot)
// ---------------------------------------------------------------------------

async function outstandingSalariesReport(): Promise<ReportResult> {
  const lines = await db.payrollLine.findMany({
    where: {
      paymentStatus: "PENDING",
      payrollPeriod: { status: { in: ["APPROVED", "PARTIALLY_PAID"] } },
    },
    include: { payrollPeriod: { select: { label: true, approvedAt: true } } },
    orderBy: { staffName: "asc" },
  });

  const rows: ReportRow[] = lines.map((l) => ({
    staffName: l.staffName,
    period: l.payrollPeriod.label,
    netPay: l.netPay,
    since: l.payrollPeriod.approvedAt ? dayKey(l.payrollPeriod.approvedAt) : null,
  }));

  return {
    type: "outstandingSalaries",
    from: null,
    to: null,
    columns: [
      col("staffName", L.staff),
      col("period", L.period),
      col("netPay", L.netPay, "right"),
      col("since", L.since),
    ],
    rows,
    totals: { netPay: lines.reduce((s, l) => s + l.netPay, 0) },
  };
}

// ---------------------------------------------------------------------------
// 9. staffAdvances — every advance with recovery state (snapshot)
// ---------------------------------------------------------------------------

async function staffAdvancesReport(): Promise<ReportResult> {
  const advances = await db.staffAdvance.findMany({
    include: { staff: { select: { name: true } } },
    orderBy: [{ dateIssued: "desc" }, { createdAt: "desc" }],
  });

  const rows: ReportRow[] = advances.map((a) => ({
    reference: a.reference,
    staffName: a.staff.name,
    dateIssued: dayKey(a.dateIssued),
    amount: a.amount,
    recoveredAmount: a.recoveredAmount,
    outstanding: Math.max(0, a.amount - a.recoveredAmount),
    status: a.status,
  }));

  return {
    type: "staffAdvances",
    from: null,
    to: null,
    columns: [
      col("reference", L.reference),
      col("staffName", L.staff),
      col("dateIssued", L.dateIssued),
      col("amount", L.amount, "right"),
      col("recoveredAmount", L.recoveredAmount, "right"),
      col("outstanding", L.outstanding, "right"),
      col("status", L.status),
    ],
    rows,
    totals: {
      amount: advances.reduce((s, a) => s + a.amount, 0),
      outstanding: advances.reduce((s, a) => s + Math.max(0, a.amount - a.recoveredAmount), 0),
    },
  };
}

// ---------------------------------------------------------------------------
// 10. paymentHistory — payments (in range) with running outstanding
// ---------------------------------------------------------------------------

async function paymentHistoryReport(from: Date, to: Date): Promise<ReportResult> {
  const payments = await db.payment.findMany({
    where: { paymentDate: { gte: from, lte: to } },
    include: {
      order: { include: { customer: { select: { name: true } } } },
    },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
  });

  // Running paid-before totals per order (full history of involved orders).
  const orderIds = [...new Set(payments.map((p) => p.orderId))];
  const history = orderIds.length
    ? await db.payment.findMany({
        where: { orderId: { in: orderIds } },
        select: { id: true, orderId: true, amount: true },
        orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }, { reference: "asc" }],
      })
    : [];
  const priorPaidById = new Map<string, number>();
  const running = new Map<string, number>();
  for (const p of history) {
    priorPaidById.set(p.id, running.get(p.orderId) ?? 0);
    running.set(p.orderId, (running.get(p.orderId) ?? 0) + p.amount);
  }

  const rows: ReportRow[] = payments.map((p) => {
    const prior = priorPaidById.get(p.id) ?? 0;
    const value = p.order.totalValue;
    const outstandingAfter = value == null ? null : Math.max(0, value - prior - p.amount);
    return {
      date: dayKey(p.paymentDate),
      reference: p.reference,
      orderNumber: p.order.orderNumber,
      customerName: p.order.customer.name,
      method: p.method,
      amount: p.amount,
      outstandingAfter,
    };
  });

  return {
    type: "paymentHistory",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("date", L.date),
      col("reference", L.reference),
      col("orderNumber", L.order),
      col("customerName", L.customer),
      col("method", L.method),
      col("amount", L.amount, "right"),
      col("outstandingAfter", L.outstanding, "right"),
    ],
    rows,
    totals: { amount: payments.reduce((s, p) => s + p.amount, 0) },
  };
}

// ---------------------------------------------------------------------------
// 11. outstandingBalances — per order with a value (snapshot, non-draft)
// ---------------------------------------------------------------------------

async function outstandingBalancesReport(): Promise<ReportResult> {
  const orders = await db.order.findMany({
    where: { totalValue: { not: null }, isDraft: false },
    include: {
      customer: { select: { name: true } },
      payments: { select: { amount: true } },
    },
    orderBy: { orderDate: "desc" },
  });

  const mapped = orders.map((o) => {
    const paidTotal = o.payments.reduce((s, p) => s + p.amount, 0);
    return {
      orderNumber: o.orderNumber,
      customerName: o.customer.name,
      orderValue: o.totalValue ?? 0,
      paidTotal,
      outstanding: Math.max(0, (o.totalValue ?? 0) - paidTotal),
    };
  });
  mapped.sort((a, b) => b.outstanding - a.outstanding || a.orderNumber.localeCompare(b.orderNumber));

  return {
    type: "outstandingBalances",
    from: null,
    to: null,
    columns: [
      col("orderNumber", L.order),
      col("customerName", L.customer),
      col("orderValue", L.orderValue, "right"),
      col("paidTotal", L.paid, "right"),
      col("outstanding", L.outstanding, "right"),
    ],
    rows: mapped,
    totals: {
      orderValue: mapped.reduce((s, r) => s + r.orderValue, 0),
      paidTotal: mapped.reduce((s, r) => s + r.paidTotal, 0),
      outstanding: mapped.reduce((s, r) => s + r.outstanding, 0),
    },
  };
}

// ---------------------------------------------------------------------------
// 12. orderProfitability — per order (with a value): cost breakdown
// ---------------------------------------------------------------------------

async function orderProfitabilityReport(): Promise<ReportResult> {
  const orders = await db.order.findMany({
    where: { totalValue: { not: null }, isDraft: false },
    include: { customer: { select: { name: true } } },
    orderBy: { orderDate: "desc" },
  });

  const rows: ReportRow[] = [];
  for (const order of orders) {
    const f = await computeOrderFinancials(order.id);
    rows.push({
      orderNumber: order.orderNumber,
      customerName: order.customer.name,
      orderValue: order.totalValue,
      materials: f.materialCosts,
      transport: f.transportCosts,
      otherExpenses: f.otherExpenses,
      labour: f.labourAllocated,
      totalCost: f.totalProductionCost,
      grossContribution: f.grossContribution,
    });
  }

  const sumOf = (key: keyof (typeof rows)[number]) =>
    rows.reduce((s, r) => s + ((r[key] as number | null) ?? 0), 0);

  return {
    type: "orderProfitability",
    from: null,
    to: null,
    columns: [
      col("orderNumber", L.order),
      col("customerName", L.customer),
      col("orderValue", L.orderValue, "right"),
      col("materials", L.materials, "right"),
      col("transport", L.transport, "right"),
      col("otherExpenses", L.other, "right"),
      col("labour", L.labour, "right"),
      col("totalCost", L.totalCost, "right"),
      col("grossContribution", L.grossContribution, "right"),
    ],
    rows,
    totals: {
      orderValue: sumOf("orderValue"),
      materials: sumOf("materials"),
      transport: sumOf("transport"),
      otherExpenses: sumOf("otherExpenses"),
      labour: sumOf("labour"),
      totalCost: sumOf("totalCost"),
      grossContribution: sumOf("grossContribution"),
    },
  };
}

// ---------------------------------------------------------------------------
// 13. operatingPerformance — per month with salaries & margin
// ---------------------------------------------------------------------------

async function operatingPerformanceReport(from: Date, to: Date): Promise<ReportResult> {
  const months = enumerateMonths(from, to);
  const [orderRows, paymentRows, expenseRows, periodRows] = await Promise.all([
    db.order.findMany({
      where: { orderDate: { gte: from, lte: to }, isDraft: false },
      select: { orderDate: true, totalValue: true },
    }),
    db.payment.findMany({
      where: { paymentDate: { gte: from, lte: to } },
      select: { paymentDate: true, amount: true },
    }),
    db.expense.findMany({
      where: { dateIncurred: { gte: from, lte: to }, status: { in: EXPENSE_COUNTED_STATUSES } },
      select: { dateIncurred: true, amount: true },
    }),
    db.payrollPeriod.findMany({
      where: { periodStart: { gte: from, lte: to }, status: { in: [...PAYROLL_PAID_STATUSES] } },
      include: { lines: { select: { netPay: true } } },
    }),
  ]);

  const revenue = new Map<string, number>();
  const received = new Map<string, number>();
  const spent = new Map<string, number>();
  const salaries = new Map<string, number>();
  for (const o of orderRows) sumInto(revenue, monthKey(o.orderDate), o.totalValue ?? 0);
  for (const p of paymentRows) sumInto(received, monthKey(p.paymentDate), p.amount);
  for (const e of expenseRows) sumInto(spent, monthKey(e.dateIncurred), e.amount);
  for (const period of periodRows) {
    sumInto(salaries, monthKey(period.periodStart), period.lines.reduce((s, l) => s + l.netPay, 0));
  }

  const marginOf = (netOperating: number, payments: number): number | null =>
    payments > 0 ? Math.round(((netOperating / payments) * 1000)) / 10 : null;

  const rows: ReportRow[] = [];
  let tRevenue = 0;
  let tPayments = 0;
  let tExpenses = 0;
  let tSalaries = 0;
  for (const month of months) {
    const r = revenue.get(month) ?? 0;
    const p = received.get(month) ?? 0;
    const e = spent.get(month) ?? 0;
    const s = salaries.get(month) ?? 0;
    tRevenue += r;
    tPayments += p;
    tExpenses += e;
    tSalaries += s;
    const netOperating = p - e - s;
    rows.push({
      month,
      revenue: r,
      payments: p,
      expenses: e,
      salaries: s,
      netOperating,
      margin: marginOf(netOperating, p),
    });
  }

  const netTotal = tPayments - tExpenses - tSalaries;

  return {
    type: "operatingPerformance",
    from: from.toISOString(),
    to: to.toISOString(),
    columns: [
      col("month", L.month),
      col("revenue", L.revenue, "right"),
      col("payments", L.payments, "right"),
      col("expenses", L.expenses, "right"),
      col("salaries", L.salaries, "right"),
      col("netOperating", L.netOperating, "right"),
      col("margin", L.margin, "right"),
    ],
    rows,
    totals: {
      revenue: tRevenue,
      payments: tPayments,
      expenses: tExpenses,
      salaries: tSalaries,
      netOperating: netTotal,
      margin: marginOf(netTotal, tPayments),
    },
  };
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

const querySchema = z.object({
  type: z.enum(ACCOUNTING_REPORTS),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const GET = withApi(async (req: Request) => {
  await requirePermission("accounting.reports");
  const q = parseQuery(req, querySchema);

  // Default range: current year.
  const { from, to } = resolveRange("custom", q.from, q.to);

  let report: ReportResult;
  switch (q.type) {
    case "daily":
      report = await dailyReport(from, to);
      break;
    case "monthly":
      report = await monthlyReport(from, to);
      break;
    case "annual":
      report = await annualReport(from, to);
      break;
    case "expenseCategories":
      report = await expenseCategoriesReport(from, to);
      break;
    case "transport":
      report = await transportReport(from, to);
      break;
    case "materialPurchases":
      report = await materialPurchasesReport(from, to);
      break;
    case "payrollMonthly":
      report = await payrollMonthlyReport(from, to);
      break;
    case "outstandingSalaries":
      report = await outstandingSalariesReport();
      break;
    case "staffAdvances":
      report = await staffAdvancesReport();
      break;
    case "paymentHistory":
      report = await paymentHistoryReport(from, to);
      break;
    case "outstandingBalances":
      report = await outstandingBalancesReport();
      break;
    case "orderProfitability":
      report = await orderProfitabilityReport();
      break;
    case "operatingPerformance":
      report = await operatingPerformanceReport(from, to);
      break;
    default:
      throw new ApiError(400, `Unknown report type: ${q.type satisfies never}`);
  }

  return json({ report });
});

// OSSZ ATELIER — accounting domain helpers (server-side).
// Serializers, reference generators, balance computations, dashboard
// aggregation and report row builders. Every accounting API route MUST use
// these so the response shapes stay identical across modules.
//
// MONEY RULES (no double counting):
// - Revenue            = sum(Order.totalValue) of non-draft orders (accrual).
// - Payments received  = sum(Payment.amount) (cash actually received).
// - Outstanding        = order value - payments recorded for that order.
// - Expenses           = Expense records with status APPROVED or PAID only.
// - Salaries           = PayrollLine.netPay of APPROVED/PARTIALLY_PAID/PAID
//                       periods (payroll module owns salary figures; salary
//                       expenses are NOT duplicated into the Expense module).
// - Purchases          = tracked separately (material purchases report);
//                       order profitability includes linked purchases.
// - Advances recovered = repayment of an earlier disbursement, never a new
//                       expense; the disbursement itself was already recorded.
// - Incentives         = IncentivePayment (one record per approved incentive).

import { db } from "@/lib/db";
import { EXPENSE_COUNTED_STATUSES } from "@/lib/atelier/constants";

// ---------------------------------------------------------------------------
// Sequential references (PAY-0001, EXP-0001, ADV-0001, PUR-0001)
// ---------------------------------------------------------------------------

export async function nextRef(prefix: string, count: () => Promise<number>): Promise<string> {
  const n = (await count()) + 1;
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

export const nextPaymentRef = () => nextRef("PAY", () => db.payment.count());
export const nextExpenseRef = () => nextRef("EXP", () => db.expense.count());
export const nextAdvanceRef = () => nextRef("ADV", () => db.staffAdvance.count());
export const nextPurchaseRef = () => nextRef("PUR", () => db.purchase.count());

// ---------------------------------------------------------------------------
// Date range resolution (dashboard & report filters)
// ---------------------------------------------------------------------------

export type ResolvedRange = { from: Date; to: Date };

/** Resolve a preset (today|week|month|lastMonth|year) or explicit from/to. */
export function resolveRange(
  preset: string | undefined,
  fromRaw?: string | null,
  toRaw?: string | null
): ResolvedRange {
  const now = new Date();
  const startOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const endOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(23, 59, 59, 999);
    return x;
  };
  switch (preset) {
    case "today":
      return { from: startOfDay(now), to: endOfDay(now) };
    case "week": {
      const day = (now.getDay() + 6) % 7; // Monday-based week
      const monday = new Date(now);
      monday.setDate(now.getDate() - day);
      return { from: startOfDay(monday), to: endOfDay(now) };
    }
    case "month":
      return {
        from: startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)),
        to: endOfDay(now),
      };
    case "lastMonth":
      return {
        from: startOfDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: endOfDay(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
    case "year":
      return {
        from: startOfDay(new Date(now.getFullYear(), 0, 1)),
        to: endOfDay(now),
      };
    default: {
      const from = fromRaw ? new Date(fromRaw) : new Date(now.getFullYear(), 0, 1);
      const to = toRaw ? new Date(toRaw) : now;
      return { from: startOfDay(from), to: endOfDay(to) };
    }
  }
}

// ---------------------------------------------------------------------------
// Serializers (exact client contract — mirror in components/atelier/types.ts)
// ---------------------------------------------------------------------------

export type PaymentRow = {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  orderValue: number | null;
  amount: number;
  outstandingAfter: number | null; // balance remaining after this payment
  paymentDate: string;
  method: string;
  transactionRef: string | null;
  notes: string | null;
  recordedByName: string | null;
  createdAt: string;
};

export function serializePayment(
  p: {
    id: string;
    reference: string;
    orderId: string;
    amount: number;
    paymentDate: Date;
    method: string;
    transactionRef: string | null;
    notes: string | null;
    recordedByName: string | null;
    createdAt: Date;
    order: { orderNumber: string; customerId: string; totalValue: number | null; customer: { name: string } };
  },
  priorPaid: number // total received before this payment (for balance history)
): PaymentRow {
  const value = p.order.totalValue;
  return {
    id: p.id,
    reference: p.reference,
    orderId: p.orderId,
    orderNumber: p.order.orderNumber,
    customerName: p.order.customer.name,
    orderValue: value,
    amount: p.amount,
    outstandingAfter: value == null ? null : Math.max(0, value - priorPaid - p.amount),
    paymentDate: p.paymentDate.toISOString(),
    method: p.method,
    transactionRef: p.transactionRef,
    notes: p.notes,
    recordedByName: p.recordedByName,
    createdAt: p.createdAt.toISOString(),
  };
}

export type ExpenseRow = {
  id: string;
  reference: string;
  categoryId: string;
  categoryName: string;
  categoryGroup: string;
  description: string;
  amount: number;
  currency: string;
  dateIncurred: string;
  paymentDate: string | null;
  paymentMethod: string | null;
  payee: string | null;
  orderId: string | null;
  orderNumber: string | null;
  taskId: string | null;
  staffId: string | null;
  staffName: string | null;
  status: string;
  remarks: string | null;
  hasReceipt: boolean;
  receiptName: string | null;
  recordedByName: string | null;
  createdAt: string;
};

export function serializeExpense(
  e: {
    id: string;
    reference: string;
    description: string;
    amount: number;
    currency: string;
    dateIncurred: Date;
    paymentDate: Date | null;
    paymentMethod: string | null;
    payee: string | null;
    orderId: string | null;
    taskId: string | null;
    staffId: string | null;
    status: string;
    remarks: string | null;
    receiptData: string | null;
    receiptName: string | null;
    recordedByName: string | null;
    createdAt: Date;
    categoryId: string;
    category: { name: string; group: string };
    order: { orderNumber: string } | null;
    staff: { name: string } | null;
  }
): ExpenseRow {
  return {
    id: e.id,
    reference: e.reference,
    categoryId: e.categoryId,
    categoryName: e.category.name,
    categoryGroup: e.category.group,
    description: e.description,
    amount: e.amount,
    currency: e.currency,
    dateIncurred: e.dateIncurred.toISOString(),
    paymentDate: e.paymentDate?.toISOString() ?? null,
    paymentMethod: e.paymentMethod,
    payee: e.payee,
    orderId: e.orderId,
    orderNumber: e.order?.orderNumber ?? null,
    taskId: e.taskId,
    staffId: e.staffId,
    staffName: e.staff?.name ?? null,
    status: e.status,
    remarks: e.remarks,
    hasReceipt: !!e.receiptData,
    receiptName: e.receiptName,
    recordedByName: e.recordedByName,
    createdAt: e.createdAt.toISOString(),
  };
}

export type AdvanceRow = {
  id: string;
  reference: string;
  staffId: string;
  staffName: string;
  amount: number;
  dateIssued: string;
  reason: string | null;
  paymentMethod: string | null;
  repaymentPlan: string | null;
  recoveredAmount: number;
  outstanding: number;
  status: string;
  recordedByName: string | null;
  createdAt: string;
};

export type AdvanceRecoveryRow = {
  id: string;
  amount: number;
  date: string;
  source: string;
  note: string | null;
  recordedByName: string | null;
};

export function serializeRecovery(r: {
  id: string;
  amount: number;
  date: Date;
  source: string;
  note: string | null;
  recordedByName: string | null;
}): AdvanceRecoveryRow {
  return {
    id: r.id,
    amount: r.amount,
    date: r.date.toISOString(),
    source: r.source,
    note: r.note,
    recordedByName: r.recordedByName,
  };
}

/** serializeAdvance accepts an optional recoveries list for the detail views. */
export function serializeAdvance(
  a: {
    id: string;
    reference: string;
    amount: number;
    dateIssued: Date;
    reason: string | null;
    paymentMethod: string | null;
    repaymentPlan: string | null;
    recoveredAmount: number;
    status: string;
    recordedByName: string | null;
    createdAt: Date;
    staffId: string;
    staff: { name: string };
  },
  recoveries?: Array<{
    id: string;
    amount: number;
    date: Date;
    source: string;
    note: string | null;
    recordedByName: string | null;
  }>
): AdvanceRow {
  return {
    id: a.id,
    reference: a.reference,
    staffId: a.staffId,
    staffName: a.staff.name,
    amount: a.amount,
    dateIssued: a.dateIssued.toISOString(),
    reason: a.reason,
    paymentMethod: a.paymentMethod,
    repaymentPlan: a.repaymentPlan,
    recoveredAmount: a.recoveredAmount,
    outstanding: Math.max(0, a.amount - a.recoveredAmount),
    status: a.status,
    recordedByName: a.recordedByName,
    createdAt: a.createdAt.toISOString(),
    ...(recoveries ? { recoveries: recoveries.map(serializeRecovery) } : {}),
  };
}

/** Outstanding (unrecovered) advance balance per staff member. */
export async function outstandingAdvancesForStaff(
  staffIds: string[]
): Promise<Map<string, number>> {
  if (staffIds.length === 0) return new Map();
  const advances = await db.staffAdvance.findMany({
    where: { staffId: { in: staffIds }, status: { in: ["DISBURSED", "PARTIALLY_RECOVERED"] } },
    select: { staffId: true, amount: true, recoveredAmount: true },
  });
  const map = new Map<string, number>();
  for (const a of advances) {
    map.set(a.staffId, (map.get(a.staffId) ?? 0) + Math.max(0, a.amount - a.recoveredAmount));
  }
  return map;
}

// ---------------------------------------------------------------------------
// Order-level financials & profitability
// ---------------------------------------------------------------------------

export type OrderFinancials = {
  orderValue: number | null;
  paymentsReceived: number;
  outstanding: number | null; // null when the order value was never set
  paymentCount: number;
  materialCosts: number; // MATERIALS expenses + purchases linked to the order
  transportCosts: number; // TRANSPORT expenses linked to the order
  otherExpenses: number; // expenses in every other group
  purchaseCosts: number; // purchases linked to the order (accrual)
  labourAllocated: number; // explicit OrderLabourAllocation records
  totalProductionCost: number;
  grossContribution: number | null; // null until orderValue is set
  costsAreEstimates: { materials: boolean; labour: boolean };
};

/** Compute order-level financials from actual recorded records (never invented). */
export async function computeOrderFinancials(orderId: string): Promise<OrderFinancials> {
  const [order, payments, expenses, purchases, allocations] = await Promise.all([
    db.order.findUnique({
      where: { id: orderId },
      select: { totalValue: true },
    }),
    db.payment.findMany({
      where: { orderId },
      select: { amount: true },
    }),
    db.expense.findMany({
      where: { orderId, status: { in: EXPENSE_COUNTED_STATUSES } },
      select: { amount: true, category: { select: { group: true } } },
    }),
    db.purchase.findMany({
      where: { orderId },
      select: { totalCost: true },
    }),
    db.orderLabourAllocation.findMany({
      where: { orderId },
      select: { amount: true },
    }),
  ]);

  const orderValue = order?.totalValue ?? null;
  const paymentsReceived = payments.reduce((s, p) => s + p.amount, 0);
  let materialCosts = 0;
  let transportCosts = 0;
  let otherExpenses = 0;
  for (const e of expenses) {
    if (e.category.group === "MATERIALS") materialCosts += e.amount;
    else if (e.category.group === "TRANSPORT") transportCosts += e.amount;
    else otherExpenses += e.amount;
  }
  const purchaseCosts = purchases.reduce((s, p) => s + p.totalCost, 0);
  const materialTotal = materialCosts + purchaseCosts;
  const labourAllocated = allocations.reduce((s, a) => s + a.amount, 0);
  const totalProductionCost = materialTotal + transportCosts + otherExpenses + labourAllocated;

  return {
    orderValue,
    paymentsReceived,
    outstanding: orderValue == null ? null : Math.max(0, orderValue - paymentsReceived),
    paymentCount: payments.length,
    materialCosts: materialTotal,
    transportCosts,
    otherExpenses,
    purchaseCosts,
    labourAllocated,
    totalProductionCost,
    grossContribution: orderValue == null ? null : orderValue - totalProductionCost,
    costsAreEstimates: { materials: false, labour: true },
  };
}

// ---------------------------------------------------------------------------
// Financial dashboard aggregation
// ---------------------------------------------------------------------------

export type DashboardSeries = Array<{ label: string; revenue: number; payments: number; expenses: number }>;
export type CategorySlice = { name: string; group: string; amount: number };

export type FinancialDashboard = {
  range: { from: string; to: string; preset: string };
  cards: {
    totalRevenue: number; // order values booked (accrual)
    paymentsReceived: number; // cash actually received
    outstandingBalances: number; // across all orders with a set value
    totalExpenses: number; // approved/paid expenses
    pendingExpenses: number; // draft/pending awaiting approval
    totalSalaries: number; // approved payroll net pay in range
    salariesOutstanding: number; // approved payroll lines still unpaid
    advancesOutstanding: number; // disbursed minus recovered
    incentivesPayable: number; // approved incentives still unpaid
    netOperatingResult: number; // payments received - expenses
    currentMonthRevenue: number;
    currentMonthExpenses: number;
  };
  series: DashboardSeries; // revenue over time vs expenses vs payments
  categoryBreakdown: CategorySlice[]; // expense categories in range
  monthly: DashboardSeries; // last 12 months performance
};

function bucketKey(d: Date, monthly: boolean): string {
  if (monthly) {
    const m = d.getMonth() + 1;
    return `${d.getFullYear()}-${String(m).padStart(2, "0")}`;
  }
  return d.toISOString().slice(0, 10);
}

/** Build the financial dashboard from actual records in [from, to]. */
export async function computeDashboard(
  preset: string,
  from: Date,
  to: Date
): Promise<FinancialDashboard> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    orders,
    payments,
    expenses,
    pendingExpenseRows,
    payrollLines,
    advances,
    incentives,
  ] = await Promise.all([
    db.order.findMany({
      where: { orderDate: { gte: from, lte: to }, isDraft: false },
      select: { totalValue: true },
    }),
    db.payment.findMany({
      where: { paymentDate: { gte: from, lte: to } },
      select: { amount: true },
    }),
    db.expense.findMany({
      where: { dateIncurred: { gte: from, lte: to }, status: { in: EXPENSE_COUNTED_STATUSES } },
      select: { amount: true, dateIncurred: true, category: { select: { name: true, group: true } } },
    }),
    db.expense.findMany({
      where: { status: { in: ["DRAFT", "PENDING"] } },
      select: { amount: true },
    }),
    db.payrollLine.findMany({
      where: {
        payrollPeriod: { status: { in: ["APPROVED", "PARTIALLY_PAID", "PAID"] } },
      },
      select: { netPay: true, paymentStatus: true, payrollPeriod: { select: { periodStart: true } } },
    }),
    db.staffAdvance.findMany({
      where: { status: { in: ["DISBURSED", "PARTIALLY_RECOVERED"] } },
      select: { amount: true, recoveredAmount: true },
    }),
    db.incentivePayment.findMany({
      where: { paymentStatus: "UNPAID" },
      select: { amount: true },
    }),
  ]);

  // Outstanding customer balances across ALL orders with a value (not range bound).
  const allValueOrders = await db.order.findMany({
    where: { totalValue: { not: null }, isDraft: false },
    select: { id: true, totalValue: true, payments: { select: { amount: true } } },
  });
  const outstandingBalances = allValueOrders.reduce(
    (sum, o) => sum + Math.max(0, (o.totalValue ?? 0) - o.payments.reduce((s, p) => s + p.amount, 0)),
    0
  );

  const totalRevenue = orders.reduce((s, o) => s + (o.totalValue ?? 0), 0);
  const paymentsReceived = payments.reduce((s, p) => s + p.amount, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const pendingExpenses = pendingExpenseRows.reduce((s, e) => s + e.amount, 0);

  const inRangeSalaries = payrollLines.filter(
    (l) => l.payrollPeriod.periodStart >= from && l.payrollPeriod.periodStart <= to
  );
  const totalSalaries = inRangeSalaries.reduce((s, l) => s + l.netPay, 0);
  const salariesOutstanding = payrollLines
    .filter((l) => l.paymentStatus === "PENDING")
    .reduce((s, l) => s + l.netPay, 0);

  const advancesOutstanding = advances.reduce(
    (s, a) => s + Math.max(0, a.amount - a.recoveredAmount),
    0
  );
  const incentivesPayable = incentives.reduce((s, i) => s + i.amount, 0);

  const [monthRevenueRows, monthExpenseRows] = await Promise.all([
    db.order.findMany({
      where: { orderDate: { gte: monthStart }, isDraft: false },
      select: { totalValue: true },
    }),
    db.expense.findMany({
      where: { dateIncurred: { gte: monthStart }, status: { in: EXPENSE_COUNTED_STATUSES } },
      select: { amount: true },
    }),
  ]);
  const currentMonthRevenue = monthRevenueRows.reduce((s, o) => s + (o.totalValue ?? 0), 0);
  const currentMonthExpenses = monthExpenseRows.reduce((s, e) => s + e.amount, 0);

  // --- chart series ---------------------------------------------------------
  const spanDays = Math.max(1, (to.getTime() - from.getTime()) / 86400000);
  const monthlyBuckets = spanDays > 92;

  const [ordersForSeries, paymentsForSeries, expensesForSeries] = await Promise.all([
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

  const buckets = new Map<string, { revenue: number; payments: number; expenses: number }>();
  const ensure = (key: string) => {
    if (!buckets.has(key)) buckets.set(key, { revenue: 0, payments: 0, expenses: 0 });
    return buckets.get(key)!;
  };
  for (const o of ordersForSeries) ensure(bucketKey(o.orderDate, monthlyBuckets)).revenue += o.totalValue ?? 0;
  for (const p of paymentsForSeries) ensure(bucketKey(p.paymentDate, monthlyBuckets)).payments += p.amount;
  for (const e of expensesForSeries) ensure(bucketKey(e.dateIncurred, monthlyBuckets)).expenses += e.amount;

  const series: DashboardSeries = [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, v]) => ({ label, ...v }));

  // Category breakdown
  const catMap = new Map<string, CategorySlice>();
  for (const e of expenses) {
    const key = e.category.name;
    const cur = catMap.get(key) ?? { name: e.category.name, group: e.category.group, amount: 0 };
    cur.amount += e.amount;
    catMap.set(key, cur);
  }
  const categoryBreakdown = [...catMap.values()].sort((a, b) => b.amount - a.amount);

  // Last 12 months performance
  const yearAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const [mOrders, mPayments, mExpenses] = await Promise.all([
    db.order.findMany({
      where: { orderDate: { gte: yearAgo }, isDraft: false },
      select: { orderDate: true, totalValue: true },
    }),
    db.payment.findMany({
      where: { paymentDate: { gte: yearAgo } },
      select: { paymentDate: true, amount: true },
    }),
    db.expense.findMany({
      where: { dateIncurred: { gte: yearAgo }, status: { in: EXPENSE_COUNTED_STATUSES } },
      select: { dateIncurred: true, amount: true },
    }),
  ]);
  const mBuckets = new Map<string, { revenue: number; payments: number; expenses: number }>();
  const ensureM = (key: string) => {
    if (!mBuckets.has(key)) mBuckets.set(key, { revenue: 0, payments: 0, expenses: 0 });
    return mBuckets.get(key)!;
  };
  for (const o of mOrders) ensureM(bucketKey(o.orderDate, true)).revenue += o.totalValue ?? 0;
  for (const p of mPayments) ensureM(bucketKey(p.paymentDate, true)).payments += p.amount;
  for (const e of mExpenses) ensureM(bucketKey(e.dateIncurred, true)).expenses += e.amount;
  // Fill missing months with zero rows so the chart is continuous.
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = bucketKey(d, true);
    if (!mBuckets.has(key)) mBuckets.set(key, { revenue: 0, payments: 0, expenses: 0 });
  }
  const monthly: DashboardSeries = [...mBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([label, v]) => ({ label, ...v }));

  return {
    range: { from: from.toISOString(), to: to.toISOString(), preset },
    cards: {
      totalRevenue,
      paymentsReceived,
      outstandingBalances,
      totalExpenses,
      pendingExpenses,
      totalSalaries,
      salariesOutstanding,
      advancesOutstanding,
      incentivesPayable,
      netOperatingResult: paymentsReceived - totalExpenses,
      currentMonthRevenue,
      currentMonthExpenses,
    },
    series,
    categoryBreakdown,
    monthly,
  };
}

// ---------------------------------------------------------------------------
// Accounting serializers — salaries, payroll, categories, suppliers,
// purchases, incentive payables (mirror components/atelier/types.ts).
// ---------------------------------------------------------------------------

export type ExpenseCategoryRow = {
  id: string;
  code: string | null;
  name: string;
  group: string;
  description: string | null;
  isActive: boolean;
  expenseCount: number;
};

export function serializeExpenseCategory(
  c: {
    id: string;
    code: string | null;
    name: string;
    group: string;
    description: string | null;
    isActive: boolean;
  },
  expenseCount: number
): ExpenseCategoryRow {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    group: c.group,
    description: c.description,
    isActive: c.isActive,
    expenseCount,
  };
}

export type SalaryProfileRow = {
  id: string;
  staffId: string;
  staffName: string;
  remunerationType: string;
  rate: number;
  effectiveDate: string;
  frequency: string;
  allowance: number;
  status: string;
  remarks: string | null;
  createdByName: string | null;
};

export function serializeSalaryProfile(p: {
  id: string;
  staffId: string;
  remunerationType: string;
  rate: number;
  effectiveDate: Date;
  frequency: string;
  allowance: number;
  status: string;
  remarks: string | null;
  createdByName: string | null;
  staff: { name: string };
}): SalaryProfileRow {
  return {
    id: p.id,
    staffId: p.staffId,
    staffName: p.staff.name,
    remunerationType: p.remunerationType,
    rate: p.rate,
    effectiveDate: p.effectiveDate.toISOString(),
    frequency: p.frequency,
    allowance: p.allowance,
    status: p.status,
    remarks: p.remarks,
    createdByName: p.createdByName,
  };
}

export type PayrollLineRow = {
  id: string;
  staffId: string;
  staffName: string;
  baseSalary: number;
  allowances: number;
  deductions: number;
  advancesRecovered: number;
  bonuses: number;
  netPay: number;
  paymentStatus: string;
  paymentDate: string | null;
  paymentMethod: string | null;
  transactionRef: string | null;
  remarks: string | null;
};

export function serializePayrollLine(l: {
  id: string;
  staffId: string;
  staffName: string;
  baseSalary: number;
  allowances: number;
  deductions: number;
  advancesRecovered: number;
  bonuses: number;
  netPay: number;
  paymentStatus: string;
  paymentDate: Date | null;
  paymentMethod: string | null;
  transactionRef: string | null;
  remarks: string | null;
}): PayrollLineRow {
  return {
    id: l.id,
    staffId: l.staffId,
    staffName: l.staffName,
    baseSalary: l.baseSalary,
    allowances: l.allowances,
    deductions: l.deductions,
    advancesRecovered: l.advancesRecovered,
    bonuses: l.bonuses,
    netPay: l.netPay,
    paymentStatus: l.paymentStatus,
    paymentDate: l.paymentDate?.toISOString() ?? null,
    paymentMethod: l.paymentMethod,
    transactionRef: l.transactionRef,
    remarks: l.remarks,
  };
}

export type PayrollPeriodRow = {
  id: string;
  label: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  notes: string | null;
  createdByName: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  lineCount: number;
  totalNetPay: number;
  paidTotal: number;
  lines?: PayrollLineRow[];
};

/** Serialize a payroll period with computed aggregates; lines optional. */
export function serializePayrollPeriod(
  p: {
    id: string;
    label: string;
    periodStart: Date;
    periodEnd: Date;
    status: string;
    notes: string | null;
    createdByName: string | null;
    approvedByName: string | null;
    approvedAt: Date | null;
  },
  stats: { lineCount: number; totalNetPay: number; paidTotal: number },
  lines?: Array<{
    id: string;
    staffId: string;
    staffName: string;
    baseSalary: number;
    allowances: number;
    deductions: number;
    advancesRecovered: number;
    bonuses: number;
    netPay: number;
    paymentStatus: string;
    paymentDate: Date | null;
    paymentMethod: string | null;
    transactionRef: string | null;
    remarks: string | null;
  }>
): PayrollPeriodRow {
  return {
    id: p.id,
    label: p.label,
    periodStart: p.periodStart.toISOString(),
    periodEnd: p.periodEnd.toISOString(),
    status: p.status,
    notes: p.notes,
    createdByName: p.createdByName,
    approvedByName: p.approvedByName,
    approvedAt: p.approvedAt?.toISOString() ?? null,
    lineCount: stats.lineCount,
    totalNetPay: stats.totalNetPay,
    paidTotal: stats.paidTotal,
    ...(lines ? { lines: lines.map(serializePayrollLine) } : {}),
  };
}

export type SupplierRow = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  email: string | null;
  materials: string | null;
  notes: string | null;
  isActive: boolean;
  purchaseCount: number;
  totalPurchases: number;
};

export function serializeSupplier(
  s: {
    id: string;
    name: string;
    phone: string | null;
    address: string | null;
    email: string | null;
    materials: string | null;
    notes: string | null;
    isActive: boolean;
  },
  purchaseCount: number,
  totalPurchases: number
): SupplierRow {
  return {
    id: s.id,
    name: s.name,
    phone: s.phone,
    address: s.address,
    email: s.email,
    materials: s.materials,
    notes: s.notes,
    isActive: s.isActive,
    purchaseCount,
    totalPurchases,
  };
}

export type PurchaseItemRow = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type PurchaseRow = {
  id: string;
  reference: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string;
  description: string;
  totalCost: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMethod: string | null;
  orderId: string | null;
  orderNumber: string | null;
  hasReceipt: boolean;
  receiptName: string | null;
  recordedByName: string | null;
  items?: PurchaseItemRow[];
};

export function serializePurchase(p: {
  id: string;
  reference: string;
  supplierId: string;
  purchaseDate: Date;
  description: string;
  totalCost: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMethod: string | null;
  orderId: string | null;
  receiptData: string | null;
  receiptName: string | null;
  recordedByName: string | null;
  supplier: { name: string };
  order: { orderNumber: string } | null;
  items?: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}): PurchaseRow {
  return {
    id: p.id,
    reference: p.reference,
    supplierId: p.supplierId,
    supplierName: p.supplier.name,
    purchaseDate: p.purchaseDate.toISOString(),
    description: p.description,
    totalCost: p.totalCost,
    paidAmount: p.paidAmount,
    paymentStatus: p.paymentStatus,
    paymentMethod: p.paymentMethod,
    orderId: p.orderId,
    orderNumber: p.order?.orderNumber ?? null,
    hasReceipt: !!p.receiptData,
    receiptName: p.receiptName,
    recordedByName: p.recordedByName,
    ...(p.items ? { items: p.items } : {}),
  };
}

/** Derive purchase payment status from paid vs total (money ints). */
export function derivePurchasePaymentStatus(paidAmount: number, totalCost: number): string {
  if (paidAmount <= 0) return "UNPAID";
  if (paidAmount < totalCost) return "PARTIALLY_PAID";
  return "PAID";
}

export type IncentivePaymentRow = {
  id: string;
  incentiveRecordId: string;
  staffId: string;
  staffName: string;
  period: string;
  amount: number;
  approvedAt: string;
  approvedByName: string | null;
  paymentStatus: string;
  paymentDate: string | null;
  paymentMethod: string | null;
};

export function serializeIncentivePayment(p: {
  id: string;
  incentiveRecordId: string;
  staffId: string;
  staffName: string;
  period: string;
  amount: number;
  approvedAt: Date;
  approvedByName: string | null;
  paymentStatus: string;
  paymentDate: Date | null;
  paymentMethod: string | null;
}): IncentivePaymentRow {
  return {
    id: p.id,
    incentiveRecordId: p.incentiveRecordId,
    staffId: p.staffId,
    staffName: p.staffName,
    period: p.period,
    amount: p.amount,
    approvedAt: p.approvedAt.toISOString(),
    approvedByName: p.approvedByName,
    paymentStatus: p.paymentStatus,
    paymentDate: p.paymentDate?.toISOString() ?? null,
    paymentMethod: p.paymentMethod,
  };
}

// touch-marker

// OSSZ ATELIER — client-side types mirroring API payloads.

import type { Permission, Role } from "@/lib/permissions";
import type { SessionUser } from "@/lib/atelier/constants";

export type { SessionUser, Permission, Role };

// --- Tasks -------------------------------------------------------------------

export type TaskSummary = {
  id: string;
  code: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  garmentPiece: string;
  category: string;
  quantity: number;
  instructions: string | null;
  status: string;
  progress: number;
  priority: string;
  deadline: string | null;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  deliveredAt: string | null;
  cancelReason: string | null;
  blockedReason: string | null;
  overdue: boolean;
};

export type StageInfo = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  weight: number;
  state: string;
};

export type AssignmentRecord = {
  id: string;
  staffId: string;
  staffName: string;
  assignedByName: string;
  type: string;
  note: string | null;
  createdAt: string;
};

export type StatusChangeRecord = {
  id: string;
  fromStatus: string;
  toStatus: string;
  reason: string | null;
  userName: string;
  createdAt: string;
};

export type StageUpdateRecord = {
  id: string;
  stageName: string;
  previousState: string;
  newState: string;
  comment: string | null;
  userName: string;
  createdAt: string;
};

export type ProgressHistoryRecord = {
  id: string;
  previousProgress: number;
  newProgress: number;
  source: string;
  note: string | null;
  userName: string;
  createdAt: string;
};

export type InspectionRecord = {
  id: string;
  decision: string;
  comments: string | null;
  inspectorName: string;
  createdAt: string;
};

export type TaskCommentRecord = {
  id: string;
  message: string;
  isIssue: boolean;
  userName: string;
  createdAt: string;
};

export type TaskDetail = {
  task: TaskSummary;
  stages: StageInfo[];
  assignments: AssignmentRecord[];
  statusChanges: StatusChangeRecord[];
  stageUpdates: StageUpdateRecord[];
  progressHistory: ProgressHistoryRecord[];
  inspections: InspectionRecord[];
  comments: TaskCommentRecord[];
};

export type TaskListResponse = {
  tasks: TaskSummary[];
  total: number;
  page: number;
  pageSize: number;
};

// --- Customers & orders --------------------------------------------------------

export type Customer = {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
  orderCount?: number;
};

export type OrderSummary = {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  orderDate: string;
  expectedDeliveryDate: string | null;
  description: string;
  garmentCategory: string;
  numberOfPieces: number;
  instructions: string | null;
  priority: string;
  notes: string | null;
  totalValue: number | null;
  isDraft: boolean;
  createdAt: string;
  taskCount: number;
  completedTaskCount: number;
  avgProgress: number;
};

// --- Users ---------------------------------------------------------------------

export type UserRecord = {
  id: string;
  code: string | null;
  name: string;
  email: string;
  phone: string | null;
  jobTitle: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
  activeTaskCount?: number;
};

// --- Notifications ---------------------------------------------------------------

export type NotificationRecord = {
  id: string;
  type: string;
  title: string;
  message: string | null;
  taskId: string | null;
  orderId: string | null;
  isRead: boolean;
  createdAt: string;
};

// --- Dashboard --------------------------------------------------------------------

export type ManagerDashboard = {
  role: "MANAGEMENT" | "ADMIN";
  stats: {
    totalOrders: number;
    activeTasks: number;
    unassigned: number;
    ongoing: number;
    awaitingInspection: number;
    approved: number;
    readyForPickup: number;
    delivered: number;
    blocked: number;
    overdue: number;
  };
  overdueTasks: TaskSummary[];
  dueSoon: TaskSummary[];
  staffWorkload: Array<{ staffId: string; staffName: string; activeTasks: number; overdue: number; awaitingInspection: number }>;
  recentActivity: Array<{ id: string; userName: string | null; action: string; entityType: string | null; entityId: string | null; createdAt: string }>;
};

export type StaffDashboard = {
  role: "STAFF";
  stats: {
    myActive: number;
    myAwaiting: number;
    myCompletedThisMonth: number;
    myOverdue: number;
  };
  myTasks: TaskSummary[];
  upcomingDeadlines: TaskSummary[];
  recentNotifications: NotificationRecord[];
};

// --- Stages config -------------------------------------------------------------------

export type StageConfig = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  weight: number;
  appliesTo: string;
  isActive: boolean;
};

// --- Performance ----------------------------------------------------------------------

export type PerformanceWeights = {
  productivityWeight: number;
  timelyWeight: number;
  qualityWeight: number;
  reliabilityWeight: number;
  managementWeight: number;
  pieceTarget: number;
};

export type StaffPerformanceRow = {
  staffId: string;
  staffName: string;
  staffEmail: string;
  isActive: boolean;
  metrics: {
    tasksAssigned: number;
    tasksCompleted: number;
    piecesCompleted: number;
    onTimeCompletions: number;
    overdueTasks: number;
    avgCompletionHours: number | null;
    qualityApprovalRate: number;
    correctionsReturned: number;
    blockedTasks: number;
  };
  scores: {
    productivity: number;
    timeliness: number;
    quality: number;
    reliability: number;
    management: number;
  };
  overall: number;
  managementAssessed: boolean;
};

export type PerformanceResponse = {
  range: { type: string; value: string; label: string; months: number };
  staff: StaffPerformanceRow[];
};

// --- Incentives --------------------------------------------------------------------------

export type IncentiveSchemeRecord = {
  id: string;
  name: string;
  periodType: string;
  minScore: number | null;
  amount: number | null;
  description: string | null;
  isActive: boolean;
  createdByName: string | null;
};

export type IncentiveRecordRow = {
  id: string;
  schemeId: string;
  schemeName: string;
  staffId: string;
  staffName: string;
  period: string;
  performanceScore: number;
  eligible: boolean;
  proposedAmount: number;
  approvedAmount: number | null;
  status: string;
  approvedByName: string | null;
  approvalComments: string | null;
  managementComments: string | null;
  paymentStatus: string;
  paymentDate: string | null;
};

// --- Audit ---------------------------------------------------------------------------------

export type AuditRecord = {
  id: string;
  userName: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  details: string | null;
  createdAt: string;
};

// --- Unified order creation & order detail -------------------------------------

export type OrderPieceInput = {
  garmentPiece: string;
  category?: string;
  quantity?: number;
  instructions?: string | null;
  deadline?: string | null;
  priority?: string;
  assignedStaffId?: string | null;
};

export type CreateOrderPayload = {
  orderNumber: string;
  customerId?: string;
  newCustomer?: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
  };
  orderDate: string;
  expectedDeliveryDate?: string | null;
  description: string;
  garmentCategory: string;
  numberOfPieces?: number;
  totalValue?: number | null;
  instructions?: string;
  notes?: string;
  priority?: string;
  draft?: boolean;
  pieces?: OrderPieceInput[];
};

export type OrderDetailPayment = {
  id: string;
  reference: string;
  amount: number;
  paymentDate: string;
  method: string;
  transactionRef: string | null;
  notes: string | null;
  recordedByName: string | null;
  outstandingAfter: number | null;
};

export type OrderActivityEvent = {
  id: string;
  kind: "ASSIGNMENT" | "STATUS" | "COMMENT" | "PAYMENT" | "LABOUR" | "CREATION";
  label: string;
  userName: string;
  detail: string;
  createdAt: string;
};

export type OrderLabourAllocationRow = {
  id: string;
  amount: number;
  note: string | null;
  date: string;
  allocatedByName: string | null;
};

export type OrderDetail = {
  order: OrderSummary & {
    totalValue: number | null;
    isDraft: boolean;
    customerEmail: string | null;
    customerAddress: string | null;
    customerNotes: string | null;
  };
  tasks: TaskSummary[];
  payments: OrderDetailPayment[];
  financials: OrderFinancials;
  activity: OrderActivityEvent[];
  labourAllocations: OrderLabourAllocationRow[];
};

// --- Accounting ------------------------------------------------------------------

export type OrderFinancials = {
  orderValue: number | null;
  paymentsReceived: number;
  outstanding: number | null;
  paymentCount: number;
  materialCosts: number;
  transportCosts: number;
  otherExpenses: number;
  purchaseCosts: number;
  labourAllocated: number;
  totalProductionCost: number;
  grossContribution: number | null;
  costsAreEstimates: { materials: boolean; labour: boolean };
};

export type PaymentRow = {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  orderValue: number | null;
  amount: number;
  outstandingAfter: number | null;
  paymentDate: string;
  method: string;
  transactionRef: string | null;
  notes: string | null;
  recordedByName: string | null;
  createdAt: string;
};

export type ExpenseCategoryRow = {
  id: string;
  code: string | null;
  name: string;
  group: string;
  description: string | null;
  isActive: boolean;
  expenseCount: number;
};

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

export type AdvanceRecoveryRow = {
  id: string;
  amount: number;
  date: string;
  source: string;
  note: string | null;
  recordedByName: string | null;
};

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
  recoveries?: AdvanceRecoveryRow[];
};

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

export type FinancialDashboard = {
  range: { from: string; to: string; preset: string };
  cards: {
    totalRevenue: number;
    paymentsReceived: number;
    outstandingBalances: number;
    totalExpenses: number;
    pendingExpenses: number;
    totalSalaries: number;
    salariesOutstanding: number;
    advancesOutstanding: number;
    incentivesPayable: number;
    netOperatingResult: number;
    currentMonthRevenue: number;
    currentMonthExpenses: number;
  };
  series: Array<{ label: string; revenue: number; payments: number; expenses: number }>;
  categoryBreakdown: Array<{ name: string; group: string; amount: number }>;
  monthly: Array<{ label: string; revenue: number; payments: number; expenses: number }>;
};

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

export type ReportColumn = {
  key: string;
  labelKey: string; // i18n key resolved client-side
  align?: "left" | "right";
};

export type ReportResult = {
  type: string;
  from: string | null;
  to: string | null;
  columns: ReportColumn[];
  rows: Array<Record<string, string | number | null>>;
  totals: Record<string, number | null>;
};

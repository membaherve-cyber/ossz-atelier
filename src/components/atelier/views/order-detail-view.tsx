"use client";

// OSSZ ATELIER — order detail view: header, production tasks (assignment),
// payments & financials, labour allocation, activity timeline, edit/add-piece
// dialogs and draft finalization.

import { useCallback, useEffect, useState } from "react";
import { api, ApiClientError } from "../client";
import { can, useAppStore } from "../store";
import { useI18n } from "../i18n/use-i18n";
import { categoryLabel, payMethodLabel, priorityLabel } from "../i18n/core";
import type { OrderDetail, TaskSummary, UserRecord } from "../types";
import { CardRise, ListItemIn } from "../motion-bits";
import {
  CategoryBadge,
  DueDate,
  EmptyState,
  PageHeader,
  PriorityBadge,
  ProgressCell,
  StatusBadge,
} from "../ui-bits";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PAYMENT_METHODS,
  PRIORITIES,
  TASK_CATEGORIES,
} from "@/lib/atelier/constants";
import { formatFCFA, formatDate, timeAgo } from "@/lib/format";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Banknote,
  CheckCircle2,
  ClipboardList,
  FileStack,
  Hammer,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
} from "lucide-react";

const NONE = "none"; // sentinel for unassigned staff selects

const ACTIVITY_ICONS: Record<string, typeof UserPlus> = {
  ASSIGNMENT: UserPlus,
  STATUS: ArrowRightLeft,
  COMMENT: MessageSquare,
  PAYMENT: Banknote,
  LABOUR: Hammer,
  CREATION: Sparkles,
};

type EditForm = {
  description: string;
  orderDate: string;
  expectedDeliveryDate: string;
  priority: string;
  totalValue: string;
  instructions: string;
  notes: string;
};

type PieceForm = {
  garmentPiece: string;
  category: string;
  quantity: string;
  deadline: string;
  priority: string;
  instructions: string;
  assignedStaffId: string;
};

type PayForm = {
  amount: string;
  paymentDate: string;
  method: string;
  transactionRef: string;
  notes: string;
};

const EMPTY_PIECE: PieceForm = {
  garmentPiece: "",
  category: "FULL",
  quantity: "1",
  deadline: "",
  priority: "NORMAL",
  instructions: "",
  assignedStaffId: NONE,
};

const EMPTY_PAY: PayForm = {
  amount: "",
  paymentDate: "",
  method: "CASH",
  transactionRef: "",
  notes: "",
};

function toInputDate(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

function isPast(iso: string | null): boolean {
  return !!iso && new Date(iso).getTime() < Date.now();
}

export function OrderDetailView() {
  const user = useAppStore((s) => s.user);
  const viewParams = useAppStore((s) => s.viewParams);
  const navigate = useAppStore((s) => s.navigate);
  const openTask = useAppStore((s) => s.openTask);
  const { toast } = useToast();
  const { t, lang } = useI18n();

  const orderId = viewParams.orderId;
  const canView = can(user, "orders.view");
  const canEdit = can(user, "orders.manage");
  const canAssign = can(user, "production.assign");
  const canAccounting = can(user, "accounting.view");
  const canAddPiece = can(user, "production.create.tasks");

  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [staff, setStaff] = useState<UserRecord[]>([]);

  // ---- assign / reassign dialog ----
  const [assignTask, setAssignTask] = useState<TaskSummary | null>(null);
  const [assignStaffId, setAssignStaffId] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);

  // ---- edit order dialog ----
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // ---- add piece dialog ----
  const [pieceOpen, setPieceOpen] = useState(false);
  const [pieceForm, setPieceForm] = useState<PieceForm>(EMPTY_PIECE);
  const [pieceError, setPieceError] = useState<string | null>(null);
  const [addingPiece, setAddingPiece] = useState(false);

  // ---- payment dialog ----
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState<PayForm>(EMPTY_PAY);
  const [payError, setPayError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  // ---- labour allocation ----
  const [labourAmount, setLabourAmount] = useState("");
  const [labourNote, setLabourNote] = useState("");
  const [labourError, setLabourError] = useState<string | null>(null);
  const [allocating, setAllocating] = useState(false);
  const [deletingLabour, setDeletingLabour] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await api.get<OrderDetail>(`/api/atelier/orders/${orderId}`);
      setDetail(res);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("od.loadFailed"));
    }
  }, [orderId, t]);

  useEffect(() => {
    (async () => {
      await refresh();
    })();
  }, [refresh]);

  useEffect(() => {
    if (!canAssign) return;
    api
      .get<{ users: UserRecord[] }>("/api/atelier/users?role=STAFF")
      .then((res) => setStaff((res.users ?? []).filter((u) => u.isActive)))
      .catch(() => {
        // staff options stay empty; assignment dialog remains usable later
      });
  }, [canAssign]);

  // ---------------------------------------------------------------- helpers

  const order = detail?.order;
  const tasks = detail?.tasks ?? [];
  const finalizeReady =
    !!order && order.isDraft && tasks.length > 0 && tasks.every((task) => !!task.assignedStaffId);

  function apiMessage(e: unknown, fallback: string): string {
    if (e instanceof ApiClientError) return e.message;
    return e instanceof Error ? e.message : fallback;
  }

  // ---------------------------------------------------------------- assign

  function openAssign(task: TaskSummary) {
    setAssignTask(task);
    setAssignStaffId("");
    setAssignNote("");
    setAssignError(null);
  }

  async function submitAssign() {
    if (!assignTask) return;
    if (!assignStaffId) {
      setAssignError(t("od.errStaffRequired"));
      return;
    }
    setAssigning(true);
    setAssignError(null);
    try {
      await api.patch(`/api/atelier/tasks/${assignTask.id}`, {
        action: "ASSIGN",
        staffId: assignStaffId,
        ...(assignNote.trim() ? { note: assignNote.trim() } : {}),
      });
      toast({ title: t("od.assignToast"), description: assignTask.garmentPiece });
      setAssignTask(null);
      await refresh();
    } catch (e) {
      setAssignError(apiMessage(e, t("od.assignFailed")));
    } finally {
      setAssigning(false);
    }
  }

  // ---------------------------------------------------------------- edit order

  function openEdit() {
    if (!order) return;
    setEditForm({
      description: order.description,
      orderDate: toInputDate(order.orderDate),
      expectedDeliveryDate: toInputDate(order.expectedDeliveryDate),
      priority: order.priority,
      totalValue: order.totalValue != null ? String(order.totalValue) : "",
      instructions: order.instructions ?? "",
      notes: order.notes ?? "",
    });
    setEditError(null);
    setEditOpen(true);
  }

  async function submitEdit() {
    if (!order || !editForm) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await api.patch(`/api/atelier/orders/${order.id}`, {
        description: editForm.description.trim(),
        orderDate: new Date(`${editForm.orderDate}T00:00:00`).toISOString(),
        expectedDeliveryDate: editForm.expectedDeliveryDate
          ? new Date(`${editForm.expectedDeliveryDate}T00:00:00`).toISOString()
          : null,
        priority: editForm.priority,
        totalValue: editForm.totalValue.trim() !== "" ? Number.parseInt(editForm.totalValue, 10) : null,
        ...(editForm.instructions.trim() ? { instructions: editForm.instructions.trim() } : { instructions: null }),
        ...(editForm.notes.trim() ? { notes: editForm.notes.trim() } : { notes: null }),
      });
      toast({ title: t("od.updatedToast"), description: order.orderNumber });
      setEditOpen(false);
      await refresh();
    } catch (e) {
      setEditError(apiMessage(e, t("od.updateFailed")));
    } finally {
      setSavingEdit(false);
    }
  }

  // ---------------------------------------------------------------- add piece

  function openAddPiece() {
    setPieceForm({ ...EMPTY_PIECE, priority: order?.priority ?? "NORMAL" });
    setPieceError(null);
    setPieceOpen(true);
  }

  async function submitAddPiece() {
    if (!order) return;
    if (!pieceForm.garmentPiece.trim()) {
      setPieceError(t("od.errPieceName"));
      return;
    }
    const qty = Number.parseInt(pieceForm.quantity, 10);
    if (!Number.isFinite(qty) || qty < 1 || qty > 500) {
      setPieceError(t("od.errPieceQty"));
      return;
    }
    setAddingPiece(true);
    setPieceError(null);
    try {
      await api.post("/api/atelier/tasks", {
        orderId: order.id,
        tasks: [
          {
            garmentPiece: pieceForm.garmentPiece.trim(),
            category: pieceForm.category,
            quantity: qty,
            ...(pieceForm.instructions.trim() ? { instructions: pieceForm.instructions.trim() } : {}),
            ...(pieceForm.deadline
              ? { deadline: new Date(`${pieceForm.deadline}T00:00:00`).toISOString() }
              : {}),
            priority: pieceForm.priority,
            ...(pieceForm.assignedStaffId !== NONE ? { assignedStaffId: pieceForm.assignedStaffId } : {}),
          },
        ],
      });
      toast({ title: t("od.addPieceToast"), description: pieceForm.garmentPiece.trim() });
      setPieceOpen(false);
      await refresh();
    } catch (e) {
      setPieceError(apiMessage(e, t("od.addPieceFailed")));
    } finally {
      setAddingPiece(false);
    }
  }

  // ---------------------------------------------------------------- payment

  function openPayment() {
    setPayForm({ ...EMPTY_PAY, paymentDate: new Date().toISOString().slice(0, 10) });
    setPayError(null);
    setPayOpen(true);
  }

  async function submitPayment() {
    if (!order) return;
    const amount = Number.parseInt(payForm.amount, 10);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPayError(t("od.errPayAmount"));
      return;
    }
    if (!payForm.paymentDate) {
      setPayError(t("od.errPayDate"));
      return;
    }
    setRecording(true);
    setPayError(null);
    try {
      await api.post("/api/atelier/accounting/payments", {
        orderId: order.id,
        amount,
        paymentDate: new Date(`${payForm.paymentDate}T00:00:00`).toISOString(),
        method: payForm.method,
        ...(payForm.transactionRef.trim() ? { transactionRef: payForm.transactionRef.trim() } : {}),
        ...(payForm.notes.trim() ? { notes: payForm.notes.trim() } : {}),
      });
      toast({ title: t("od.payToast"), description: formatFCFA(amount) });
      setPayOpen(false);
      await refresh();
    } catch (e) {
      // 409/400 carry an actionable server message — surface it inline.
      setPayError(apiMessage(e, t("od.payFailed")));
    } finally {
      setRecording(false);
    }
  }

  // ---------------------------------------------------------------- labour

  async function submitLabour() {
    if (!order) return;
    const amount = Number.parseInt(labourAmount, 10);
    if (!Number.isFinite(amount) || amount <= 0) {
      setLabourError(t("od.errLabourAmount"));
      return;
    }
    setAllocating(true);
    setLabourError(null);
    try {
      await api.post("/api/atelier/accounting/order-costs", {
        orderId: order.id,
        amount,
        ...(labourNote.trim() ? { note: labourNote.trim() } : {}),
      });
      toast({ title: t("od.labourToast"), description: formatFCFA(amount) });
      setLabourAmount("");
      setLabourNote("");
      await refresh();
    } catch (e) {
      setLabourError(apiMessage(e, t("od.labourFailed")));
    } finally {
      setAllocating(false);
    }
  }

  async function deleteLabour(id: string) {
    setDeletingLabour(id);
    try {
      await api.del(`/api/atelier/accounting/order-costs?id=${id}`);
      toast({ title: t("od.labourDeleteToast") });
      await refresh();
    } catch (e) {
      toast({
        title: t("od.labourDeleteFailed"),
        description: apiMessage(e, t("od.labourDeleteFailed")),
        variant: "destructive",
      });
    } finally {
      setDeletingLabour(null);
    }
  }

  // ---------------------------------------------------------------- finalize

  async function finalizeDraft() {
    if (!order) return;
    try {
      await api.patch(`/api/atelier/orders/${order.id}`, { action: "finalizeDraft" });
      toast({ title: t("od.finalizeToast"), description: order.orderNumber });
      await refresh();
    } catch (e) {
      toast({
        title: t("od.finalizeFailed"),
        description: apiMessage(e, t("od.finalizeFailed")),
        variant: "destructive",
      });
    }
  }

  // ---------------------------------------------------------------- guards

  if (!orderId || !canView) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title={t("od.notFound")}
        description={orderId ? undefined : t("od.notFound")}
        action={
          <Button variant="outline" size="sm" onClick={() => navigate("orders")}>
            <ArrowLeft className="size-4" />
            {t("od.back")}
          </Button>
        }
      />
    );
  }

  // ---------------------------------------------------------------- render

  if (error) {
    return (
      <div>
        <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={() => navigate("orders")}>
          <ArrowLeft className="size-4" />
          {t("od.back")}
        </Button>
        <EmptyState
          icon={AlertTriangle}
          title={t("od.loadFailed")}
          description={error}
          action={
            <Button variant="outline" size="sm" onClick={refresh}>
              {t("common.tryAgain")}
            </Button>
          }
        />
      </div>
    );
  }

  if (!detail || !order) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const financials = detail.financials;

  return (
    <div>
      <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={() => navigate("orders")}>
        <ArrowLeft className="size-4" />
        {t("od.back")}
      </Button>

      <PageHeader
        title={order.orderNumber}
        description={order.customerName}
      >
        {finalizeReady && (
          <Button onClick={finalizeDraft}>
            <CheckCircle2 className="size-4 mr-1.5" />
            {t("od.finalize")}
          </Button>
        )}
        {canAddPiece && (
          <Button variant="outline" onClick={openAddPiece}>
            <Plus className="size-4 mr-1.5" />
            {t("od.addPiece")}
          </Button>
        )}
        {canEdit && (
          <Button variant="outline" onClick={openEdit}>
            <Pencil className="size-4 mr-1.5" />
            {t("common.edit")}
          </Button>
        )}
      </PageHeader>

      <div className="space-y-4 pb-2">
        {/* ============================ header card ============================ */}
        <CardRise index={0}>
          <Card className="shadow-sm">
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {order.isDraft && <Badge className="bg-amber-100 text-amber-800 border-amber-300 border">{t("od.draft")}</Badge>}
                <PriorityBadge priority={order.priority} />
                <Badge variant="outline" className="whitespace-nowrap">
                  {t("od.pieces")}: <span className="tabular-nums ml-1">{order.numberOfPieces}</span>
                </Badge>
                <Badge variant="secondary" className="whitespace-nowrap">
                  {t("od.value")}: <span className="tabular-nums ml-1">{formatFCFA(order.totalValue)}</span>
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">{t("od.orderDate")}</p>
                  <p className="text-sm font-medium mt-0.5">{formatDate(order.orderDate)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">{t("od.delivery")}</p>
                  <div className="mt-0.5">
                    <DueDate deadline={order.expectedDeliveryDate} overdue={isPast(order.expectedDeliveryDate)} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">{t("od.category")}</p>
                  <p className="text-sm font-medium mt-0.5 truncate">{order.garmentCategory}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">{t("od.customer")}</p>
                  <p className="text-sm font-medium mt-0.5 truncate">{order.customerName}</p>
                  <p className="text-xs text-muted-foreground truncate">{order.customerPhone}</p>
                </div>
              </div>

              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">{t("od.contact")}</p>
                  <p className="mt-0.5 truncate">{order.customerEmail ?? "—"}</p>
                  <p className="truncate text-muted-foreground">{order.customerAddress ?? "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">{t("od.description")}</p>
                  <p className="mt-0.5">{order.description}</p>
                </div>
              </div>

              {order.customerNotes && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{t("od.notes")}</p>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{order.customerNotes}</p>
                </div>
              )}
              {order.instructions && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{t("od.instructions")}</p>
                  <p className="text-sm whitespace-pre-line">{order.instructions}</p>
                </div>
              )}
              {order.notes && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{t("oc.fieldNotes")}</p>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{order.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </CardRise>

        {/* ============================ production tasks ============================ */}
        <CardRise index={1}>
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardList className="size-4 text-primary" aria-hidden />
                  {t("od.tasksTitle")}
                </CardTitle>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {t("od.tasksSummary", {
                    done: order.completedTaskCount,
                    total: order.taskCount,
                    progress: order.avgProgress,
                  })}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {tasks.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title={t("od.noTasksTitle")}
                  description={t("od.noTasksDesc")}
                />
              ) : (
                <div className="space-y-3">
                  {tasks.map((task, i) => {
                    const unassigned = !task.assignedStaffId;
                    return (
                      <ListItemIn key={task.id} index={i}>
                        <div
                          className={`rounded-lg border p-4 ${
                            unassigned ? "border-dashed border-amber-400 bg-amber-50/50" : ""
                          }`}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold truncate">{task.garmentPiece}</p>
                                <span className="text-xs text-muted-foreground whitespace-nowrap">· {task.code}</span>
                                <CategoryBadge category={task.category} />
                                <Badge variant="outline" className="tabular-nums whitespace-nowrap">
                                  {t("od.quantity", { count: task.quantity })}
                                </Badge>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge status={task.status} />
                                <PriorityBadge priority={task.priority} />
                                <DueDate deadline={task.deadline} overdue={task.overdue} />
                              </div>
                              <p className="text-sm text-muted-foreground truncate">
                                {unassigned ? (
                                  <span className="font-medium text-amber-800">{t("od.unassigned")}</span>
                                ) : (
                                  task.assignedStaffName
                                )}
                              </p>
                              {task.instructions && (
                                <p className="text-xs text-muted-foreground line-clamp-2">{task.instructions}</p>
                              )}
                            </div>
                            <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end sm:w-44">
                              <ProgressCell value={task.progress} status={task.status} className="w-full" />
                              <div className="flex gap-2">
                                {unassigned && canAssign && (
                                  <Button size="sm" className="min-h-11 flex-1" onClick={() => openAssign(task)}>
                                    <UserPlus className="size-4" />
                                    {t("od.assign")}
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant={unassigned && canAssign ? "outline" : "default"}
                                  className="min-h-11"
                                  onClick={() => openTask(task.id)}
                                >
                                  {t("od.openTask")}
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </ListItemIn>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </CardRise>

        {/* ============================ payments & financials ============================ */}
        {canAccounting && (
          <CardRise index={2}>
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Banknote className="size-4 text-primary" aria-hidden />
                    {t("od.payTitle")}
                  </CardTitle>
                  <Button size="sm" variant="outline" className="min-h-11" onClick={openPayment}>
                    <Plus className="size-4" />
                    {t("od.recordPayment")}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {order.totalValue == null && (
                  <p className="text-xs text-muted-foreground rounded-lg border bg-muted/30 p-3">
                    {t("od.finNoValue")}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {(
                    [
                      ["od.finOrderValue", financials.orderValue],
                      ["od.finPaid", financials.paymentsReceived],
                      ["od.finOutstanding", financials.outstanding],
                      ["od.finMaterial", financials.materialCosts],
                      ["od.finTransport", financials.transportCosts],
                      ["od.finOther", financials.otherExpenses],
                      ["od.finLabour", financials.labourAllocated],
                      ["od.finTotalCost", financials.totalProductionCost],
                      ["od.finGross", financials.grossContribution],
                    ] as Array<[string, number | null]>
                  ).map(([key, value]) => {
                    const isGross = key === "od.finGross";
                    const grossTone =
                      isGross && value != null
                        ? value > 0
                          ? "text-emerald-700"
                          : value < 0
                            ? "text-red-700"
                            : ""
                        : "";
                    return (
                      <div key={key} className="rounded-lg border bg-muted/20 p-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide truncate">{t(key)}</p>
                        <p className={`text-sm font-semibold mt-0.5 tabular-nums ${grossTone}`}>
                          {formatFCFA(value)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <Separator />

                {/* payments list */}
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                    {t("od.paymentsList")}
                  </p>
                  {detail.payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("od.noPayments")}</p>
                  ) : (
                    <div className="max-h-72 overflow-y-auto pr-1 rounded-lg border divide-y">
                      {detail.payments.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {p.reference}
                              <span className="text-muted-foreground font-normal"> · {payMethodLabel(p.method, lang)}</span>
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {formatDate(p.paymentDate)} · {p.recordedByName ?? "—"}
                              {p.outstandingAfter != null
                                ? ` · ${t("od.outstandingAfter", { amount: formatFCFA(p.outstandingAfter) })}`
                                : ""}
                            </p>
                          </div>
                          <p className="text-sm font-semibold tabular-nums whitespace-nowrap">
                            {formatFCFA(p.amount)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Separator />

                {/* labour allocation */}
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Hammer className="size-4 text-muted-foreground" aria-hidden />
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t("od.labourTitle")}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground mb-2">{t("od.labourHint")}</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="grid flex-1 gap-1.5">
                      <Label htmlFor="labour-amount">{t("od.labourAmount")}</Label>
                      <Input
                        id="labour-amount"
                        type="number"
                        min={1}
                        step={1}
                        className="min-h-11"
                        value={labourAmount}
                        onChange={(e) => setLabourAmount(e.target.value)}
                      />
                    </div>
                    <div className="grid flex-[2] gap-1.5">
                      <Label htmlFor="labour-note">{t("od.labourNote")}</Label>
                      <Input
                        id="labour-note"
                        className="min-h-11"
                        value={labourNote}
                        onChange={(e) => setLabourNote(e.target.value)}
                        maxLength={200}
                      />
                    </div>
                    <div className="flex items-end">
                      <Button className="min-h-11 w-full sm:w-auto" onClick={submitLabour} disabled={allocating}>
                        {allocating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                        {t("od.labourAdd")}
                      </Button>
                    </div>
                  </div>
                  {labourError && (
                    <p role="alert" className="text-sm font-medium text-red-700 mt-1">
                      {labourError}
                    </p>
                  )}

                  {detail.labourAllocations.length > 0 && (
                    <div className="mt-3 max-h-60 overflow-y-auto pr-1 rounded-lg border divide-y">
                      {detail.labourAllocations.map((l) => (
                        <div key={l.id} className="flex items-center justify-between gap-2 px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold tabular-nums">{formatFCFA(l.amount)}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {formatDate(l.date)} · {l.allocatedByName ?? "—"}
                              {l.note ? ` · ${l.note}` : ""}
                            </p>
                          </div>
                          {canAccounting && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-11 text-muted-foreground hover:text-destructive"
                              onClick={() => deleteLabour(l.id)}
                              disabled={deletingLabour === l.id}
                              aria-label={t("od.labourDelete", { id: l.id.slice(-6) })}
                            >
                              {deletingLabour === l.id ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Trash2 className="size-4" />
                              )}
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {detail.labourAllocations.length === 0 && (
                    <p className="text-sm text-muted-foreground mt-2">{t("od.noLabour")}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </CardRise>
        )}

        {/* ============================ activity timeline ============================ */}
        <CardRise index={canAccounting ? 3 : 2}>
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="size-4 text-primary" aria-hidden />
                {t("od.activityTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {detail.activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("od.activityEmpty")}</p>
              ) : (
                <ol className="max-h-96 overflow-y-auto pr-2 space-y-3">
                  {detail.activity.map((event) => {
                    const Icon = ACTIVITY_ICONS[event.kind] ?? Sparkles;
                    return (
                      <li key={event.id} className="flex gap-3">
                        <div className="mt-0.5 shrink-0 rounded-full bg-muted p-2">
                          <Icon className="size-4 text-muted-foreground" aria-hidden />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{event.label}</p>
                          {event.detail && (
                            <p className="text-xs text-muted-foreground whitespace-pre-line break-words">
                              {event.detail}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {event.userName} · {timeAgo(event.createdAt)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>
        </CardRise>
      </div>

      {/* ============================ assign dialog ============================ */}
      <Dialog open={!!assignTask} onOpenChange={(open) => !open && setAssignTask(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("od.assignTitle", { piece: assignTask?.garmentPiece ?? "" })}</DialogTitle>
            <DialogDescription>{t("od.assignDesc")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="assign-staff">{t("od.assignSelect")}</Label>
              <Select value={assignStaffId} onValueChange={setAssignStaffId}>
                <SelectTrigger id="assign-staff" className="min-h-11">
                  <SelectValue placeholder={t("oc.selectCustomerPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                      {u.activeTaskCount != null
                        ? ` (${t("oc.activeCount", { count: u.activeTaskCount })})`
                        : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="assign-note">{t("od.assignNote")}</Label>
              <Input
                id="assign-note"
                value={assignNote}
                onChange={(e) => setAssignNote(e.target.value)}
                maxLength={200}
              />
            </div>
            {assignError && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {assignError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignTask(null)} disabled={assigning}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submitAssign} disabled={assigning}>
              {assigning && <Loader2 className="size-4 mr-1.5 animate-spin" />}
              {t("od.assignConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ============================ edit order dialog ============================ */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("od.editTitle", { number: order.orderNumber })}</DialogTitle>
            <DialogDescription>{t("od.editDesc")}</DialogDescription>
          </DialogHeader>
          {editForm && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="edit-desc">{t("oc.fieldDescription")}</Label>
                <Input
                  id="edit-desc"
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  maxLength={500}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="edit-category">{t("oc.fieldCategory")}</Label>
                <p className="text-sm rounded-lg border bg-muted/40 p-3">{order.garmentCategory}</p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="edit-order-date">{t("oc.fieldOrderDate")}</Label>
                <Input
                  id="edit-order-date"
                  type="date"
                  value={editForm.orderDate}
                  onChange={(e) => setEditForm({ ...editForm, orderDate: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="edit-delivery">{t("oc.fieldDelivery")}</Label>
                <Input
                  id="edit-delivery"
                  type="date"
                  value={editForm.expectedDeliveryDate}
                  onChange={(e) => setEditForm({ ...editForm, expectedDeliveryDate: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="edit-priority">{t("oc.fieldPriority")}</Label>
                <Select
                  value={editForm.priority}
                  onValueChange={(v) => setEditForm({ ...editForm, priority: v })}
                >
                  <SelectTrigger id="edit-priority" className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {priorityLabel(p, lang)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="edit-value">{t("oc.fieldTotalValue")}</Label>
                <Input
                  id="edit-value"
                  type="number"
                  min={0}
                  max={100000000}
                  step={1}
                  value={editForm.totalValue}
                  onChange={(e) => setEditForm({ ...editForm, totalValue: e.target.value })}
                  placeholder={t("oc.totalValuePlaceholder")}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="edit-instructions">{t("oc.fieldInstructions")}</Label>
                <Textarea
                  id="edit-instructions"
                  rows={3}
                  value={editForm.instructions}
                  onChange={(e) => setEditForm({ ...editForm, instructions: e.target.value })}
                  maxLength={4000}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="edit-notes">{t("oc.fieldNotes")}</Label>
                <Textarea
                  id="edit-notes"
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  maxLength={4000}
                />
              </div>
              {editError && (
                <p role="alert" className="sm:col-span-2 text-sm font-medium text-red-700">
                  {editError}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)} disabled={savingEdit}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submitEdit} disabled={savingEdit}>
              {savingEdit && <Loader2 className="size-4 mr-1.5 animate-spin" />}
              {t("common.saveChanges")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ============================ add piece dialog ============================ */}
      <Dialog open={pieceOpen} onOpenChange={setPieceOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("od.addPieceTitle")}</DialogTitle>
            <DialogDescription>{t("od.addPieceDesc")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="np-name">{t("oc.pieceName")}</Label>
              <Input
                id="np-name"
                placeholder={t("oc.pieceNamePlaceholder")}
                value={pieceForm.garmentPiece}
                onChange={(e) => setPieceForm({ ...pieceForm, garmentPiece: e.target.value })}
                maxLength={100}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("oc.pieceCategory")}</Label>
              <Select
                value={pieceForm.category}
                onValueChange={(v) => setPieceForm({ ...pieceForm, category: v })}
              >
                <SelectTrigger className="min-h-11 w-full" aria-label={t("oc.pieceCategory")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {categoryLabel(c, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="np-qty">{t("oc.pieceQuantity")}</Label>
              <Input
                id="np-qty"
                type="number"
                min={1}
                max={500}
                step={1}
                className="min-h-11"
                value={pieceForm.quantity}
                onChange={(e) => setPieceForm({ ...pieceForm, quantity: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="np-deadline">{t("oc.pieceDeadline")}</Label>
              <Input
                id="np-deadline"
                type="date"
                className="min-h-11"
                value={pieceForm.deadline}
                onChange={(e) => setPieceForm({ ...pieceForm, deadline: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("oc.piecePriority")}</Label>
              <Select
                value={pieceForm.priority}
                onValueChange={(v) => setPieceForm({ ...pieceForm, priority: v })}
              >
                <SelectTrigger className="min-h-11 w-full" aria-label={t("oc.piecePriority")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {priorityLabel(p, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label>{t("oc.pieceStaff")}</Label>
              <Select
                value={pieceForm.assignedStaffId}
                onValueChange={(v) => setPieceForm({ ...pieceForm, assignedStaffId: v })}
              >
                <SelectTrigger className="min-h-11 w-full" aria-label={t("oc.pieceStaff")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("oc.leaveUnassigned")}</SelectItem>
                  {staff.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="np-instr">{t("oc.pieceInstructions")}</Label>
              <Textarea
                id="np-instr"
                rows={2}
                value={pieceForm.instructions}
                onChange={(e) => setPieceForm({ ...pieceForm, instructions: e.target.value })}
                maxLength={2000}
              />
            </div>
            {pieceError && (
              <p role="alert" className="sm:col-span-2 text-sm font-medium text-red-700">
                {pieceError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPieceOpen(false)} disabled={addingPiece}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submitAddPiece} disabled={addingPiece}>
              {addingPiece && <Loader2 className="size-4 mr-1.5 animate-spin" />}
              {t("od.addPiece")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ============================ record payment dialog ============================ */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("od.payDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("od.payDialogDesc", { number: order.orderNumber })}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="pay-amount">{t("od.payAmount")}</Label>
              <Input
                id="pay-amount"
                type="number"
                min={1}
                step={1}
                className="min-h-11"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="pay-date">{t("od.payDate")}</Label>
                <Input
                  id="pay-date"
                  type="date"
                  className="min-h-11"
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("od.payMethod")}</Label>
                <Select
                  value={payForm.method}
                  onValueChange={(v) => setPayForm({ ...payForm, method: v })}
                >
                  <SelectTrigger className="min-h-11 w-full" aria-label={t("od.payMethod")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {payMethodLabel(m, lang)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pay-ref">{t("od.payRef")}</Label>
              <Input
                id="pay-ref"
                value={payForm.transactionRef}
                onChange={(e) => setPayForm({ ...payForm, transactionRef: e.target.value })}
                maxLength={80}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pay-notes">{t("od.payNotes")}</Label>
              <Textarea
                id="pay-notes"
                rows={2}
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                maxLength={500}
              />
            </div>
            {payError && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {payError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOpen(false)} disabled={recording}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submitPayment} disabled={recording}>
              {recording && <Loader2 className="size-4 mr-1.5 animate-spin" />}
              {t("od.paySubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default OrderDetailView;

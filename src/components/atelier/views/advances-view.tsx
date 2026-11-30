"use client";

// OSSZ ATELIER — staff advances view (accounting module).
// Advances follow the state machine PENDING_APPROVAL → APPROVED → DISBURSED →
// (PARTIALLY_)RECOVERED, with Management holding approve/disburse/cancel and
// accounting.manage recording recoveries. Recoveries are listed per advance.

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api, qs } from "../client";
import { advanceStatusLabel, payMethodLabel } from "../i18n/core";
import { useI18n } from "../i18n/use-i18n";
import { can, useAppStore } from "../store";
import { AnimatedBar, CardRise, pressable } from "../motion-bits";
import type { AdvanceRow } from "../types";
import { EmptyState, PageHeader, SectionCard, StatCard } from "../ui-bits";
import { todayIsoDate } from "./income-view";
import { StaffSelect, useStaffOptions } from "./payroll-view";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ADVANCE_STATUSES } from "@/lib/atelier/constants";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  BadgeCheck,
  ChevronDown,
  Coins,
  HandCoins,
  Plus,
  Save,
  XCircle,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Local presentational bits
// ---------------------------------------------------------------------------

const ADV_STATUS_STYLES: Record<string, string> = {
  PENDING_APPROVAL: "bg-amber-50 text-amber-800 border-amber-300",
  APPROVED: "bg-teal-50 text-teal-800 border-teal-300",
  DISBURSED: "bg-stone-100 text-stone-700 border-stone-300",
  PARTIALLY_RECOVERED: "bg-orange-50 text-orange-800 border-orange-300",
  FULLY_RECOVERED: "bg-emerald-50 text-emerald-800 border-emerald-300",
  CANCELLED: "bg-stone-100 text-stone-500 border-stone-300 line-through",
};

function AdvanceStatusBadge({ status }: { status: string }) {
  const { lang } = useI18n();
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", ADV_STATUS_STYLES[status] ?? "")}>
      {advanceStatusLabel(status, lang)}
    </Badge>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "warning" | "success" | "danger";
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span
        className={cn(
          "text-right font-medium tabular-nums truncate",
          tone === "warning" && "text-amber-700",
          tone === "success" && "text-emerald-700",
          tone === "danger" && "text-red-700"
        )}
      >
        {value}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

type AdvanceForm = {
  staffId: string;
  amount: string;
  dateIssued: string;
  reason: string;
  paymentMethod: string;
  repaymentPlan: string;
};

function emptyAdvanceForm(): AdvanceForm {
  return {
    staffId: "",
    amount: "",
    dateIssued: todayIsoDate(),
    reason: "",
    paymentMethod: "none",
    repaymentPlan: "",
  };
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function AdvancesView() {
  const user = useAppStore((s) => s.user);
  const { toast } = useToast();
  const { t, lang } = useI18n();
  const canManage = can(user, "accounting.manage");
  const canApprove = can(user, "accounting.approve");

  const { staff } = useStaffOptions();

  const [advances, setAdvances] = useState<AdvanceRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // filters
  const [staffId, setStaffId] = useState("all");
  const [status, setStatus] = useState("all");

  // new advance dialog
  const [advanceDialogOpen, setAdvanceDialogOpen] = useState(false);
  const [advanceForm, setAdvanceForm] = useState<AdvanceForm>(emptyAdvanceForm);
  const [savingAdvance, setSavingAdvance] = useState(false);

  // state machine actions
  const [confirmAction, setConfirmAction] = useState<{
    advance: AdvanceRow;
    action: "approve" | "disburse" | "cancel";
  } | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // recovery dialog
  const [recovering, setRecovering] = useState<AdvanceRow | null>(null);
  const [recoveryForm, setRecoveryForm] = useState({ amount: "", date: todayIsoDate(), note: "" });
  const [savingRecovery, setSavingRecovery] = useState(false);

  const loadAdvances = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<{ advances: AdvanceRow[] }>(
        `/api/atelier/accounting/advances${qs({
          staffId: staffId === "all" ? "" : staffId,
          status: status === "all" ? "" : status,
        })}`
      );
      setAdvances(res.advances ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("acc.loadError"));
      setAdvances([]);
    }
  }, [staffId, status, t]);

  useEffect(() => {
    void loadAdvances();
  }, [loadAdvances]);

  const outstandingTotal =
    advances?.reduce((sum, a) => sum + a.outstanding, 0) ?? 0;
  const activeCount =
    advances?.filter(
      (a) => a.status === "DISBURSED" || a.status === "PARTIALLY_RECOVERED"
    ).length ?? 0;
  const pendingCount =
    advances?.filter((a) => a.status === "PENDING_APPROVAL").length ?? 0;

  function openNewAdvance() {
    setAdvanceForm(emptyAdvanceForm());
    setAdvanceDialogOpen(true);
  }

  async function saveAdvance() {
    if (!advanceForm.staffId) {
      toast({
        title: t("acc.adv.toast.selectStaff"),
        description: t("acc.adv.toast.selectStaffDesc"),
        variant: "destructive",
      });
      return;
    }
    const amount = Number(advanceForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      toast({
        title: t("acc.adv.toast.amountTitle"),
        description: t("acc.adv.toast.amountDesc"),
        variant: "destructive",
      });
      return;
    }
    if (!advanceForm.dateIssued) {
      toast({
        title: t("acc.adv.toast.dateTitle"),
        description: t("acc.adv.toast.dateDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingAdvance(true);
    try {
      await api.post("/api/atelier/accounting/advances", {
        staffId: advanceForm.staffId,
        amount,
        dateIssued: advanceForm.dateIssued,
        ...(advanceForm.reason.trim() ? { reason: advanceForm.reason.trim() } : {}),
        ...(advanceForm.paymentMethod !== "none"
          ? { paymentMethod: advanceForm.paymentMethod }
          : {}),
        ...(advanceForm.repaymentPlan.trim()
          ? { repaymentPlan: advanceForm.repaymentPlan.trim() }
          : {}),
      });
      toast({
        title: t("acc.adv.toast.created"),
        description: t("acc.adv.toast.createdDesc", { amount: formatFCFA(amount) }),
      });
      setAdvanceDialogOpen(false);
      await loadAdvances();
    } catch (e) {
      toast({
        title: t("acc.adv.toast.createFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingAdvance(false);
    }
  }

  async function runAdvanceAction() {
    if (!confirmAction) return;
    setBusyActionId(confirmAction.advance.id);
    try {
      await api.patch(`/api/atelier/accounting/advances/${confirmAction.advance.id}`, {
        action: confirmAction.action,
      });
      const messageKey =
        confirmAction.action === "approve"
          ? "acc.adv.toast.approvedDesc"
          : confirmAction.action === "disburse"
            ? "acc.adv.toast.disbursedDesc"
            : "acc.adv.toast.cancelledDesc";
      toast({
        title: t(`acc.adv.toast.${confirmAction.action}`),
        description: t(messageKey, { reference: confirmAction.advance.reference }),
      });
      setConfirmAction(null);
      await loadAdvances();
    } catch (e) {
      toast({
        title: t("acc.adv.toast.actionFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setBusyActionId(null);
    }
  }

  async function saveRecovery() {
    if (!recovering) return;
    const amount = Number(recoveryForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      toast({
        title: t("acc.adv.toast.recoveryAmount"),
        description: t("acc.adv.toast.recoveryAmountDesc"),
        variant: "destructive",
      });
      return;
    }
    if (amount > recovering.outstanding) {
      toast({
        title: t("acc.adv.toast.recoveryExceeds"),
        description: t("acc.adv.toast.recoveryExceedsDesc", {
          max: formatFCFA(recovering.outstanding),
        }),
        variant: "destructive",
      });
      return;
    }
    if (!recoveryForm.date) {
      toast({
        title: t("acc.adv.toast.dateTitle"),
        description: t("acc.adv.toast.dateDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingRecovery(true);
    try {
      await api.post(`/api/atelier/accounting/advances/${recovering.id}/recoveries`, {
        amount,
        date: recoveryForm.date,
        ...(recoveryForm.note.trim() ? { note: recoveryForm.note.trim() } : {}),
      });
      toast({
        title: t("acc.adv.toast.recoveryRecorded"),
        description: t("acc.adv.toast.recoveryRecordedDesc", {
          staff: recovering.staffName,
          amount: formatFCFA(amount),
        }),
      });
      setRecovering(null);
      await loadAdvances();
    } catch (e) {
      toast({
        title: t("acc.adv.toast.recoveryFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingRecovery(false);
    }
  }

  // ----------------------------------------------------------------- render

  return (
    <div>
      <PageHeader title={t("acc.adv.title")} description={t("acc.adv.subtitle")}>
        {canManage && (
          <motion.div {...pressable} className="inline-flex">
            <Button onClick={openNewAdvance}>
              <Plus className="size-4 mr-1.5" />
              {t("acc.adv.new")}
            </Button>
          </motion.div>
        )}
      </PageHeader>

      <CardRise className="mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            label={t("acc.adv.summary.outstanding")}
            value={formatFCFA(advances ? outstandingTotal : null)}
            icon={Coins}
            tone="warning"
          />
          <StatCard label={t("acc.adv.summary.active")} value={activeCount} icon={HandCoins} />
          <StatCard
            label={t("acc.adv.summary.pending")}
            value={pendingCount}
            icon={HandCoins}
            tone="warning"
          />
        </div>
      </CardRise>

      <SectionCard title={t("acc.adv.list.title")} contentClassName="p-0">
        {/* filters */}
        <div className="p-4 border-b grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>{t("acc.shared.staff")}</Label>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger className="w-full min-h-[44px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("common.all")}</SelectItem>
                {(staff ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("acc.shared.status")}</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-full min-h-[44px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("common.all")}</SelectItem>
                {ADVANCE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {advanceStatusLabel(s, lang)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {error ? (
          <EmptyState
            icon={AlertTriangle}
            title={t("acc.loadError")}
            description={error}
            action={
              <Button variant="outline" size="sm" onClick={() => void loadAdvances()}>
                {t("common.tryAgain")}
              </Button>
            }
          />
        ) : advances === null ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full rounded-xl" />
            ))}
          </div>
        ) : advances.length === 0 ? (
          <EmptyState
            icon={HandCoins}
            title={t("acc.adv.empty.title")}
            description={t("acc.adv.empty.desc")}
            action={
              canManage ? (
                <Button size="sm" onClick={openNewAdvance}>
                  <Plus className="size-4 mr-1.5" />
                  {t("acc.adv.new")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="p-4 space-y-3 max-h-[720px] overflow-y-auto">
            {advances.map((a, i) => {
              const recoveredPct = a.amount > 0 ? (a.recoveredAmount / a.amount) * 100 : 0;
              const canRecover =
                canManage &&
                (a.status === "DISBURSED" || a.status === "PARTIALLY_RECOVERED") &&
                a.outstanding > 0;
              return (
                <CardRise key={a.id} index={i}>
                  <div className={cn("rounded-xl border bg-card p-4 w-full max-w-2xl", a.status === "CANCELLED" && "opacity-70")}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm tabular-nums">
                          {a.reference} · {a.staffName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t("acc.adv.card.issued")} {formatDate(a.dateIssued)}
                        </p>
                      </div>
                      <AdvanceStatusBadge status={a.status} />
                    </div>

                    <p className="text-xl font-bold tabular-nums mt-2">{formatFCFA(a.amount)}</p>

                    <div className="mt-3">
                      <div className="flex items-baseline justify-between text-xs mb-1.5">
                        <span className="text-muted-foreground">
                          {t("acc.adv.card.recovered", {
                            recovered: formatFCFA(a.recoveredAmount),
                            amount: formatFCFA(a.amount),
                          })}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {Math.round(recoveredPct)}%
                        </span>
                      </div>
                      <AnimatedBar
                        value={recoveredPct}
                        barClassName="bg-teal-700"
                      />
                    </div>

                    <div className="mt-3 space-y-1.5">
                      <Row
                        label={t("acc.adv.card.outstanding")}
                        value={formatFCFA(a.outstanding)}
                        tone={a.outstanding > 0 ? "warning" : "success"}
                      />
                      {a.reason && <Row label={t("acc.adv.card.reason")} value={a.reason} />}
                      {a.repaymentPlan && (
                        <Row label={t("acc.adv.card.repaymentPlan")} value={a.repaymentPlan} />
                      )}
                      {a.paymentMethod && (
                        <Row label={t("acc.shared.method")} value={payMethodLabel(a.paymentMethod, lang)} />
                      )}
                      {a.recordedByName && (
                        <Row label={t("acc.adv.card.recordedBy")} value={a.recordedByName} />
                      )}
                    </div>

                    {/* actions */}
                    {(canApprove || canRecover) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {canApprove && a.status === "PENDING_APPROVAL" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmAction({ advance: a, action: "approve" })}
                          >
                            <BadgeCheck className="size-3.5 mr-1" />
                            {t("acc.adv.action.approve")}
                          </Button>
                        )}
                        {canApprove && a.status === "APPROVED" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmAction({ advance: a, action: "disburse" })}
                          >
                            <Coins className="size-3.5 mr-1" />
                            {t("acc.adv.action.disburse")}
                          </Button>
                        )}
                        {canApprove &&
                          (a.status === "PENDING_APPROVAL" || a.status === "APPROVED") && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmAction({ advance: a, action: "cancel" })}
                            >
                              <XCircle className="size-3.5 mr-1 text-rose-600" />
                              {t("acc.adv.action.cancel")}
                            </Button>
                          )}
                        {canRecover && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setRecovering(a);
                              setRecoveryForm({ amount: "", date: todayIsoDate(), note: "" });
                            }}
                          >
                            <Coins className="size-3.5 mr-1" />
                            {t("acc.adv.action.recover")}
                          </Button>
                        )}
                      </div>
                    )}

                    {/* recoveries */}
                    {(a.recoveries?.length ?? 0) > 0 && (
                      <Collapsible className="mt-3">
                        <CollapsibleTrigger className="group flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors min-h-[32px]">
                          <ChevronDown className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
                          {t("acc.adv.recoveries.title", { count: a.recoveries?.length ?? 0 })}
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <div className="mt-2 rounded-lg border divide-y">
                            {a.recoveries?.map((r) => (
                              <div key={r.id} className="px-3 py-2 text-sm flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="font-medium tabular-nums">{formatFCFA(r.amount)}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {formatDate(r.date)} · {t(`acc.recSource.${r.source}`)}
                                    {r.recordedByName ? ` · ${r.recordedByName}` : ""}
                                  </p>
                                  {r.note && (
                                    <p className="text-xs text-muted-foreground truncate">{r.note}</p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    )}
                  </div>
                </CardRise>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* ------------------------------------------------ new advance dialog */}
      <Dialog open={advanceDialogOpen} onOpenChange={setAdvanceDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.adv.dialog.title")}</DialogTitle>
            <DialogDescription>{t("acc.adv.dialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="adv-staff">
                {t("acc.shared.staff")} <span className="text-red-600">*</span>
              </Label>
              <StaffSelect
                id="adv-staff"
                value={advanceForm.staffId}
                onChange={(v) => setAdvanceForm((f) => ({ ...f, staffId: v }))}
                staff={staff}
                placeholder={t("acc.adv.dialog.selectStaff")}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="adv-amount">
                  {t("acc.shared.amount")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="adv-amount"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={advanceForm.amount}
                  onChange={(e) => setAdvanceForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adv-date">
                  {t("acc.adv.card.issuedOn")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="adv-date"
                  type="date"
                  value={advanceForm.dateIssued}
                  onChange={(e) => setAdvanceForm((f) => ({ ...f, dateIssued: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.method")}</Label>
              <Select
                value={advanceForm.paymentMethod}
                onValueChange={(v) => setAdvanceForm((f) => ({ ...f, paymentMethod: v }))}
              >
                <SelectTrigger className="w-full min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("common.optional")}</SelectItem>
                  {PAY_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {payMethodLabel(m, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adv-reason">{t("acc.adv.card.reason")}</Label>
              <Textarea
                id="adv-reason"
                rows={2}
                value={advanceForm.reason}
                onChange={(e) => setAdvanceForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adv-plan">{t("acc.adv.card.repaymentPlan")}</Label>
              <Input
                id="adv-plan"
                maxLength={160}
                value={advanceForm.repaymentPlan}
                onChange={(e) => setAdvanceForm((f) => ({ ...f, repaymentPlan: e.target.value }))}
                placeholder={t("acc.adv.dialog.planPlaceholder")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdvanceDialogOpen(false)} disabled={savingAdvance}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void saveAdvance()} disabled={savingAdvance}>
                <Save className="size-4 mr-1.5" />
                {savingAdvance ? t("acc.shared.saving") : t("common.create")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ action confirm */}
      <AlertDialog open={confirmAction !== null} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.action === "approve"
                ? t("acc.adv.confirm.approveTitle")
                : confirmAction?.action === "disburse"
                  ? t("acc.adv.confirm.disburseTitle")
                  : t("acc.adv.confirm.cancelTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.action === "approve"
                ? t("acc.adv.confirm.approveDesc", {
                    staff: confirmAction?.advance.staffName ?? "",
                    amount: formatFCFA(confirmAction?.advance.amount ?? null),
                  })
                : confirmAction?.action === "disburse"
                  ? t("acc.adv.confirm.disburseDesc", {
                      staff: confirmAction?.advance.staffName ?? "",
                      amount: formatFCFA(confirmAction?.advance.amount ?? null),
                    })
                  : t("acc.adv.confirm.cancelDesc", {
                      reference: confirmAction?.advance.reference ?? "",
                    })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyActionId !== null}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className={cn(
                confirmAction?.action === "cancel" && "bg-destructive text-white hover:bg-destructive/90",
                confirmAction?.action !== "cancel" && "bg-primary text-primary-foreground hover:bg-primary/90"
              )}
              disabled={busyActionId !== null}
              onClick={(e) => {
                e.preventDefault();
                void runAdvanceAction();
              }}
            >
              {busyActionId !== null ? t("acc.shared.saving") : t("acc.adv.confirm.proceed")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ------------------------------------------------ recovery dialog */}
      <Dialog open={recovering !== null} onOpenChange={(o) => !o && setRecovering(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.adv.recoverDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.adv.recoverDialog.description", {
                staff: recovering?.staffName ?? "",
                outstanding: formatFCFA(recovering?.outstanding ?? null),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rec-amount">
                  {t("acc.shared.amount")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="rec-amount"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={recoveryForm.amount}
                  onChange={(e) => setRecoveryForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-date">
                  {t("acc.shared.date")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="rec-date"
                  type="date"
                  value={recoveryForm.date}
                  onChange={(e) => setRecoveryForm((f) => ({ ...f, date: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-note">{t("acc.adv.recoverDialog.note")}</Label>
              <Textarea
                id="rec-note"
                rows={2}
                value={recoveryForm.note}
                onChange={(e) => setRecoveryForm((f) => ({ ...f, note: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecovering(null)} disabled={savingRecovery}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void saveRecovery()} disabled={savingRecovery}>
                <Coins className="size-4 mr-1.5" />
                {savingRecovery ? t("acc.shared.saving") : t("acc.adv.action.recover")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

const PAY_METHODS = ["CASH", "MTN_MOMO", "ORANGE_MONEY", "BANK_TRANSFER", "OTHER"] as const;

export default AdvancesView;

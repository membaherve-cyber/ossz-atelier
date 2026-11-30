"use client";

// OSSZ ATELIER — income & payments view (accounting module).
// Customer payments are an immutable financial history: this view lists them
// (filterable) and records new payments against orders, validating the amount
// against the live outstanding balance. No edit/delete — history is never
// rewritten. Shared accounting form atoms (method select, order picker) are
// exported for the other accounting views.

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api, qs } from "../client";
import { payMethodLabel } from "../i18n/core";
import { useI18n } from "../i18n/use-i18n";
import { can, useAppStore } from "../store";
import { CardRise, pressable } from "../motion-bits";
import type { PaymentRow } from "../types";
import { EmptyState, PageHeader, SectionCard, StatCard } from "../ui-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PAYMENT_METHODS } from "@/lib/atelier/constants";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AlertTriangle, Banknote, Filter, Info, Plus, Search, Users, X } from "lucide-react";

// ---------------------------------------------------------------------------
// Shared accounting atoms (used by expenses / payroll / advances / suppliers)
// ---------------------------------------------------------------------------

/** Local calendar date as YYYY-MM-DD (defaults for date inputs). */
export function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export type OrderOption = {
  id: string;
  orderNumber: string;
  customerName: string;
  orderValue: number | null;
  paidTotal: number;
  outstanding: number | null;
  isDraft: boolean;
};

/** Order picker list (GET /api/atelier/accounting/payments/orders). */
export function useOrders() {
  const [orders, setOrders] = useState<OrderOption[] | null>(null);
  const loadOrders = useCallback(
    (): Promise<void> =>
      api
        .get<{ orders: OrderOption[] }>("/api/atelier/accounting/payments/orders")
        .then((res) => setOrders(res.orders ?? []))
        .catch(() => setOrders([])),
    []
  );
  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);
  return { orders, reloadOrders: loadOrders };
}

/** Payment-method select driven by the payMethodLabel dictionary. */
export function PaymentMethodSelect({
  id,
  value,
  onChange,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (method: string) => void;
  placeholder?: string;
}) {
  const { lang } = useI18n();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {PAYMENT_METHODS.map((m) => (
          <SelectItem key={m} value={m}>
            {payMethodLabel(m, lang)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Neutral badge rendering a payment-method label. */
export function MethodBadge({ method }: { method: string | null }) {
  const { lang } = useI18n();
  if (!method) return <span className="text-muted-foreground text-sm">—</span>;
  return (
    <Badge variant="outline" className="bg-stone-100 text-stone-700 border-stone-300 whitespace-nowrap">
      {payMethodLabel(method, lang)}
    </Badge>
  );
}

/** Select over the order picker list; item text "ORD-001 — Customer". */
export function OrderPicker({
  id,
  value,
  onChange,
  orders,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (orderId: string) => void;
  orders: OrderOption[] | null;
  placeholder?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {(orders ?? []).map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.orderNumber} — {o.customerName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---------------------------------------------------------------------------
// Record-payment dialog form
// ---------------------------------------------------------------------------

type PaymentForm = {
  orderId: string;
  amount: string;
  paymentDate: string;
  method: string;
  transactionRef: string;
  notes: string;
};

function emptyPaymentForm(): PaymentForm {
  return {
    orderId: "",
    amount: "",
    paymentDate: todayIsoDate(),
    method: "CASH",
    transactionRef: "",
    notes: "",
  };
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function IncomeView() {
  const user = useAppStore((s) => s.user);
  const { toast } = useToast();
  const { t, lang } = useI18n();
  const canManage = can(user, "accounting.manage");

  const [payments, setPayments] = useState<PaymentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { orders, reloadOrders } = useOrders();

  // filters
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [orderId, setOrderId] = useState("all");
  const [method, setMethod] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // debounce search
  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  // record-payment dialog
  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [payForm, setPayForm] = useState<PaymentForm>(emptyPaymentForm);
  const [saving, setSaving] = useState(false);

  const loadPayments = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<{ payments: PaymentRow[] }>(
        `/api/atelier/accounting/payments${qs({
          search,
          orderId: orderId === "all" ? "" : orderId,
          method: method === "all" ? "" : method,
          from,
          to,
        })}`
      );
      setPayments(res.payments ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("acc.loadError"));
      setPayments([]);
    }
  }, [search, orderId, method, from, to, t]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const selectedOrder = orders?.find((o) => o.id === payForm.orderId) ?? null;

  const totalOutstanding =
    orders?.reduce((sum, o) => sum + (o.outstanding ?? 0), 0) ?? 0;
  const ordersWithBalance =
    orders?.filter((o) => (o.outstanding ?? 0) > 0).length ?? 0;

  const hasFilters = search !== "" || orderId !== "all" || method !== "all" || from !== "" || to !== "";

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setOrderId("all");
    setMethod("all");
    setFrom("");
    setTo("");
  }

  function openRecordPayment() {
    setPayForm(emptyPaymentForm());
    setPayDialogOpen(true);
  }

  async function savePayment() {
    if (!payForm.orderId) {
      toast({
        title: t("acc.inc.toast.selectOrder"),
        description: t("acc.inc.toast.selectOrderDesc"),
        variant: "destructive",
      });
      return;
    }
    const amount = Number(payForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      toast({
        title: t("acc.inc.toast.invalidAmount"),
        description: t("acc.inc.toast.invalidAmountDesc"),
        variant: "destructive",
      });
      return;
    }
    if (selectedOrder?.outstanding != null && amount > selectedOrder.outstanding) {
      toast({
        title: t("acc.inc.toast.exceeds"),
        description: t("acc.inc.toast.exceedsDesc", { max: formatFCFA(selectedOrder.outstanding) }),
        variant: "destructive",
      });
      return;
    }
    if (!payForm.paymentDate) {
      toast({
        title: t("acc.inc.toast.missingDate"),
        description: t("acc.inc.toast.missingDateDesc"),
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ payment: PaymentRow }>("/api/atelier/accounting/payments", {
        orderId: payForm.orderId,
        amount,
        paymentDate: payForm.paymentDate,
        method: payForm.method,
        ...(payForm.transactionRef.trim() ? { transactionRef: payForm.transactionRef.trim() } : {}),
        ...(payForm.notes.trim() ? { notes: payForm.notes.trim() } : {}),
      });
      toast({
        title: t("acc.inc.toast.recorded"),
        description: t("acc.inc.toast.recordedDesc", {
          amount: formatFCFA(res.payment.amount),
          reference: res.payment.reference,
        }),
      });
      setPayDialogOpen(false);
      await Promise.all([loadPayments(), reloadOrders()]);
    } catch (e) {
      toast({
        title: t("acc.inc.toast.failed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  // ------------------------------------------------------------------- render

  return (
    <div>
      <PageHeader title={t("acc.inc.title")} description={t("acc.inc.subtitle")}>
        {canManage && (
          <motion.div {...pressable} className="inline-flex">
            <Button onClick={openRecordPayment}>
              <Plus className="size-4 mr-1.5" />
              {t("acc.inc.recordPayment")}
            </Button>
          </motion.div>
        )}
      </PageHeader>

      {/* outstanding balances summary strip */}
      <CardRise className="mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            label={t("acc.inc.summary.outstanding")}
            value={formatFCFA(orders ? totalOutstanding : null)}
            hint={t("acc.inc.summary.ordersHint", { count: orders?.length ?? 0 })}
            icon={Banknote}
            tone="warning"
          />
          <StatCard
            label={t("acc.inc.summary.ordersWithBalance")}
            value={ordersWithBalance}
            icon={Users}
          />
          <StatCard
            label={t("acc.inc.summary.paymentsCount")}
            value={payments?.length ?? 0}
            icon={Users}
          />
        </div>
      </CardRise>

      <SectionCard
        title={t("acc.inc.list.title")}
        contentClassName="p-0"
        action={
          <p className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
            <Info className="size-3.5" />
            {t("acc.inc.immutable")}
          </p>
        }
      >
        {/* filters */}
        <div className="p-4 border-b space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t("acc.inc.searchPlaceholder")}
                className="pl-8"
                aria-label={t("common.search")}
              />
            </div>
            <Button
              variant="outline"
              className="sm:hidden min-h-[44px]"
              onClick={() => setShowMoreFilters((v) => !v)}
              aria-expanded={showMoreFilters}
            >
              <Filter className="size-4" />
              {t("common.filter")}
            </Button>
          </div>
          <div
            className={cn(
              "grid grid-cols-2 lg:grid-cols-4 gap-3",
              !showMoreFilters && "hidden sm:grid"
            )}
          >
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label>{t("acc.inc.filterOrder")}</Label>
              <Select value={orderId} onValueChange={setOrderId}>
                <SelectTrigger className="w-full min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("common.all")}</SelectItem>
                  {(orders ?? []).map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.orderNumber} — {o.customerName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.method")}</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger className="w-full min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("common.all")}</SelectItem>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {payMethodLabel(m, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.from")}</Label>
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="min-h-[44px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.to")}</Label>
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="min-h-[44px]"
              />
            </div>
          </div>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X className="size-3.5 mr-1" />
              {t("acc.shared.clearFilters")}
            </Button>
          )}
        </div>

        {error ? (
          <EmptyState
            icon={AlertTriangle}
            title={t("acc.loadError")}
            description={error}
            action={
              <Button variant="outline" size="sm" onClick={() => void loadPayments()}>
                {t("common.tryAgain")}
              </Button>
            }
          />
        ) : payments === null ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : payments.length === 0 ? (
          <EmptyState
            icon={Banknote}
            title={t("acc.inc.empty.title")}
            description={
              hasFilters ? t("acc.inc.empty.filtered") : t("acc.inc.empty.desc")
            }
          />
        ) : (
          <>
            {/* md+ table */}
            <div className="hidden md:block overflow-auto max-h-[600px]">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("acc.inc.col.reference")}</TableHead>
                    <TableHead>{t("acc.inc.col.date")}</TableHead>
                    <TableHead>{t("acc.inc.col.order")}</TableHead>
                    <TableHead>{t("acc.shared.method")}</TableHead>
                    <TableHead>{t("acc.shared.transactionRef")}</TableHead>
                    <TableHead className="text-right">{t("acc.shared.amount")}</TableHead>
                    <TableHead className="text-right">{t("acc.inc.col.outstandingAfter")}</TableHead>
                    <TableHead>{t("acc.inc.col.recordedBy")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium tabular-nums whitespace-nowrap">{p.reference}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatDate(p.paymentDate)}</TableCell>
                      <TableCell>
                        <p className="font-medium whitespace-nowrap">{p.orderNumber}</p>
                        <p className="text-xs text-muted-foreground truncate max-w-[220px]">{p.customerName}</p>
                      </TableCell>
                      <TableCell>
                        <MethodBadge method={p.method} />
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {p.transactionRef ?? "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                        {formatFCFA(p.amount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">
                        {p.outstandingAfter == null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <span className={cn(p.outstandingAfter > 0 ? "text-amber-700 font-medium" : "text-emerald-700")}>
                            {formatFCFA(p.outstandingAfter)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">{p.recordedByName ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* mobile cards */}
            <div className="md:hidden p-4 space-y-3 max-h-[640px] overflow-y-auto">
              {payments.map((p, i) => (
                <CardRise key={p.id} index={i}>
                  <div className="rounded-lg border bg-card p-4 w-full max-w-xl">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm tabular-nums">{p.reference}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(p.paymentDate)}</p>
                      </div>
                      <p className="font-bold tabular-nums text-base whitespace-nowrap">
                        {formatFCFA(p.amount)}
                      </p>
                    </div>
                    <div className="mt-3 space-y-1.5 text-sm">
                      <KV label={t("acc.inc.col.order")} value={`${p.orderNumber} · ${p.customerName}`} />
                      <KV label={t("acc.shared.method")} value={p.method} renderMethod />
                      {p.transactionRef && <KV label={t("acc.shared.transactionRef")} value={p.transactionRef} />}
                      <KV
                        label={t("acc.inc.col.outstandingAfter")}
                        value={p.outstandingAfter == null ? null : formatFCFA(p.outstandingAfter)}
                      />
                      <KV label={t("acc.inc.col.recordedBy")} value={p.recordedByName} />
                    </div>
                  </div>
                </CardRise>
              ))}
            </div>
          </>
        )}
      </SectionCard>

      {/* ------------------------------------------------ record payment dialog */}
      <Dialog open={payDialogOpen} onOpenChange={setPayDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("acc.inc.dialog.title")}</DialogTitle>
            <DialogDescription>{t("acc.inc.dialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pay-order">
                {t("acc.shared.order")} <span className="text-red-600">*</span>
              </Label>
              <OrderPicker
                id="pay-order"
                value={payForm.orderId}
                onChange={(v) => setPayForm((f) => ({ ...f, orderId: v }))}
                orders={orders}
                placeholder={t("acc.inc.dialog.orderPlaceholder")}
              />
            </div>
            {selectedOrder && (
              <div className="rounded-lg border bg-muted/40 p-3 text-sm space-y-1">
                <p className="font-medium">
                  {selectedOrder.orderNumber} — {selectedOrder.customerName}
                </p>
                <KV label={t("acc.inc.dialog.orderValue")} value={formatFCFA(selectedOrder.orderValue)} />
                <KV label={t("acc.inc.dialog.received")} value={formatFCFA(selectedOrder.paidTotal)} />
                <KV
                  label={t("acc.inc.dialog.outstandingBalance")}
                  value={formatFCFA(selectedOrder.outstanding)}
                  strong
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">
                  {t("acc.shared.amount")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="pay-amount"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={payForm.amount}
                  onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-date">
                  {t("acc.shared.date")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm((f) => ({ ...f, paymentDate: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.method")}</Label>
              <PaymentMethodSelect
                value={payForm.method}
                onChange={(m) => setPayForm((f) => ({ ...f, method: m }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref">{t("acc.shared.transactionRef")}</Label>
              <Input
                id="pay-ref"
                maxLength={120}
                value={payForm.transactionRef}
                onChange={(e) => setPayForm((f) => ({ ...f, transactionRef: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-notes">{t("acc.shared.notes")}</Label>
              <Textarea
                id="pay-notes"
                rows={2}
                value={payForm.notes}
                onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialogOpen(false)} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void savePayment()} disabled={saving}>
                <Banknote className="size-4 mr-1.5" />
                {saving ? t("acc.shared.saving") : t("acc.inc.recordPayment")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small local helpers
// ---------------------------------------------------------------------------

function KV({
  label,
  value,
  strong,
  renderMethod,
}: {
  label: string;
  value: string | number | null;
  strong?: boolean;
  renderMethod?: boolean;
}) {
  const { lang } = useI18n();
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span
        className={cn(
          "text-right truncate",
          strong ? "font-semibold" : "font-medium",
          value == null && "text-muted-foreground"
        )}
      >
        {renderMethod && typeof value === "string" && value
          ? payMethodLabel(value, lang)
          : value == null || value === ""
            ? "—"
            : value}
      </span>
    </div>
  );
}

export default IncomeView;

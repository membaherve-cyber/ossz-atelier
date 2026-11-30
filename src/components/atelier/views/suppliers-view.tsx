"use client";

// OSSZ ATELIER — suppliers & purchases view (accounting module).
// Tab 1: material purchases from suppliers (dynamic line items, partial
// payments via PATCH paidAmount, receipts). Tab 2: supplier directory
// (create/edit, activate). New purchases offer an inline supplier quick-create.

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api, qs } from "../client";
import { payMethodLabel, purchasePayLabel } from "../i18n/core";
import { useI18n } from "../i18n/use-i18n";
import { can, useAppStore } from "../store";
import { CardRise, pressable } from "../motion-bits";
import type { PurchaseRow, SupplierRow } from "../types";
import { EmptyState, PageHeader, SectionCard, StatCard } from "../ui-bits";
import { PaymentMethodSelect, todayIsoDate, useOrders } from "./income-view";
import { EMPTY_RECEIPT, ReceiptInput, type ReceiptState } from "./expenses-view";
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PURCHASE_PAYMENT_STATUSES } from "@/lib/atelier/constants";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Banknote,
  ChevronDown,
  Minus,
  Package,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Store,
  X,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Local presentational bits
// ---------------------------------------------------------------------------

const PURCHASE_STATUS_STYLES: Record<string, string> = {
  UNPAID: "bg-stone-100 text-stone-700 border-stone-300",
  PARTIALLY_PAID: "bg-amber-50 text-amber-800 border-amber-300",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-300",
};

function PurchaseStatusBadge({ status }: { status: string }) {
  const { lang } = useI18n();
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", PURCHASE_STATUS_STYLES[status] ?? "")}>
      {purchasePayLabel(status, lang)}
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

type ItemDraft = { description: string; quantity: string; unitPrice: string };

type PurchaseForm = {
  supplierId: string;
  purchaseDate: string;
  description: string;
  orderId: string;
  items: ItemDraft[];
  paymentMethod: string;
  paidAmount: string;
  receipt: ReceiptState;
};

function emptyPurchaseForm(): PurchaseForm {
  return {
    supplierId: "",
    purchaseDate: todayIsoDate(),
    description: "",
    orderId: "none",
    items: [{ description: "", quantity: "1", unitPrice: "" }],
    paymentMethod: "none",
    paidAmount: "",
    receipt: EMPTY_RECEIPT,
  };
}

type SupplierForm = {
  name: string;
  phone: string;
  address: string;
  email: string;
  materials: string;
  notes: string;
};

function emptySupplierForm(): SupplierForm {
  return { name: "", phone: "", address: "", email: "", materials: "", notes: "" };
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function SuppliersView() {
  const user = useAppStore((s) => s.user);
  const { toast } = useToast();
  const { t, lang } = useI18n();
  const canManage = can(user, "accounting.manage");

  const [tab, setTab] = useState("purchases");

  const { orders } = useOrders();

  // purchases
  const [purchases, setPurchases] = useState<PurchaseRow[] | null>(null);
  const [purchasesError, setPurchasesError] = useState<string | null>(null);

  // suppliers
  const [suppliers, setSuppliers] = useState<SupplierRow[] | null>(null);
  const [suppliersError, setSuppliersError] = useState<string | null>(null);

  // purchase filters
  const [supplierId, setSupplierId] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [orderId, setOrderId] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // new purchase dialog
  const [purchaseDialogOpen, setPurchaseDialogOpen] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState<PurchaseForm>(emptyPurchaseForm);
  const [savingPurchase, setSavingPurchase] = useState(false);

  // quick-create supplier (nested inside new purchase dialog)
  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);
  const [quickSupplierForm, setQuickSupplierForm] = useState<SupplierForm>(emptySupplierForm);
  const [savingQuickSupplier, setSavingQuickSupplier] = useState(false);

  // record payment on purchase
  const [payingPurchase, setPayingPurchase] = useState<PurchaseRow | null>(null);
  const [payForm, setPayForm] = useState({ paidAmount: "", paymentMethod: "CASH" });
  const [savingPayment, setSavingPayment] = useState(false);

  // supplier dialog (create / edit)
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierRow | null>(null);
  const [supplierForm, setSupplierForm] = useState<SupplierForm>(emptySupplierForm);
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [togglingSupplierId, setTogglingSupplierId] = useState<string | null>(null);

  // ------------------------------------------------------------------ loaders

  const loadPurchases = useCallback(async () => {
    setPurchasesError(null);
    try {
      const res = await api.get<{ purchases: PurchaseRow[] }>(
        `/api/atelier/accounting/purchases${qs({
          supplierId: supplierId === "all" ? "" : supplierId,
          orderId: orderId === "all" ? "" : orderId,
          paymentStatus: paymentStatus === "all" ? "" : paymentStatus,
          from,
          to,
        })}`
      );
      setPurchases(res.purchases ?? []);
    } catch (e) {
      setPurchasesError(e instanceof Error ? e.message : t("acc.loadError"));
      setPurchases([]);
    }
  }, [supplierId, orderId, paymentStatus, from, to, t]);

  const loadSuppliers = useCallback(async () => {
    setSuppliersError(null);
    try {
      const res = await api.get<{ suppliers: SupplierRow[] }>("/api/atelier/accounting/suppliers");
      setSuppliers(res.suppliers ?? []);
    } catch (e) {
      setSuppliersError(e instanceof Error ? e.message : t("acc.loadError"));
      setSuppliers([]);
    }
  }, [t]);

  useEffect(() => {
    void loadPurchases();
  }, [loadPurchases]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  const purchaseTotal = purchases?.reduce((sum, p) => sum + p.totalCost, 0) ?? 0;
  const purchasePaid = purchases?.reduce((sum, p) => sum + p.paidAmount, 0) ?? 0;

  const activeSuppliers = (suppliers ?? []).filter((s) => s.isActive);

  // ------------------------------------------------------- purchase mutations

  function openNewPurchase() {
    setPurchaseForm(emptyPurchaseForm());
    setPurchaseDialogOpen(true);
  }

  const itemsTotal = purchaseForm.items.reduce((sum, it) => {
    const qty = Number(it.quantity) || 0;
    const price = Number(it.unitPrice) || 0;
    return sum + qty * price;
  }, 0);

  async function savePurchase() {
    if (!purchaseForm.supplierId) {
      toast({
        title: t("acc.sup.toast.supplierTitle"),
        description: t("acc.sup.toast.supplierDesc"),
        variant: "destructive",
      });
      return;
    }
    const description = purchaseForm.description.trim();
    if (description.length < 2) {
      toast({
        title: t("acc.sup.toast.descriptionTitle"),
        description: t("acc.sup.toast.descriptionDesc"),
        variant: "destructive",
      });
      return;
    }
    if (!purchaseForm.purchaseDate) {
      toast({
        title: t("acc.sup.toast.dateTitle"),
        description: t("acc.sup.toast.dateDesc"),
        variant: "destructive",
      });
      return;
    }
    const items = purchaseForm.items
      .map((it) => ({
        description: it.description.trim(),
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
      }))
      .filter((it) => it.description.length > 0 && it.quantity > 0 && it.unitPrice >= 0);
    if (items.length === 0) {
      toast({
        title: t("acc.sup.toast.itemsTitle"),
        description: t("acc.sup.toast.itemsDesc"),
        variant: "destructive",
      });
      return;
    }
    const paidAmount = purchaseForm.paidAmount.trim() === "" ? undefined : Number(purchaseForm.paidAmount);
    if (paidAmount != null && (!Number.isFinite(paidAmount) || paidAmount < 0 || !Number.isInteger(paidAmount))) {
      toast({
        title: t("acc.sup.toast.paidTitle"),
        description: t("acc.sup.toast.paidDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingPurchase(true);
    try {
      await api.post("/api/atelier/accounting/purchases", {
        supplierId: purchaseForm.supplierId,
        purchaseDate: purchaseForm.purchaseDate,
        description,
        ...(purchaseForm.orderId !== "none" ? { orderId: purchaseForm.orderId } : {}),
        items,
        ...(purchaseForm.paymentMethod !== "none"
          ? { paymentMethod: purchaseForm.paymentMethod }
          : {}),
        ...(paidAmount !== undefined ? { paidAmount } : {}),
        ...(purchaseForm.receipt.receiptData
          ? {
              receiptData: purchaseForm.receipt.receiptData,
              receiptName: purchaseForm.receipt.receiptName,
            }
          : {}),
      });
      toast({
        title: t("acc.sup.toast.purchaseCreated"),
        description: t("acc.sup.toast.purchaseCreatedDesc", { total: formatFCFA(itemsTotal) }),
      });
      setPurchaseDialogOpen(false);
      await Promise.all([loadPurchases(), loadSuppliers()]);
    } catch (e) {
      toast({
        title: t("acc.sup.toast.purchaseFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingPurchase(false);
    }
  }

  async function recordPurchasePayment() {
    if (!payingPurchase) return;
    const paidAmount = Number(payForm.paidAmount);
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || !Number.isInteger(paidAmount)) {
      toast({
        title: t("acc.sup.toast.paidTitle"),
        description: t("acc.sup.toast.paidDesc"),
        variant: "destructive",
      });
      return;
    }
    if (paidAmount > payingPurchase.totalCost) {
      toast({
        title: t("acc.sup.toast.paidExceeds"),
        description: t("acc.sup.toast.paidExceedsDesc", {
          max: formatFCFA(payingPurchase.totalCost),
        }),
        variant: "destructive",
      });
      return;
    }
    setSavingPayment(true);
    try {
      await api.patch(`/api/atelier/accounting/purchases/${payingPurchase.id}`, {
        paidAmount,
        paymentMethod: payForm.paymentMethod,
      });
      toast({
        title: t("acc.sup.toast.paymentRecorded"),
        description: t("acc.sup.toast.paymentRecordedDesc", {
          reference: payingPurchase.reference,
          amount: formatFCFA(paidAmount),
        }),
      });
      setPayingPurchase(null);
      await loadPurchases();
    } catch (e) {
      toast({
        title: t("acc.sup.toast.paymentFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingPayment(false);
    }
  }

  // ------------------------------------------------------- supplier mutations

  async function createSupplierQuick() {
    const name = quickSupplierForm.name.trim();
    if (name.length < 2) {
      toast({
        title: t("acc.sup.toast.nameTitle"),
        description: t("acc.sup.toast.nameDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingQuickSupplier(true);
    try {
      const res = await api.post<{ supplier: SupplierRow }>("/api/atelier/accounting/suppliers", {
        name,
        ...(quickSupplierForm.phone.trim() ? { phone: quickSupplierForm.phone.trim() } : {}),
        ...(quickSupplierForm.address.trim() ? { address: quickSupplierForm.address.trim() } : {}),
        ...(quickSupplierForm.email.trim() ? { email: quickSupplierForm.email.trim() } : {}),
        ...(quickSupplierForm.materials.trim()
          ? { materials: quickSupplierForm.materials.trim() }
          : {}),
      });
      toast({
        title: t("acc.sup.toast.supplierCreated"),
        description: name,
      });
      setQuickSupplierOpen(false);
      setQuickSupplierForm(emptySupplierForm());
      await loadSuppliers();
      // auto-select the fresh supplier in the purchase form
      setPurchaseForm((f) => ({ ...f, supplierId: res.supplier?.id ?? f.supplierId }));
    } catch (e) {
      toast({
        title: t("acc.sup.toast.supplierFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingQuickSupplier(false);
    }
  }

  function openNewSupplier() {
    setEditingSupplier(null);
    setSupplierForm(emptySupplierForm());
    setSupplierDialogOpen(true);
  }

  function openEditSupplier(supplier: SupplierRow) {
    setEditingSupplier(supplier);
    setSupplierForm({
      name: supplier.name,
      phone: supplier.phone ?? "",
      address: supplier.address ?? "",
      email: supplier.email ?? "",
      materials: supplier.materials ?? "",
      notes: supplier.notes ?? "",
    });
    setSupplierDialogOpen(true);
  }

  async function saveSupplier() {
    const name = supplierForm.name.trim();
    if (name.length < 2) {
      toast({
        title: t("acc.sup.toast.nameTitle"),
        description: t("acc.sup.toast.nameDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingSupplier(true);
    try {
      if (editingSupplier) {
        await api.patch(`/api/atelier/accounting/suppliers/${editingSupplier.id}`, {
          name,
          phone: supplierForm.phone.trim() || null,
          address: supplierForm.address.trim() || null,
          email: supplierForm.email.trim() || null,
          materials: supplierForm.materials.trim() || null,
          ...(supplierForm.notes.trim() ? { notes: supplierForm.notes.trim() } : {}),
        });
        toast({
          title: t("acc.sup.toast.supplierUpdated"),
          description: name,
        });
      } else {
        await api.post("/api/atelier/accounting/suppliers", {
          name,
          ...(supplierForm.phone.trim() ? { phone: supplierForm.phone.trim() } : {}),
          ...(supplierForm.address.trim() ? { address: supplierForm.address.trim() } : {}),
          ...(supplierForm.email.trim() ? { email: supplierForm.email.trim() } : {}),
          ...(supplierForm.materials.trim()
            ? { materials: supplierForm.materials.trim() }
            : {}),
          ...(supplierForm.notes.trim() ? { notes: supplierForm.notes.trim() } : {}),
        });
        toast({
          title: t("acc.sup.toast.supplierCreated"),
          description: name,
        });
      }
      setSupplierDialogOpen(false);
      await loadSuppliers();
    } catch (e) {
      toast({
        title: t("acc.sup.toast.supplierFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingSupplier(false);
    }
  }

  async function toggleSupplierActive(supplier: SupplierRow, checked: boolean) {
    setTogglingSupplierId(supplier.id);
    try {
      await api.patch(`/api/atelier/accounting/suppliers/${supplier.id}`, { isActive: checked });
      setSuppliers((prev) =>
        prev
          ? prev.map((s) => (s.id === supplier.id ? { ...s, isActive: checked } : s))
          : prev
      );
      toast({
        title: checked ? t("acc.sup.toast.activated") : t("acc.sup.toast.deactivated"),
        description: supplier.name,
      });
    } catch (e) {
      toast({
        title: t("acc.sup.toast.toggleFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setTogglingSupplierId(null);
    }
  }

  // ----------------------------------------------------------------- render

  const hasPurchaseFilters =
    supplierId !== "all" || paymentStatus !== "all" || orderId !== "all" || from !== "" || to !== "";

  function clearPurchaseFilters() {
    setSupplierId("all");
    setPaymentStatus("all");
    setOrderId("all");
    setFrom("");
    setTo("");
  }

  return (
    <div>
      <PageHeader title={t("acc.sup.title")} description={t("acc.sup.subtitle")} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="purchases">
            <Package className="size-4 mr-1.5" />
            {t("acc.sup.tab.purchases")}
          </TabsTrigger>
          <TabsTrigger value="suppliers">
            <Store className="size-4 mr-1.5" />
            {t("acc.sup.tab.suppliers")}
          </TabsTrigger>
        </TabsList>

        {/* ------------------------------------------------------ purchases tab */}
        <TabsContent value="purchases">
          <CardRise className="mb-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <StatCard label={t("acc.sup.summary.total")} value={formatFCFA(purchases ? purchaseTotal : null)} icon={Package} />
              <StatCard label={t("acc.sup.summary.paid")} value={formatFCFA(purchases ? purchasePaid : null)} icon={Banknote} tone="success" />
              <StatCard
                label={t("acc.sup.summary.unpaid")}
                value={formatFCFA(purchases ? purchaseTotal - purchasePaid : null)}
                icon={Banknote}
                tone="warning"
              />
            </div>
          </CardRise>

          <SectionCard
            title={t("acc.sup.purchases.title")}
            action={
              canManage ? (
                <motion.div {...pressable} className="inline-flex">
                  <Button size="sm" onClick={openNewPurchase}>
                    <Plus className="size-4 mr-1.5" />
                    {t("acc.sup.newPurchase")}
                  </Button>
                </motion.div>
              ) : undefined
            }
            contentClassName="p-0"
          >
            {/* filters */}
            <div className="p-4 border-b space-y-3">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("acc.sup.filter.supplier")}</Label>
                  <Select value={supplierId} onValueChange={setSupplierId}>
                    <SelectTrigger className="w-full min-h-[44px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("common.all")}</SelectItem>
                      {(suppliers ?? []).map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>{t("acc.shared.status")}</Label>
                  <Select value={paymentStatus} onValueChange={setPaymentStatus}>
                    <SelectTrigger className="w-full min-h-[44px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("common.all")}</SelectItem>
                      {PURCHASE_PAYMENT_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {purchasePayLabel(s, lang)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>{t("acc.shared.order")}</Label>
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
                  <Label>{t("acc.shared.from")}</Label>
                  <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="min-h-[44px]" />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("acc.shared.to")}</Label>
                  <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="min-h-[44px]" />
                </div>
              </div>
              {hasPurchaseFilters && (
                <Button variant="ghost" size="sm" onClick={clearPurchaseFilters}>
                  <X className="size-3.5 mr-1" />
                  {t("acc.shared.clearFilters")}
                </Button>
              )}
            </div>

            {purchasesError ? (
              <EmptyState
                icon={AlertTriangle}
                title={t("acc.loadError")}
                description={purchasesError}
                action={
                  <Button variant="outline" size="sm" onClick={() => void loadPurchases()}>
                    {t("common.tryAgain")}
                  </Button>
                }
              />
            ) : purchases === null ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-40 w-full rounded-xl" />
                ))}
              </div>
            ) : purchases.length === 0 ? (
              <EmptyState
                icon={Package}
                title={t("acc.sup.purchases.emptyTitle")}
                description={hasPurchaseFilters ? t("acc.sup.purchases.emptyFiltered") : t("acc.sup.purchases.emptyDesc")}
                action={
                  canManage ? (
                    <Button size="sm" onClick={openNewPurchase}>
                      <Plus className="size-4 mr-1.5" />
                      {t("acc.sup.newPurchase")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="p-4 space-y-3 max-h-[720px] overflow-y-auto">
                {purchases.map((p, i) => (
                  <CardRise key={p.id} index={i}>
                    <div className="rounded-xl border bg-card p-4 w-full max-w-2xl">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm tabular-nums">
                            {p.reference} · {p.supplierName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(p.purchaseDate)}
                            {p.orderNumber ? ` · ${t("acc.shared.order")} ${p.orderNumber}` : ""}
                          </p>
                        </div>
                        <PurchaseStatusBadge status={p.paymentStatus} />
                      </div>

                      <p className="text-sm mt-2">{p.description}</p>
                      <p className="text-xl font-bold tabular-nums mt-1">{formatFCFA(p.totalCost)}</p>
                      <div className="mt-2 space-y-1.5">
                        <Row label={t("acc.sup.purchases.paid")} value={formatFCFA(p.paidAmount)} tone="success" />
                        <Row
                          label={t("acc.shared.outstanding")}
                          value={formatFCFA(Math.max(0, p.totalCost - p.paidAmount))}
                          tone={p.totalCost - p.paidAmount > 0 ? "warning" : "success"}
                        />
                        {p.paymentMethod && (
                          <Row label={t("acc.shared.method")} value={payMethodLabel(p.paymentMethod, lang)} />
                        )}
                      </div>

                      {(p.items?.length ?? 0) > 0 && (
                        <Collapsible className="mt-3">
                          <CollapsibleTrigger className="group flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors min-h-[32px]">
                            <ChevronDown className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
                            {t("acc.sup.purchases.items", { count: p.items?.length ?? 0 })}
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <div className="mt-2 rounded-lg border divide-y">
                              {p.items?.map((it) => (
                                <div key={it.id} className="px-3 py-2 text-sm">
                                  <p className="font-medium">{it.description}</p>
                                  <p className="text-xs text-muted-foreground tabular-nums">
                                    {it.quantity} × {formatFCFA(it.unitPrice)} ={" "}
                                    <span className="font-medium text-foreground">{formatFCFA(it.lineTotal)}</span>
                                  </p>
                                </div>
                              ))}
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {p.hasReceipt && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Paperclip className="size-3.5" />
                            {p.receiptName ?? t("acc.shared.receipt")}
                          </span>
                        )}
                        {canManage && p.paymentStatus !== "PAID" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setPayingPurchase(p);
                              setPayForm({
                                paidAmount: String(p.paidAmount),
                                paymentMethod: p.paymentMethod ?? "CASH",
                              });
                            }}
                          >
                            <Banknote className="size-3.5 mr-1" />
                            {t("acc.sup.purchases.recordPayment")}
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardRise>
                ))}
              </div>
            )}
          </SectionCard>
        </TabsContent>

        {/* ------------------------------------------------------ suppliers tab */}
        <TabsContent value="suppliers">
          <SectionCard
            title={t("acc.sup.suppliers.title")}
            action={
              canManage ? (
                <Button size="sm" onClick={openNewSupplier}>
                  <Plus className="size-4 mr-1.5" />
                  {t("acc.sup.newSupplier")}
                </Button>
              ) : undefined
            }
            contentClassName="p-4"
          >
            {suppliersError ? (
              <EmptyState
                icon={AlertTriangle}
                title={t("acc.loadError")}
                description={suppliersError}
                action={
                  <Button variant="outline" size="sm" onClick={() => void loadSuppliers()}>
                    {t("common.tryAgain")}
                  </Button>
                }
              />
            ) : suppliers === null ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-xl" />
                ))}
              </div>
            ) : suppliers.length === 0 ? (
              <EmptyState
                icon={Store}
                title={t("acc.sup.suppliers.emptyTitle")}
                description={t("acc.sup.suppliers.emptyDesc")}
                action={
                  canManage ? (
                    <Button size="sm" onClick={openNewSupplier}>
                      <Plus className="size-4 mr-1.5" />
                      {t("acc.sup.newSupplier")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-3 max-h-[720px] overflow-y-auto">
                {suppliers.map((s, i) => (
                  <CardRise key={s.id} index={i}>
                    <div className={cn("rounded-xl border bg-card p-4 w-full max-w-2xl", !s.isActive && "opacity-70")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className={cn("font-semibold text-sm", !s.isActive && "line-through")}>{s.name}</p>
                          {s.materials && (
                            <p className="text-xs text-muted-foreground truncate">{s.materials}</p>
                          )}
                        </div>
                        <Badge variant="outline" className="whitespace-nowrap">
                          {s.isActive ? t("acc.cat.active") : t("acc.cat.inactive")}
                        </Badge>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {s.phone && <Row label={t("acc.sup.suppliers.phone")} value={s.phone} />}
                        {s.email && <Row label={t("acc.sup.suppliers.email")} value={s.email} />}
                        {s.address && <Row label={t("acc.sup.suppliers.address")} value={s.address} />}
                        <Row label={t("acc.sup.suppliers.purchases")} value={String(s.purchaseCount)} />
                        <Row label={t("acc.sup.suppliers.totalValue")} value={formatFCFA(s.totalPurchases)} />
                      </div>
                      {canManage && (
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <Button variant="ghost" size="sm" onClick={() => openEditSupplier(s)}>
                            <Pencil className="size-3.5 mr-1" />
                            {t("common.edit")}
                          </Button>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={s.isActive}
                              disabled={togglingSupplierId === s.id}
                              onCheckedChange={(checked) => void toggleSupplierActive(s, checked)}
                              aria-label={t("acc.sup.suppliers.toggleAria", { name: s.name })}
                            />
                            <span className="text-xs text-muted-foreground">{t("acc.cat.active")}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </CardRise>
                ))}
              </div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* ------------------------------------------------ new purchase dialog */}
      <Dialog open={purchaseDialogOpen} onOpenChange={setPurchaseDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("acc.sup.purchaseDialog.title")}</DialogTitle>
            <DialogDescription>{t("acc.sup.purchaseDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>
                {t("acc.sup.suppliers.title")} <span className="text-red-600">*</span>
              </Label>
              <div className="flex gap-2">
                <div className="flex-1">
                  <Select
                    value={purchaseForm.supplierId}
                    onValueChange={(v) => setPurchaseForm((f) => ({ ...f, supplierId: v }))}
                  >
                    <SelectTrigger className="w-full min-h-[44px]">
                      <SelectValue placeholder={t("acc.sup.purchaseDialog.selectSupplier")} />
                    </SelectTrigger>
                    <SelectContent>
                      {activeSuppliers.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px]"
                  onClick={() => {
                    setQuickSupplierForm(emptySupplierForm());
                    setQuickSupplierOpen(true);
                  }}
                >
                  <Plus className="size-4 mr-1" />
                  <span className="whitespace-nowrap">{t("acc.sup.quick.new")}</span>
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pur-date">
                  {t("acc.sup.purchaseDialog.date")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="pur-date"
                  type="date"
                  value={purchaseForm.purchaseDate}
                  onChange={(e) => setPurchaseForm((f) => ({ ...f, purchaseDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("acc.shared.order")}</Label>
                <Select
                  value={purchaseForm.orderId}
                  onValueChange={(v) => setPurchaseForm((f) => ({ ...f, orderId: v }))}
                >
                  <SelectTrigger className="w-full min-h-[44px]">
                    <SelectValue placeholder={t("common.optional")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("acc.exp.dialog.noOrder")}</SelectItem>
                    {(orders ?? []).map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.orderNumber} — {o.customerName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pur-desc">
                {t("acc.shared.description")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="pur-desc"
                maxLength={160}
                value={purchaseForm.description}
                onChange={(e) => setPurchaseForm((f) => ({ ...f, description: e.target.value }))}
                placeholder={t("acc.sup.purchaseDialog.descPlaceholder")}
              />
            </div>

            {/* dynamic items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{t("acc.sup.purchaseDialog.items")}</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPurchaseForm((f) => ({
                      ...f,
                      items: [...f.items, { description: "", quantity: "1", unitPrice: "" }],
                    }))
                  }
                >
                  <Plus className="size-3.5 mr-1" />
                  {t("acc.sup.purchaseDialog.addItem")}
                </Button>
              </div>
              {purchaseForm.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_84px_110px_40px] gap-2 items-center">
                  <Input
                    aria-label={t("acc.sup.purchaseDialog.itemDesc", { index: idx + 1 })}
                    maxLength={120}
                    value={it.description}
                    onChange={(e) =>
                      setPurchaseForm((f) => ({
                        ...f,
                        items: f.items.map((x, i) =>
                          i === idx ? { ...x, description: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder={t("acc.sup.purchaseDialog.itemDescPlaceholder")}
                  />
                  <Input
                    aria-label={t("acc.sup.purchaseDialog.itemQty", { index: idx + 1 })}
                    type="number"
                    min={1}
                    step={1}
                    value={it.quantity}
                    onChange={(e) =>
                      setPurchaseForm((f) => ({
                        ...f,
                        items: f.items.map((x, i) =>
                          i === idx ? { ...x, quantity: e.target.value } : x
                        ),
                      }))
                    }
                  />
                  <Input
                    aria-label={t("acc.sup.purchaseDialog.itemPrice", { index: idx + 1 })}
                    type="number"
                    min={0}
                    step={1}
                    value={it.unitPrice}
                    onChange={(e) =>
                      setPurchaseForm((f) => ({
                        ...f,
                        items: f.items.map((x, i) =>
                          i === idx ? { ...x, unitPrice: e.target.value } : x
                        ),
                      }))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("acc.sup.purchaseDialog.removeItem", { index: idx + 1 })}
                    disabled={purchaseForm.items.length <= 1}
                    onClick={() =>
                      setPurchaseForm((f) => ({
                        ...f,
                        items: f.items.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    <Minus className="size-4" />
                  </Button>
                </div>
              ))}
              <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2">
                <span className="text-sm text-muted-foreground">{t("acc.sup.purchaseDialog.total")}</span>
                <span className="font-semibold tabular-nums">{formatFCFA(itemsTotal)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t("acc.shared.method")}</Label>
                <Select
                  value={purchaseForm.paymentMethod}
                  onValueChange={(v) => setPurchaseForm((f) => ({ ...f, paymentMethod: v }))}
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
                <Label htmlFor="pur-paid">{t("acc.sup.purchases.paid")}</Label>
                <Input
                  id="pur-paid"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={purchaseForm.paidAmount}
                  onChange={(e) => setPurchaseForm((f) => ({ ...f, paidAmount: e.target.value }))}
                  placeholder={t("common.optional")}
                />
              </div>
            </div>
            <ReceiptInput
              value={purchaseForm.receipt}
              onChange={(receipt) => setPurchaseForm((f) => ({ ...f, receipt }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPurchaseDialogOpen(false)} disabled={savingPurchase}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void savePurchase()} disabled={savingPurchase}>
                <Save className="size-4 mr-1.5" />
                {savingPurchase ? t("acc.shared.saving") : t("common.create")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ quick supplier dialog */}
      <Dialog open={quickSupplierOpen} onOpenChange={setQuickSupplierOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.sup.quick.title")}</DialogTitle>
            <DialogDescription>{t("acc.sup.quick.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="qs-name">
                {t("acc.sup.dialog.name")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="qs-name"
                maxLength={120}
                value={quickSupplierForm.name}
                onChange={(e) => setQuickSupplierForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qs-phone">{t("acc.sup.suppliers.phone")}</Label>
                <Input
                  id="qs-phone"
                  maxLength={40}
                  value={quickSupplierForm.phone}
                  onChange={(e) => setQuickSupplierForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder={t("common.optional")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qs-materials">{t("acc.sup.dialog.materials")}</Label>
                <Input
                  id="qs-materials"
                  maxLength={160}
                  value={quickSupplierForm.materials}
                  onChange={(e) => setQuickSupplierForm((f) => ({ ...f, materials: e.target.value }))}
                  placeholder={t("common.optional")}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQuickSupplierOpen(false)} disabled={savingQuickSupplier}>
              {t("common.cancel")}
            </Button>
            <Button onClick={() => void createSupplierQuick()} disabled={savingQuickSupplier}>
              {savingQuickSupplier ? t("acc.shared.saving") : t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ purchase payment dialog */}
      <Dialog open={payingPurchase !== null} onOpenChange={(o) => !o && setPayingPurchase(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.sup.payDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.sup.payDialog.description", {
                reference: payingPurchase?.reference ?? "",
                total: formatFCFA(payingPurchase?.totalCost ?? null),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/40 p-3 text-sm space-y-1">
              <Row label={t("acc.sup.purchases.totalCost")} value={formatFCFA(payingPurchase?.totalCost ?? null)} />
              <Row label={t("acc.sup.purchases.paid")} value={formatFCFA(payingPurchase?.paidAmount ?? null)} tone="success" />
              <Row
                label={t("acc.shared.outstanding")}
                value={formatFCFA(
                  payingPurchase ? Math.max(0, payingPurchase.totalCost - payingPurchase.paidAmount) : null
                )}
                tone="warning"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="purpay-amount">
                {t("acc.sup.payDialog.paidAmount")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="purpay-amount"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={payForm.paidAmount}
                onChange={(e) => setPayForm((f) => ({ ...f, paidAmount: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">{t("acc.sup.payDialog.paidHint")}</p>
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.method")}</Label>
              <PaymentMethodSelect
                value={payForm.paymentMethod}
                onChange={(m) => setPayForm((f) => ({ ...f, paymentMethod: m }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayingPurchase(null)} disabled={savingPayment}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void recordPurchasePayment()} disabled={savingPayment}>
                <Banknote className="size-4 mr-1.5" />
                {savingPayment ? t("acc.shared.saving") : t("acc.sup.purchases.recordPayment")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ supplier dialog */}
      <Dialog open={supplierDialogOpen} onOpenChange={setSupplierDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingSupplier ? t("acc.sup.dialog.editTitle") : t("acc.sup.dialog.newTitle")}
            </DialogTitle>
            <DialogDescription>{t("acc.sup.dialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sup-name">
                {t("acc.sup.dialog.name")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="sup-name"
                maxLength={120}
                value={supplierForm.name}
                onChange={(e) => setSupplierForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-phone">{t("acc.sup.suppliers.phone")}</Label>
                <Input
                  id="sup-phone"
                  maxLength={40}
                  value={supplierForm.phone}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder={t("common.optional")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-email">{t("acc.sup.suppliers.email")}</Label>
                <Input
                  id="sup-email"
                  type="email"
                  maxLength={160}
                  value={supplierForm.email}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder={t("common.optional")}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-address">{t("acc.sup.suppliers.address")}</Label>
              <Input
                id="sup-address"
                maxLength={200}
                value={supplierForm.address}
                onChange={(e) => setSupplierForm((f) => ({ ...f, address: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-materials">{t("acc.sup.dialog.materials")}</Label>
              <Input
                id="sup-materials"
                maxLength={160}
                value={supplierForm.materials}
                onChange={(e) => setSupplierForm((f) => ({ ...f, materials: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-notes">{t("acc.shared.notes")}</Label>
              <Textarea
                id="sup-notes"
                rows={2}
                value={supplierForm.notes}
                onChange={(e) => setSupplierForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSupplierDialogOpen(false)} disabled={savingSupplier}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void saveSupplier()} disabled={savingSupplier}>
                <Save className="size-4 mr-1.5" />
                {savingSupplier ? t("acc.shared.saving") : t("common.save")}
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

export default SuppliersView;

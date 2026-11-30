"use client";

// OSSZ ATELIER — unified order creation wizard: customer + order header +
// garment pieces (with staff assignment) in ONE page with four sections and a
// progress indicator. Submitting creates the order, its production tasks and
// notifications/assignments in a single server transaction.

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { api, ApiClientError } from "../client";
import { can, useAppStore } from "../store";
import { useI18n } from "../i18n/use-i18n";
import { categoryLabel, priorityLabel } from "../i18n/core";
import type { Customer, CreateOrderPayload, UserRecord } from "../types";
import { EmptyState, PageHeader } from "../ui-bits";
import { CardRise, pressable } from "../motion-bits";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PRIORITIES, TASK_CATEGORIES } from "@/lib/atelier/constants";
import { formatDate } from "@/lib/format";
import {
  ArrowLeft,
  Ban,
  Check,
  ClipboardList,
  FileText,
  Loader2,
  Plus,
  Save,
  Scissors,
  Trash2,
  UserRound,
} from "lucide-react";

const NONE = "none"; // sentinel for "leave unassigned"

type PieceRow = {
  garmentPiece: string;
  category: string;
  quantity: string;
  instructions: string;
  deadline: string; // yyyy-mm-dd input value
  priority: string;
  assignedStaffId: string; // NONE sentinel or staff id
};

type CustomerForm = {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
};

const EMPTY_CUSTOMER: CustomerForm = { name: "", phone: "", email: "", address: "", notes: "" };

function makePieceRow(): PieceRow {
  return {
    garmentPiece: "",
    category: "FULL",
    quantity: "1",
    instructions: "",
    deadline: "",
    priority: "NORMAL",
    assignedStaffId: NONE,
  };
}

const SECTION_IDS = ["section-customer", "section-order", "section-pieces", "section-review"] as const;

export function OrderCreateView() {
  const user = useAppStore((s) => s.user);
  const navigate = useAppStore((s) => s.navigate);
  const openOrder = useAppStore((s) => s.openOrder);
  const { toast } = useToast();
  const { t, lang } = useI18n();
  const canManage = can(user, "orders.manage");

  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [staff, setStaff] = useState<UserRecord[]>([]);
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [customerId, setCustomerId] = useState("");
  const [nc, setNc] = useState<CustomerForm>(EMPTY_CUSTOMER);

  const [orderNumber, setOrderNumber] = useState("");
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [deliveryDate, setDeliveryDate] = useState("");
  const [description, setDescription] = useState("");
  const [garmentCategory, setGarmentCategory] = useState("");
  const [priority, setPriority] = useState("NORMAL");
  const [totalValue, setTotalValue] = useState("");
  const [instructions, setInstructions] = useState("");
  const [notes, setNotes] = useState("");

  const [pieces, setPieces] = useState<PieceRow[]>([makePieceRow()]);
  const [submitting, setSubmitting] = useState<"save" | "draft" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!canManage) return;
    api
      .get<{ customers: Customer[] }>("/api/atelier/customers")
      .then((res) => setCustomers(res.customers ?? []))
      .catch(() => setCustomers([]));
    api
      .get<{ users: UserRecord[] }>("/api/atelier/users?role=STAFF")
      .then((res) => setStaff((res.users ?? []).filter((u) => u.isActive)))
      .catch(() => {
        // Staff options stay empty; pieces can still be left unassigned.
      });
  }, [canManage]);

  const updatePiece = useCallback((index: number, patch: Partial<PieceRow>) => {
    setPieces((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }, []);

  const totalQuantity = useMemo(
    () => pieces.reduce((sum, p) => sum + (Number.parseInt(p.quantity, 10) || 0), 0),
    [pieces]
  );

  // ---- Section completion (progress indicator) -----------------------------
  const customerComplete =
    customerMode === "existing" ? !!customerId : !!nc.name.trim() && !!nc.phone.trim();
  const orderComplete =
    !!orderNumber.trim() && !!orderDate && !!description.trim() && !!garmentCategory.trim();
  const piecesComplete =
    pieces.length > 0 && pieces.every((p) => p.garmentPiece.trim().length > 0);
  const steps = [
    { key: "customer", label: t("oc.step.customer"), done: customerComplete },
    { key: "order", label: t("oc.step.order"), done: orderComplete },
    { key: "pieces", label: t("oc.step.pieces"), done: piecesComplete },
    { key: "review", label: t("oc.step.review"), done: customerComplete && orderComplete && piecesComplete },
  ];

  function scrollToSection(index: number) {
    document.getElementById(SECTION_IDS[index])?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---- Validation & submit ----------------------------------------------------
  function buildPayload(draft: boolean): CreateOrderPayload | string {
    if (!orderNumber.trim()) return t("oc.errOrderNumber");
    if (!orderDate) return t("oc.errOrderDate");
    if (!description.trim()) return t("oc.errDescription");
    if (!garmentCategory.trim()) return t("oc.errCategory");
    if (customerMode === "existing" && !customerId) return t("oc.errCustomerSelect");
    if (customerMode === "new" && (!nc.name.trim() || !nc.phone.trim())) {
      return t("oc.errNewCustomer");
    }
    for (const p of pieces) {
      if (!p.garmentPiece.trim()) return t("oc.errPieceName");
      const qty = Number.parseInt(p.quantity, 10);
      if (!Number.isFinite(qty) || qty < 1 || qty > 500) return t("oc.errQuantity");
    }
    if (totalValue.trim() !== "") {
      const value = Number.parseInt(totalValue, 10);
      if (!Number.isFinite(value) || value < 0 || value > 100_000_000) {
        return t("oc.errTotalValue");
      }
    }

    const payload: CreateOrderPayload = {
      orderNumber: orderNumber.trim(),
      orderDate: new Date(`${orderDate}T00:00:00`).toISOString(),
      expectedDeliveryDate: deliveryDate
        ? new Date(`${deliveryDate}T00:00:00`).toISOString()
        : null,
      description: description.trim(),
      garmentCategory: garmentCategory.trim(),
      priority,
      draft,
      ...(customerMode === "existing"
        ? { customerId }
        : {
            newCustomer: {
              name: nc.name.trim(),
              phone: nc.phone.trim(),
              ...(nc.email.trim() ? { email: nc.email.trim() } : {}),
              ...(nc.address.trim() ? { address: nc.address.trim() } : {}),
              ...(nc.notes.trim() ? { notes: nc.notes.trim() } : {}),
            },
          }),
      ...(totalValue.trim() !== ""
        ? { totalValue: Number.parseInt(totalValue, 10) }
        : { totalValue: null }),
      ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      pieces: pieces.map((p) => ({
        garmentPiece: p.garmentPiece.trim(),
        category: p.category,
        quantity: Number.parseInt(p.quantity, 10),
        ...(p.instructions.trim() ? { instructions: p.instructions.trim() } : {}),
        ...(p.deadline ? { deadline: new Date(`${p.deadline}T00:00:00`).toISOString() } : {}),
        priority: p.priority,
        ...(p.assignedStaffId !== NONE ? { assignedStaffId: p.assignedStaffId } : {}),
      })),
    };
    return payload;
  }

  async function submit(draft: boolean) {
    const payload = buildPayload(draft);
    if (typeof payload === "string") {
      setFormError(payload);
      toast({ title: t("oc.createFailed"), description: payload, variant: "destructive" });
      return;
    }
    setSubmitting(draft ? "draft" : "save");
    setFormError(null);
    try {
      const res = await api.post<{ order: { id: string; orderNumber: string } }>(
        "/api/atelier/orders",
        payload
      );
      toast({
        title: draft ? t("oc.draftToast") : t("oc.createdToast"),
        description: draft
          ? t("oc.draftToastDesc", { number: res.order.orderNumber })
          : t("oc.createdToastDesc", { number: res.order.orderNumber, pieces: pieces.length }),
      });
      openOrder(res.order.id);
    } catch (e) {
      const message =
        e instanceof ApiClientError
          ? e.details?.issues?.[0]?.message ?? e.message
          : e instanceof Error
            ? e.message
            : t("common.somethingWrong");
      setFormError(message);
      toast({ title: t("oc.createFailed"), description: message, variant: "destructive" });
    } finally {
      setSubmitting(null);
    }
  }

  // ---- Guard ------------------------------------------------------------------
  if (!canManage) {
    return (
      <EmptyState
        icon={Ban}
        title={t("tc.notAuthorized")}
        description={t("tc.notAuthorizedDesc")}
        action={
          <Button variant="outline" size="sm" onClick={() => navigate("orders")}>
            <ArrowLeft className="size-4" />
            {t("oc.back")}
          </Button>
        }
      />
    );
  }

  const staffName = (id: string) => staff.find((u) => u.id === id)?.name ?? NONE;

  return (
    <div>
      <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={() => navigate("orders")}>
        <ArrowLeft className="size-4" />
        {t("oc.back")}
      </Button>
      <PageHeader title={t("oc.title")} description={t("oc.subtitle")} />

      {/* ---- Progress indicator ---- */}
      <nav
        aria-label={t("oc.progressLabel")}
        className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {steps.map((step, i) => (
          <button
            key={step.key}
            type="button"
            onClick={() => scrollToSection(i)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
              step.done
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "bg-muted/40 text-muted-foreground"
            } hover:border-primary/40`}
          >
            {step.done ? <Check className="size-3.5" /> : <span aria-hidden>{i + 1}</span>}
            <span className="truncate">{step.label}</span>
            <span className="sr-only">{step.done ? t("common.yes") : t("common.no")}</span>
          </button>
        ))}
      </nav>

      <div className="space-y-4 pb-2">
        {/* ============================ SECTION A — customer ============================ */}
        <CardRise index={0}>
          <Card id="section-customer" className="shadow-sm scroll-mt-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <UserRound className="size-4 text-primary" />
                {t("oc.sectionCustomer")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {customers === null ? (
                <div className="space-y-3">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                <>
                  <RadioGroup
                    value={customerMode}
                    onValueChange={(v) => setCustomerMode(v as "existing" | "new")}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <label
                      htmlFor="cust-existing"
                      className="flex flex-1 min-h-11 items-center gap-2 rounded-lg border p-3 cursor-pointer has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5"
                    >
                      <RadioGroupItem value="existing" id="cust-existing" />
                      <span className="text-sm font-medium">{t("oc.customerModeExisting")}</span>
                    </label>
                    <label
                      htmlFor="cust-new"
                      className="flex flex-1 min-h-11 items-center gap-2 rounded-lg border p-3 cursor-pointer has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5"
                    >
                      <RadioGroupItem value="new" id="cust-new" />
                      <span className="text-sm font-medium">{t("oc.customerModeNew")}</span>
                    </label>
                  </RadioGroup>

                  {customerMode === "existing" ? (
                    <div className="grid gap-1.5">
                      <Label htmlFor="order-customer">{t("oc.selectCustomer")}</Label>
                      <Select value={customerId} onValueChange={setCustomerId}>
                        <SelectTrigger id="order-customer" className="min-h-11">
                          <SelectValue
                            placeholder={
                              customers.length
                                ? t("oc.selectCustomerPlaceholder")
                                : t("oc.loadingCustomers")
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {customers.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} — {c.phone}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 rounded-lg border p-3">
                      <p className="sm:col-span-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        {t("oc.newCustomerDetails")}
                      </p>
                      <div className="grid gap-1.5">
                        <Label htmlFor="nc-name">{t("oc.ncName")}</Label>
                        <Input
                          id="nc-name"
                          value={nc.name}
                          onChange={(e) => setNc({ ...nc, name: e.target.value })}
                          maxLength={120}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="nc-phone">{t("oc.ncPhone")}</Label>
                        <Input
                          id="nc-phone"
                          value={nc.phone}
                          onChange={(e) => setNc({ ...nc, phone: e.target.value })}
                          maxLength={40}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="nc-email">{t("oc.ncEmail")}</Label>
                        <Input
                          id="nc-email"
                          type="email"
                          value={nc.email}
                          onChange={(e) => setNc({ ...nc, email: e.target.value })}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="nc-address">{t("oc.ncAddress")}</Label>
                        <Input
                          id="nc-address"
                          value={nc.address}
                          onChange={(e) => setNc({ ...nc, address: e.target.value })}
                          maxLength={300}
                        />
                      </div>
                      <div className="grid gap-1.5 sm:col-span-2">
                        <Label htmlFor="nc-notes">{t("oc.ncNotes")}</Label>
                        <Textarea
                          id="nc-notes"
                          rows={2}
                          value={nc.notes}
                          onChange={(e) => setNc({ ...nc, notes: e.target.value })}
                          maxLength={2000}
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </CardRise>

        {/* ============================ SECTION B — order info ============================ */}
        <CardRise index={1}>
          <Card id="section-order" className="shadow-sm scroll-mt-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="size-4 text-primary" />
                {t("oc.sectionOrder")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="order-number">{t("oc.fieldOrderNumber")}</Label>
                  <Input
                    id="order-number"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder={t("oc.numberPlaceholder")}
                    maxLength={50}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="order-priority">{t("oc.fieldPriority")}</Label>
                  <Select value={priority} onValueChange={setPriority}>
                    <SelectTrigger id="order-priority" className="min-h-11">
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
                  <Label htmlFor="order-date">{t("oc.fieldOrderDate")}</Label>
                  <Input
                    id="order-date"
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="order-delivery">{t("oc.fieldDelivery")}</Label>
                  <Input
                    id="order-delivery"
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="order-desc">{t("oc.fieldDescription")}</Label>
                  <Input
                    id="order-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t("oc.descPlaceholder")}
                    maxLength={500}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="order-category">{t("oc.fieldCategory")}</Label>
                  <Input
                    id="order-category"
                    value={garmentCategory}
                    onChange={(e) => setGarmentCategory(e.target.value)}
                    placeholder={t("oc.categoryPlaceholder")}
                    maxLength={80}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="order-value">{t("oc.fieldTotalValue")}</Label>
                  <Input
                    id="order-value"
                    type="number"
                    min={0}
                    max={100000000}
                    step={1}
                    value={totalValue}
                    onChange={(e) => setTotalValue(e.target.value)}
                    placeholder={t("oc.totalValuePlaceholder")}
                  />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="order-instructions">{t("oc.fieldInstructions")}</Label>
                  <Textarea
                    id="order-instructions"
                    rows={3}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder={t("oc.instructionsPlaceholder")}
                    maxLength={4000}
                  />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="order-notes">{t("oc.fieldNotes")}</Label>
                  <Textarea
                    id="order-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t("oc.notesPlaceholder")}
                    maxLength={4000}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </CardRise>

        {/* ============================ SECTION C — pieces ============================ */}
        <CardRise index={2}>
          <Card id="section-pieces" className="shadow-sm scroll-mt-4">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Scissors className="size-4 text-primary" aria-hidden />
                  {t("oc.sectionPieces")}
                </CardTitle>
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={() => setPieces((rows) => [...rows, makePieceRow()])}
                  disabled={pieces.length >= 50}
                >
                  <Plus className="size-4" />
                  {t("oc.addPiece")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("oc.piecesHint")}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {pieces.map((row, i) => (
                <div key={i} className="rounded-lg border p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{t("oc.pieceNumber", { number: i + 1 })}</p>
                    {pieces.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11 text-muted-foreground hover:text-destructive"
                        onClick={() => setPieces((rows) => rows.filter((_, j) => j !== i))}
                        aria-label={t("oc.removePiece", { number: i + 1 })}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor={`piece-${i}`}>{t("oc.pieceName")}</Label>
                      <Input
                        id={`piece-${i}`}
                        placeholder={t("oc.pieceNamePlaceholder")}
                        value={row.garmentPiece}
                        onChange={(e) => updatePiece(i, { garmentPiece: e.target.value })}
                        maxLength={100}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("oc.pieceCategory")}</Label>
                      <Select
                        value={row.category}
                        onValueChange={(v) => updatePiece(i, { category: v })}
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
                    <div className="space-y-1.5">
                      <Label htmlFor={`qty-${i}`}>{t("oc.pieceQuantity")}</Label>
                      <Input
                        id={`qty-${i}`}
                        type="number"
                        min={1}
                        max={500}
                        step={1}
                        className="min-h-11"
                        value={row.quantity}
                        onChange={(e) => updatePiece(i, { quantity: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("oc.piecePriority")}</Label>
                      <Select
                        value={row.priority}
                        onValueChange={(v) => updatePiece(i, { priority: v })}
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
                    <div className="space-y-1.5">
                      <Label htmlFor={`deadline-${i}`}>{t("oc.pieceDeadline")}</Label>
                      <Input
                        id={`deadline-${i}`}
                        type="date"
                        className="min-h-11"
                        value={row.deadline}
                        onChange={(e) => updatePiece(i, { deadline: e.target.value })}
                        aria-describedby={`deadline-hint-${i}`}
                      />
                      <p id={`deadline-hint-${i}`} className="text-xs text-muted-foreground">
                        {t("oc.pieceDeadlineHint")}
                      </p>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>{t("oc.pieceStaff")}</Label>
                      <Select
                        value={row.assignedStaffId}
                        onValueChange={(v) => updatePiece(i, { assignedStaffId: v })}
                      >
                        <SelectTrigger className="min-h-11 w-full" aria-label={t("oc.pieceStaff")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>{t("oc.leaveUnassigned")}</SelectItem>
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
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor={`instr-${i}`}>{t("oc.pieceInstructions")}</Label>
                      <Textarea
                        id={`instr-${i}`}
                        rows={2}
                        placeholder={t("oc.pieceInstructionsPlaceholder")}
                        value={row.instructions}
                        onChange={(e) => updatePiece(i, { instructions: e.target.value })}
                        maxLength={2000}
                      />
                    </div>
                  </div>
                </div>
              ))}

              {/* ---- Live piece summary ---- */}
              <div className="rounded-lg border bg-muted/30 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                  {t("oc.pieceSummary")}
                </p>
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted-foreground uppercase tracking-wide">
                        <th className="py-1 pr-3 font-medium">{t("oc.summaryPiece")}</th>
                        <th className="py-1 pr-3 font-medium">{t("oc.summaryStaff")}</th>
                        <th className="py-1 pr-3 font-medium text-right">{t("oc.summaryQty")}</th>
                        <th className="py-1 font-medium">{t("oc.summaryDeadline")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {pieces.map((p, i) => (
                        <tr key={i}>
                          <td className="py-1.5 pr-3 font-medium">{p.garmentPiece || "—"}</td>
                          <td className="py-1.5 pr-3 text-muted-foreground">
                            {p.assignedStaffId !== NONE ? staffName(p.assignedStaffId) : t("oc.summaryUnassigned")}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{p.quantity || "—"}</td>
                          <td className="py-1.5 text-muted-foreground">{p.deadline ? formatDate(p.deadline) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="sm:hidden space-y-1 text-sm">
                  {pieces.map((p, i) => (
                    <li key={i} className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate">{p.garmentPiece || "—"}</span>
                      <span className="text-muted-foreground truncate">
                        {p.assignedStaffId !== NONE ? staffName(p.assignedStaffId) : t("oc.summaryUnassigned")}
                        <span className="tabular-nums"> · ×{p.quantity || "—"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground mt-2">
                  {t("oc.summaryTotal", { count: totalQuantity })}
                </p>
              </div>
            </CardContent>
          </Card>
        </CardRise>

        {/* ============================ SECTION D — review ============================ */}
        <CardRise index={3}>
          <Card id="section-review" className="shadow-sm scroll-mt-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <ClipboardList className="size-4 text-primary" />
                {t("oc.sectionReview")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-4 md:grid-cols-4">
                <div className="col-span-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t("oc.reviewCustomer")}
                  </p>
                  <p className="text-sm font-medium mt-0.5 truncate">
                    {customerMode === "existing"
                      ? customers?.find((c) => c.id === customerId)?.name ?? "—"
                      : nc.name || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t("oc.reviewOrderRef")}
                  </p>
                  <p className="text-sm font-medium mt-0.5 truncate">{orderNumber || "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t("oc.reviewDelivery")}
                  </p>
                  <p className="text-sm mt-0.5">{deliveryDate ? formatDate(deliveryDate) : "—"}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t("oc.reviewValue")}
                  </p>
                  <p className="text-sm font-medium mt-0.5 tabular-nums">
                    {totalValue.trim() !== "" ? `${Number.parseInt(totalValue, 10).toLocaleString()} FCFA` : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {t("oc.reviewPieces")}
                  </p>
                  <p className="text-sm font-medium mt-0.5">
                    {pieces.length} · {totalQuantity} pcs
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t("oc.reviewPieces")}
                </p>
                <ul className="text-sm divide-y rounded-lg border">
                  {pieces.map((p, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="font-medium truncate">{p.garmentPiece || "—"}</span>
                      <span className="flex items-center gap-2 text-muted-foreground truncate">
                        <Badge variant="outline" className="whitespace-nowrap">
                          {categoryLabel(p.category, lang)}
                        </Badge>
                        <span className="truncate">
                          {p.assignedStaffId !== NONE ? staffName(p.assignedStaffId) : t("oc.summaryUnassigned")}
                        </span>
                        <span className="tabular-nums whitespace-nowrap">×{p.quantity || "—"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <Separator />

              {formError && (
                <p role="alert" className="text-sm font-medium text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <motion.div {...pressable}>
                  <Button
                    variant="outline"
                    className="min-h-11 w-full sm:w-auto"
                    onClick={() => submit(true)}
                    disabled={submitting !== null}
                  >
                    {submitting === "draft" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    {t("oc.submitDraft")}
                  </Button>
                </motion.div>
                <motion.div {...pressable}>
                  <Button
                    className="min-h-11 w-full sm:w-auto"
                    onClick={() => submit(false)}
                    disabled={submitting !== null}
                  >
                    {submitting === "save" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Check className="size-4" />
                    )}
                    {t("oc.submitAssign")}
                  </Button>
                </motion.div>
              </div>
              <p className="text-xs text-muted-foreground">{t("oc.draftHint")}</p>
            </CardContent>
          </Card>
        </CardRise>
      </div>
    </div>
  );
}

export default OrderCreateView;

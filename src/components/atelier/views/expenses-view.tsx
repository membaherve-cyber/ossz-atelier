"use client";

// OSSZ ATELIER — expenses view (accounting module).
// Tab 1: expense register with the DRAFT → PENDING → APPROVED → PAID workflow
// (approve/reject reserved to Management, accounting.approve). Tab 2: expense
// category management (grouped list, create/edit, activate/deactivate).
// Receipts are read client-side as data URLs (image, ≤ 700 KB).

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import { motion } from "framer-motion";
import { api, qs } from "../client";
import { expenseGroupLabel, expenseStatusLabel, payMethodLabel } from "../i18n/core";
import { useI18n } from "../i18n/use-i18n";
import { can, useAppStore } from "../store";
import { CardRise, pressable } from "../motion-bits";
import type { ExpenseCategoryRow, ExpenseRow } from "../types";
import { EmptyState, PageHeader, SectionCard } from "../ui-bits";
import { PaymentMethodSelect, todayIsoDate, useOrders } from "./income-view";
import { useStaffOptions } from "./payroll-view";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { EXPENSE_GROUPS, EXPENSE_STATUSES } from "@/lib/atelier/constants";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  Pencil,
  Paperclip,
  Plus,
  Receipt,
  Save,
  Search,
  Send,
  Tags,
  X,
  XCircle,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Shared receipt input (also used by the suppliers/purchases view)
// ---------------------------------------------------------------------------

export type ReceiptState = { receiptData: string | null; receiptName: string | null };

export const EMPTY_RECEIPT: ReceiptState = { receiptData: null, receiptName: null };

/** File input reading an image receipt as a data URL (≤ 700 KB). */
export function ReceiptInput({
  value,
  onChange,
}: {
  value: ReceiptState;
  onChange: (value: ReceiptState) => void;
}) {
  const { toast } = useToast();
  const { t } = useI18n();

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({
        title: t("acc.shared.receiptImageOnly"),
        description: file.name,
        variant: "destructive",
      });
      return;
    }
    if (file.size > 700 * 1024) {
      toast({
        title: t("acc.shared.receiptTooLarge"),
        description: t("acc.shared.receiptTooLargeDesc", { size: `${Math.round(file.size / 1024)}` }),
        variant: "destructive",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      onChange({ receiptData: String(reader.result ?? ""), receiptName: file.name });
    reader.onerror = () =>
      toast({
        title: t("acc.shared.receiptReadFailed"),
        description: file.name,
        variant: "destructive",
      });
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-1.5">
      <Label>{t("acc.shared.receipt")}</Label>
      {value.receiptName ? (
        <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 min-h-[44px]">
          <span className="flex items-center gap-2 min-w-0 text-sm">
            <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{value.receiptName}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(EMPTY_RECEIPT)}
            aria-label={t("acc.shared.remove")}
          >
            <X className="size-3.5 mr-1" />
            {t("acc.shared.remove")}
          </Button>
        </div>
      ) : (
        <Input
          type="file"
          accept="image/*"
          onChange={pick}
          aria-label={t("acc.shared.receipt")}
          className="min-h-[44px]"
        />
      )}
      <p className="text-xs text-muted-foreground">{t("acc.shared.receiptHint")}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Local presentational bits
// ---------------------------------------------------------------------------

const EXPENSE_STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-stone-100 text-stone-600 border-stone-300",
  PENDING: "bg-amber-50 text-amber-800 border-amber-300",
  APPROVED: "bg-teal-50 text-teal-800 border-teal-300",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-300",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-300",
};

function ExpenseStatusBadge({ status }: { status: string }) {
  const { lang } = useI18n();
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", EXPENSE_STATUS_STYLES[status] ?? "")}>
      {expenseStatusLabel(status, lang)}
    </Badge>
  );
}

function ReceiptIndicator({ expense, onOpen }: { expense: ExpenseRow; onOpen: () => void }) {
  const { t } = useI18n();
  if (!expense.hasReceipt) return <span className="text-muted-foreground text-sm">—</span>;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline max-w-[160px]"
      aria-label={t("acc.exp.receipt.view")}
    >
      <Paperclip className="size-3.5 shrink-0" />
      <span className="truncate">{expense.receiptName ?? t("acc.exp.receipt.attached")}</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Form states
// ---------------------------------------------------------------------------

type ExpenseForm = {
  categoryId: string;
  description: string;
  amount: string;
  dateIncurred: string;
  paymentDate: string;
  paymentMethod: string;
  payee: string;
  orderId: string;
  staffId: string;
  status: string;
  remarks: string;
  receipt: ReceiptState;
};

function emptyExpenseForm(): ExpenseForm {
  return {
    categoryId: "",
    description: "",
    amount: "",
    dateIncurred: todayIsoDate(),
    paymentDate: "",
    paymentMethod: "none",
    payee: "",
    orderId: "none",
    staffId: "none",
    status: "DRAFT",
    remarks: "",
    receipt: EMPTY_RECEIPT,
  };
}

type CategoryForm = { name: string; group: string; description: string };

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function ExpensesView() {
  const user = useAppStore((s) => s.user);
  const { toast } = useToast();
  const { t, lang } = useI18n();
  const canManage = can(user, "accounting.manage");
  const canApprove = can(user, "accounting.approve");

  const [tab, setTab] = useState("expenses");

  const { orders } = useOrders();
  const { staff } = useStaffOptions();

  const [expenses, setExpenses] = useState<ExpenseRow[] | null>(null);
  const [expensesError, setExpensesError] = useState<string | null>(null);

  const [categories, setCategories] = useState<ExpenseCategoryRow[] | null>(null);

  // filters
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // expense dialog (create / edit)
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRow | null>(null);
  const [expenseForm, setExpenseForm] = useState<ExpenseForm>(emptyExpenseForm);
  const [savingExpense, setSavingExpense] = useState(false);

  // state machine actions
  const [confirmApprove, setConfirmApprove] = useState<ExpenseRow | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<ExpenseRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectBusy, setRejectBusy] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [markPaidExpense, setMarkPaidExpense] = useState<ExpenseRow | null>(null);
  const [markPaidBusy, setMarkPaidBusy] = useState(false);
  const [markPaidState, setMarkPaidState] = useState({ paymentDate: todayIsoDate(), paymentMethod: "CASH" });

  // receipt viewer
  const [receiptExpense, setReceiptExpense] = useState<ExpenseRow | null>(null);

  // category dialog
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ExpenseCategoryRow | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryForm>({ name: "", group: "OTHER", description: "" });
  const [savingCategory, setSavingCategory] = useState(false);
  const [togglingCategoryId, setTogglingCategoryId] = useState<string | null>(null);

  // ------------------------------------------------------------------ loaders

  const loadExpenses = useCallback(async () => {
    setExpensesError(null);
    try {
      const res = await api.get<{ expenses: ExpenseRow[] }>(
        `/api/atelier/accounting/expenses${qs({
          search,
          categoryId: categoryId === "all" ? "" : categoryId,
          status: status === "all" ? "" : status,
          from,
          to,
        })}`
      );
      setExpenses(res.expenses ?? []);
    } catch (e) {
      setExpensesError(e instanceof Error ? e.message : t("acc.loadError"));
      setExpenses([]);
    }
  }, [search, categoryId, status, from, to, t]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.get<{ categories: ExpenseCategoryRow[] }>(
        "/api/atelier/accounting/expense-categories"
      );
      setCategories(res.categories ?? []);
    } catch {
      setCategories([]);
    }
  }, []);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // debounce search
  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const activeCategories = useMemo(
    () => (categories ?? []).filter((c) => c.isActive),
    [categories]
  );
  const grouped = useMemo(() => {
    const map = new Map<string, ExpenseCategoryRow[]>();
    for (const c of categories ?? []) {
      const list = map.get(c.group) ?? [];
      list.push(c);
      map.set(c.group, list);
    }
    return map;
  }, [categories]);

  const hasFilters =
    search !== "" || categoryId !== "all" || status !== "all" || from !== "" || to !== "";

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setCategoryId("all");
    setStatus("all");
    setFrom("");
    setTo("");
  }

  // ------------------------------------------------------- expense mutations

  function openNewExpense() {
    setEditingExpense(null);
    setExpenseForm(emptyExpenseForm());
    setExpenseDialogOpen(true);
  }

  function openEditExpense(expense: ExpenseRow) {
    setEditingExpense(expense);
    setExpenseForm({
      categoryId: expense.categoryId,
      description: expense.description,
      amount: String(expense.amount),
      dateIncurred: expense.dateIncurred.slice(0, 10),
      paymentDate: expense.paymentDate ? expense.paymentDate.slice(0, 10) : "",
      paymentMethod: expense.paymentMethod ?? "none",
      payee: expense.payee ?? "",
      orderId: expense.orderId ?? "none",
      staffId: expense.staffId ?? "none",
      status: expense.status === "DRAFT" ? "DRAFT" : expense.status,
      remarks: expense.remarks ?? "",
      receipt: EMPTY_RECEIPT,
    });
    setExpenseDialogOpen(true);
  }

  async function saveExpense() {
    if (!expenseForm.categoryId) {
      toast({
        title: t("acc.exp.toast.categoryTitle"),
        description: t("acc.exp.toast.categoryDesc"),
        variant: "destructive",
      });
      return;
    }
    const description = expenseForm.description.trim();
    if (description.length < 2) {
      toast({
        title: t("acc.exp.toast.descriptionTitle"),
        description: t("acc.exp.toast.descriptionDesc"),
        variant: "destructive",
      });
      return;
    }
    const amount = Number(expenseForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      toast({
        title: t("acc.exp.toast.amountTitle"),
        description: t("acc.exp.toast.amountDesc"),
        variant: "destructive",
      });
      return;
    }
    if (!expenseForm.dateIncurred) {
      toast({
        title: t("acc.exp.toast.dateTitle"),
        description: t("acc.exp.toast.dateDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingExpense(true);
    try {
      const payload = {
        categoryId: expenseForm.categoryId,
        description,
        amount,
        dateIncurred: expenseForm.dateIncurred,
        ...(expenseForm.paymentDate ? { paymentDate: expenseForm.paymentDate } : {}),
        ...(expenseForm.paymentMethod !== "none" ? { paymentMethod: expenseForm.paymentMethod } : {}),
        ...(expenseForm.payee.trim() ? { payee: expenseForm.payee.trim() } : {}),
        ...(expenseForm.orderId !== "none" ? { orderId: expenseForm.orderId } : {}),
        ...(expenseForm.staffId !== "none" ? { staffId: expenseForm.staffId } : {}),
        ...(expenseForm.remarks.trim() ? { remarks: expenseForm.remarks.trim() } : {}),
        ...(expenseForm.receipt.receiptData
          ? { receiptData: expenseForm.receipt.receiptData, receiptName: expenseForm.receipt.receiptName }
          : {}),
      };
      if (editingExpense) {
        await api.patch(`/api/atelier/accounting/expenses/${editingExpense.id}`, {
          action: "update",
          ...payload,
          orderId: expenseForm.orderId === "none" ? null : expenseForm.orderId,
          staffId: expenseForm.staffId === "none" ? null : expenseForm.staffId,
        });
        toast({
          title: t("acc.exp.toast.updated"),
          description: t("acc.exp.toast.updatedDesc", { reference: editingExpense.reference }),
        });
      } else {
        await api.post("/api/atelier/accounting/expenses", {
          ...payload,
          status: expenseForm.status,
        });
        toast({
          title: t("acc.exp.toast.created"),
          description: t("acc.exp.toast.createdDesc", { amount: formatFCFA(amount) }),
        });
      }
      setExpenseDialogOpen(false);
      await loadExpenses();
    } catch (e) {
      toast({
        title: t("acc.exp.toast.saveFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingExpense(false);
    }
  }

  async function submitExpense(expense: ExpenseRow) {
    setSubmittingId(expense.id);
    try {
      await api.patch(`/api/atelier/accounting/expenses/${expense.id}`, { action: "submit" });
      toast({
        title: t("acc.exp.toast.submitted"),
        description: t("acc.exp.toast.submittedDesc", { reference: expense.reference }),
      });
      await loadExpenses();
    } catch (e) {
      toast({
        title: t("acc.exp.toast.submitFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSubmittingId(null);
    }
  }

  async function approveExpense() {
    if (!confirmApprove) return;
    setApprovingId(confirmApprove.id);
    try {
      await api.patch(`/api/atelier/accounting/expenses/${confirmApprove.id}`, { action: "approve" });
      toast({
        title: t("acc.exp.toast.approved"),
        description: t("acc.exp.toast.approvedDesc", { reference: confirmApprove.reference }),
      });
      setConfirmApprove(null);
      await loadExpenses();
    } catch (e) {
      toast({
        title: t("acc.exp.toast.approveFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setApprovingId(null);
    }
  }

  async function rejectExpense() {
    if (!rejecting) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      toast({
        title: t("acc.exp.toast.reasonTitle"),
        description: t("acc.exp.toast.reasonDesc"),
        variant: "destructive",
      });
      return;
    }
    setRejectBusy(true);
    try {
      await api.patch(`/api/atelier/accounting/expenses/${rejecting.id}`, {
        action: "reject",
        remarks: reason,
      });
      toast({
        title: t("acc.exp.toast.rejected"),
        description: t("acc.exp.toast.rejectedDesc", { reference: rejecting.reference }),
      });
      setRejecting(null);
      setRejectReason("");
      await loadExpenses();
    } catch (e) {
      toast({
        title: t("acc.exp.toast.rejectFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setRejectBusy(false);
    }
  }

  async function markExpensePaid() {
    if (!markPaidExpense) return;
    if (!markPaidState.paymentDate) {
      toast({
        title: t("acc.exp.toast.dateTitle"),
        description: t("acc.exp.toast.dateDesc"),
        variant: "destructive",
      });
      return;
    }
    setMarkPaidBusy(true);
    try {
      await api.patch(`/api/atelier/accounting/expenses/${markPaidExpense.id}`, {
        action: "markPaid",
        paymentDate: markPaidState.paymentDate,
        paymentMethod: markPaidState.paymentMethod,
      });
      toast({
        title: t("acc.exp.toast.paid"),
        description: t("acc.exp.toast.paidDesc", {
          reference: markPaidExpense.reference,
          amount: formatFCFA(markPaidExpense.amount),
        }),
      });
      setMarkPaidExpense(null);
      await loadExpenses();
    } catch (e) {
      toast({
        title: t("acc.exp.toast.paidFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setMarkPaidBusy(false);
    }
  }

  // ------------------------------------------------------ category mutations

  function openNewCategory() {
    setEditingCategory(null);
    setCategoryForm({ name: "", group: "OTHER", description: "" });
    setCategoryDialogOpen(true);
  }

  function openEditCategory(category: ExpenseCategoryRow) {
    setEditingCategory(category);
    setCategoryForm({
      name: category.name,
      group: category.group,
      description: category.description ?? "",
    });
    setCategoryDialogOpen(true);
  }

  async function saveCategory() {
    const name = categoryForm.name.trim();
    if (name.length < 2) {
      toast({
        title: t("acc.cat.toast.nameTitle"),
        description: t("acc.cat.toast.nameDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingCategory(true);
    try {
      if (editingCategory) {
        await api.patch(`/api/atelier/accounting/expense-categories/${editingCategory.id}`, {
          name,
          group: categoryForm.group,
          ...(categoryForm.description.trim() ? { description: categoryForm.description.trim() } : {}),
        });
        toast({
          title: t("acc.cat.toast.updated"),
          description: name,
        });
      } else {
        await api.post("/api/atelier/accounting/expense-categories", {
          name,
          group: categoryForm.group,
          ...(categoryForm.description.trim() ? { description: categoryForm.description.trim() } : {}),
        });
        toast({
          title: t("acc.cat.toast.created"),
          description: name,
        });
      }
      setCategoryDialogOpen(false);
      await loadCategories();
    } catch (e) {
      toast({
        title: t("acc.cat.toast.saveFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingCategory(false);
    }
  }

  async function toggleCategoryActive(category: ExpenseCategoryRow, checked: boolean) {
    setTogglingCategoryId(category.id);
    try {
      await api.patch(`/api/atelier/accounting/expense-categories/${category.id}`, {
        isActive: checked,
      });
      setCategories((prev) =>
        prev ? prev.map((c) => (c.id === category.id ? { ...c, isActive: checked } : c)) : prev
      );
      toast({
        title: checked ? t("acc.cat.toast.activated") : t("acc.cat.toast.deactivated"),
        description: category.name,
      });
    } catch (e) {
      toast({
        title: t("acc.cat.toast.toggleFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setTogglingCategoryId(null);
    }
  }

  // ----------------------------------------------------------------- render

  return (
    <div>
      <PageHeader title={t("acc.exp.title")} description={t("acc.exp.subtitle")} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="expenses">
            <Receipt className="size-4 mr-1.5" />
            {t("acc.exp.tab.expenses")}
          </TabsTrigger>
          <TabsTrigger value="categories">
            <Tags className="size-4 mr-1.5" />
            {t("acc.exp.tab.categories")}
          </TabsTrigger>
        </TabsList>

        {/* ------------------------------------------------------ expenses tab */}
        <TabsContent value="expenses">
          <SectionCard
            title={t("acc.exp.list.title")}
            action={
              canManage ? (
                <motion.div {...pressable} className="inline-flex">
                  <Button size="sm" onClick={openNewExpense}>
                    <Plus className="size-4 mr-1.5" />
                    {t("acc.exp.new")}
                  </Button>
                </motion.div>
              ) : undefined
            }
            contentClassName="p-0"
          >
            {/* filters */}
            <div className="p-4 border-b space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={t("acc.exp.searchPlaceholder")}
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
                  {t("common.filter")}
                </Button>
              </div>
              <div
                className={cn(
                  "grid grid-cols-2 lg:grid-cols-4 gap-3",
                  !showMoreFilters && "hidden sm:grid"
                )}
              >
                <div className="space-y-1.5">
                  <Label>{t("acc.exp.filterCategory")}</Label>
                  <Select value={categoryId} onValueChange={setCategoryId}>
                    <SelectTrigger className="w-full min-h-[44px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("common.all")}</SelectItem>
                      {(categories ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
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
                      {EXPENSE_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {expenseStatusLabel(s, lang)}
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
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="size-3.5 mr-1" />
                  {t("acc.shared.clearFilters")}
                </Button>
              )}
            </div>

            {expensesError ? (
              <EmptyState
                icon={AlertTriangle}
                title={t("acc.loadError")}
                description={expensesError}
                action={
                  <Button variant="outline" size="sm" onClick={() => void loadExpenses()}>
                    {t("common.tryAgain")}
                  </Button>
                }
              />
            ) : expenses === null ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : expenses.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title={t("acc.exp.empty.title")}
                description={hasFilters ? t("acc.exp.empty.filtered") : t("acc.exp.empty.desc")}
                action={
                  canManage ? (
                    <Button size="sm" onClick={openNewExpense}>
                      <Plus className="size-4 mr-1.5" />
                      {t("acc.exp.new")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                {/* md+ table */}
                <div className="hidden md:block overflow-auto max-h-[600px]">
                  <Table className="min-w-[1050px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("acc.exp.col.reference")}</TableHead>
                        <TableHead>{t("acc.exp.col.description")}</TableHead>
                        <TableHead>{t("acc.exp.col.category")}</TableHead>
                        <TableHead className="text-right">{t("acc.shared.amount")}</TableHead>
                        <TableHead>{t("acc.exp.col.payee")}</TableHead>
                        <TableHead>{t("acc.exp.col.order")}</TableHead>
                        <TableHead>{t("acc.shared.status")}</TableHead>
                        {(canManage || canApprove) && (
                          <TableHead className="text-right">{t("common.actions")}</TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {expenses.map((ex) => (
                        <TableRow key={ex.id} className={cn(ex.status === "REJECTED" && "opacity-75")}>
                          <TableCell>
                            <p className="font-medium tabular-nums whitespace-nowrap">{ex.reference}</p>
                            <p className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(ex.dateIncurred)}
                            </p>
                          </TableCell>
                          <TableCell className="max-w-[300px]">
                            <p className="text-sm font-medium truncate">{ex.description}</p>
                            {ex.remarks && (
                              <p className="text-xs text-muted-foreground truncate">{ex.remarks}</p>
                            )}
                            <div className="mt-0.5">
                              <ReceiptIndicator expense={ex} onOpen={() => setReceiptExpense(ex)} />
                            </div>
                          </TableCell>
                          <TableCell>
                            <p className="text-sm">{ex.categoryName}</p>
                            <Badge variant="secondary" className="mt-0.5 text-[10px] whitespace-nowrap">
                              {expenseGroupLabel(ex.categoryGroup, lang)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                            {formatFCFA(ex.amount)}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground max-w-[140px] truncate">
                            {ex.payee ?? "—"}
                          </TableCell>
                          <TableCell>
                            {ex.orderNumber ? (
                              <p className="text-sm tabular-nums">{ex.orderNumber}</p>
                            ) : (
                              <span className="text-muted-foreground text-sm">—</span>
                            )}
                            {ex.staffName && (
                              <p className="text-xs text-muted-foreground truncate max-w-[140px]">{ex.staffName}</p>
                            )}
                          </TableCell>
                          <TableCell>
                            <ExpenseStatusBadge status={ex.status} />
                            {ex.status === "PAID" && ex.paymentDate && (
                              <p className="text-xs text-muted-foreground mt-0.5 whitespace-nowrap">
                                {formatDate(ex.paymentDate)}
                              </p>
                            )}
                          </TableCell>
                          {(canManage || canApprove) && (
                            <TableCell className="text-right">
                              <ExpenseActions
                                expense={ex}
                                canManage={canManage}
                                canApprove={canApprove}
                                submittingId={submittingId}
                                approvingId={approvingId}
                                onEdit={() => openEditExpense(ex)}
                                onSubmit={() => void submitExpense(ex)}
                                onApprove={() => setConfirmApprove(ex)}
                                onReject={() => {
                                  setRejecting(ex);
                                  setRejectReason("");
                                }}
                                onMarkPaid={() => {
                                  setMarkPaidExpense(ex);
                                  setMarkPaidState({ paymentDate: todayIsoDate(), paymentMethod: "CASH" });
                                }}
                              />
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* mobile cards */}
                <div className="md:hidden p-4 space-y-3 max-h-[640px] overflow-y-auto">
                  {expenses.map((ex, i) => (
                    <CardRise key={ex.id} index={i}>
                      <div className="rounded-lg border bg-card p-4 w-full max-w-xl">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm tabular-nums">{ex.reference}</p>
                            <p className="text-xs text-muted-foreground">{formatDate(ex.dateIncurred)}</p>
                          </div>
                          <ExpenseStatusBadge status={ex.status} />
                        </div>
                        <p className="mt-2 text-sm font-medium">{ex.description}</p>
                        <p className="text-base font-bold tabular-nums mt-1">{formatFCFA(ex.amount)}</p>
                        <div className="mt-3 space-y-1.5 text-sm">
                          <Row label={t("acc.exp.col.category")} value={`${ex.categoryName} · ${expenseGroupLabel(ex.categoryGroup, lang)}`} />
                          {ex.payee && <Row label={t("acc.exp.col.payee")} value={ex.payee} />}
                          {ex.orderNumber && <Row label={t("acc.shared.order")} value={ex.orderNumber} />}
                          {ex.staffName && <Row label={t("acc.shared.staff")} value={ex.staffName} />}
                          {ex.remarks && <Row label={t("acc.shared.remarks")} value={ex.remarks} />}
                          {ex.status === "PAID" && ex.paymentDate && (
                            <Row label={t("acc.exp.col.paidOn")} value={formatDate(ex.paymentDate)} />
                          )}
                        </div>
                        {(canManage || canApprove) && (
                          <div className="mt-3">
                            <ExpenseActions
                              expense={ex}
                              canManage={canManage}
                              canApprove={canApprove}
                              submittingId={submittingId}
                              approvingId={approvingId}
                              compact
                              onEdit={() => openEditExpense(ex)}
                              onSubmit={() => void submitExpense(ex)}
                              onApprove={() => setConfirmApprove(ex)}
                              onReject={() => {
                                setRejecting(ex);
                                setRejectReason("");
                              }}
                              onMarkPaid={() => {
                                setMarkPaidExpense(ex);
                                setMarkPaidState({ paymentDate: todayIsoDate(), paymentMethod: "CASH" });
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </CardRise>
                  ))}
                </div>
              </>
            )}
          </SectionCard>
        </TabsContent>

        {/* ---------------------------------------------------- categories tab */}
        <TabsContent value="categories">
          <SectionCard
            title={t("acc.cat.title")}
            action={
              canManage ? (
                <Button size="sm" onClick={openNewCategory}>
                  <Plus className="size-4 mr-1.5" />
                  {t("acc.cat.new")}
                </Button>
              ) : undefined
            }
            contentClassName="p-4 space-y-6"
          >
            {categories === null ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : categories.length === 0 ? (
              <EmptyState
                icon={Tags}
                title={t("acc.cat.empty.title")}
                description={t("acc.cat.empty.desc")}
                action={
                  canManage ? (
                    <Button size="sm" onClick={openNewCategory}>
                      <Plus className="size-4 mr-1.5" />
                      {t("acc.cat.new")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              EXPENSE_GROUPS.map((group) => {
                const list = grouped.get(group);
                if (!list || list.length === 0) return null;
                return (
                  <div key={group}>
                    <p className="text-sm font-semibold mb-2">{expenseGroupLabel(group, lang)}</p>
                    <div className="rounded-lg border divide-y">
                      {list.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                          <div className="min-w-0">
                            <p className={cn("text-sm font-medium", !c.isActive && "text-muted-foreground line-through")}>
                              {c.name}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {c.code ? `${c.code} · ` : ""}
                              {c.description ?? t("acc.cat.noDescription")}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs text-muted-foreground whitespace-nowrap">
                              {t("acc.cat.expenseCount", { count: c.expenseCount })}
                            </span>
                            {canManage ? (
                              <Switch
                                checked={c.isActive}
                                disabled={togglingCategoryId === c.id}
                                onCheckedChange={(checked) => void toggleCategoryActive(c, checked)}
                                aria-label={t("acc.cat.toggleAria", { name: c.name })}
                              />
                            ) : (
                              <Badge variant="outline" className="whitespace-nowrap">
                                {c.isActive ? t("acc.cat.active") : t("acc.cat.inactive")}
                              </Badge>
                            )}
                            {canManage && (
                              <Button variant="ghost" size="sm" onClick={() => openEditCategory(c)}>
                                <Pencil className="size-3.5 mr-1" />
                                <span className="sr-only sm:not-sr-only">{t("common.edit")}</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* ------------------------------------------------ expense form dialog */}
      <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingExpense
                ? t("acc.exp.dialog.editTitle", { reference: editingExpense.reference })
                : t("acc.exp.dialog.newTitle")}
            </DialogTitle>
            <DialogDescription>
              {editingExpense ? t("acc.exp.dialog.editDesc") : t("acc.exp.dialog.newDesc")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="exp-category">
                {t("acc.exp.col.category")} <span className="text-red-600">*</span>
              </Label>
              <Select
                value={expenseForm.categoryId}
                onValueChange={(v) => setExpenseForm((f) => ({ ...f, categoryId: v }))}
              >
                <SelectTrigger id="exp-category" className="w-full min-h-[44px]">
                  <SelectValue placeholder={t("acc.exp.dialog.categoryPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_GROUPS.map((group) => {
                    const items = activeCategories.filter((c) => c.group === group);
                    if (items.length === 0) return null;
                    return (
                      <SelectGroup key={group}>
                        <SelectLabel>{expenseGroupLabel(group, lang)}</SelectLabel>
                        {items.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-description">
                {t("acc.shared.description")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="exp-description"
                maxLength={160}
                value={expenseForm.description}
                onChange={(e) => setExpenseForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="exp-amount">
                  {t("acc.shared.amount")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="exp-amount"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-date">
                  {t("acc.exp.col.dateIncurred")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="exp-date"
                  type="date"
                  value={expenseForm.dateIncurred}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, dateIncurred: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="exp-paydate">{t("acc.exp.dialog.paymentDate")}</Label>
                <Input
                  id="exp-paydate"
                  type="date"
                  value={expenseForm.paymentDate}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, paymentDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("acc.shared.method")}</Label>
                <Select
                  value={expenseForm.paymentMethod}
                  onValueChange={(v) => setExpenseForm((f) => ({ ...f, paymentMethod: v }))}
                >
                  <SelectTrigger className="w-full min-h-[44px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("common.optional")}</SelectItem>
                    {PAY_METHOD_LIST.map((m) => (
                      <SelectItem key={m} value={m}>
                        {payMethodLabel(m, lang)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-payee">{t("acc.exp.col.payee")}</Label>
              <Input
                id="exp-payee"
                maxLength={120}
                value={expenseForm.payee}
                onChange={(e) => setExpenseForm((f) => ({ ...f, payee: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t("acc.shared.order")}</Label>
                <Select
                  value={expenseForm.orderId}
                  onValueChange={(v) => setExpenseForm((f) => ({ ...f, orderId: v }))}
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
              <div className="space-y-1.5">
                <Label>{t("acc.shared.staff")}</Label>
                <Select
                  value={expenseForm.staffId}
                  onValueChange={(v) => setExpenseForm((f) => ({ ...f, staffId: v }))}
                >
                  <SelectTrigger className="w-full min-h-[44px]">
                    <SelectValue placeholder={t("common.optional")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("acc.exp.dialog.noStaff")}</SelectItem>
                    {(staff ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {!editingExpense && (
              <div className="space-y-1.5">
                <Label>{t("acc.shared.status")}</Label>
                <Select
                  value={expenseForm.status}
                  onValueChange={(v) => setExpenseForm((f) => ({ ...f, status: v }))}
                >
                  <SelectTrigger className="w-full min-h-[44px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DRAFT">{expenseStatusLabel("DRAFT", lang)}</SelectItem>
                    <SelectItem value="PENDING">{expenseStatusLabel("PENDING", lang)}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="exp-remarks">{t("acc.shared.remarks")}</Label>
              <Textarea
                id="exp-remarks"
                rows={2}
                value={expenseForm.remarks}
                onChange={(e) => setExpenseForm((f) => ({ ...f, remarks: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
            <ReceiptInput
              value={expenseForm.receipt}
              onChange={(receipt) => setExpenseForm((f) => ({ ...f, receipt }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExpenseDialogOpen(false)} disabled={savingExpense}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void saveExpense()} disabled={savingExpense}>
                <Save className="size-4 mr-1.5" />
                {savingExpense ? t("acc.shared.saving") : t("common.save")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ approve confirm */}
      <Dialog open={confirmApprove !== null} onOpenChange={(o) => !o && setConfirmApprove(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.exp.confirm.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.exp.confirm.description", {
                reference: confirmApprove?.reference ?? "",
                amount: formatFCFA(confirmApprove?.amount ?? null),
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setConfirmApprove(null)} disabled={approvingId !== null}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void approveExpense()} disabled={approvingId !== null}>
                <BadgeCheck className="size-4 mr-1.5" />
                {approvingId !== null ? t("acc.shared.approving") : t("acc.shared.approve")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ reject dialog */}
      <Dialog open={rejecting !== null} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.exp.reject.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.exp.reject.description", { reference: rejecting?.reference ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">
              {t("acc.exp.reject.reason")} <span className="text-red-600">*</span>
            </Label>
            <Textarea
              id="reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={t("acc.exp.reject.reasonPlaceholder")}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)} disabled={rejectBusy}>
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" onClick={() => void rejectExpense()} disabled={rejectBusy}>
              <XCircle className="size-4 mr-1.5" />
              {rejectBusy ? t("acc.shared.saving") : t("acc.exp.reject.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ mark paid dialog */}
      <Dialog open={markPaidExpense !== null} onOpenChange={(o) => !o && setMarkPaidExpense(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.exp.markPaid.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.exp.markPaid.description", {
                reference: markPaidExpense?.reference ?? "",
                amount: formatFCFA(markPaidExpense?.amount ?? null),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="expm-date">
                {t("acc.shared.date")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="expm-date"
                type="date"
                value={markPaidState.paymentDate}
                onChange={(e) => setMarkPaidState((s) => ({ ...s, paymentDate: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.method")}</Label>
              <PaymentMethodSelect
                value={markPaidState.paymentMethod}
                onChange={(m) => setMarkPaidState((s) => ({ ...s, paymentMethod: m }))}
              />
            </div>
            {markPaidExpense?.payee && (
              <p className="text-xs text-muted-foreground">
                {t("acc.exp.markPaid.payee", { payee: markPaidExpense.payee })}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMarkPaidExpense(null)} disabled={markPaidBusy}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void markExpensePaid()} disabled={markPaidBusy}>
                <Banknote className="size-4 mr-1.5" />
                {markPaidBusy ? t("acc.shared.saving") : t("acc.shared.markPaid")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ receipt viewer */}
      <Dialog open={receiptExpense !== null} onOpenChange={(o) => !o && setReceiptExpense(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("acc.exp.receipt.title")}</DialogTitle>
            <DialogDescription>{t("acc.exp.receipt.description")}</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-muted/40 p-4 text-sm space-y-2">
            <div className="flex items-center gap-2">
              <Paperclip className="size-4 text-muted-foreground" />
              <span className="font-medium truncate">{receiptExpense?.receiptName ?? "—"}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("acc.exp.receipt.note", { reference: receiptExpense?.reference ?? "" })}
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ category dialog */}
      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCategory ? t("acc.cat.dialog.editTitle") : t("acc.cat.dialog.newTitle")}
            </DialogTitle>
            <DialogDescription>{t("acc.cat.dialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">
                {t("acc.cat.dialog.name")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="cat-name"
                maxLength={80}
                value={categoryForm.name}
                onChange={(e) => setCategoryForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.cat.dialog.group")}</Label>
              <Select
                value={categoryForm.group}
                onValueChange={(v) => setCategoryForm((f) => ({ ...f, group: v }))}
              >
                <SelectTrigger className="w-full min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_GROUPS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {expenseGroupLabel(g, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">{t("acc.cat.dialog.descriptionField")}</Label>
              <Textarea
                id="cat-desc"
                rows={2}
                value={categoryForm.description}
                onChange={(e) => setCategoryForm((f) => ({ ...f, description: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCategoryDialogOpen(false)} disabled={savingCategory}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void saveCategory()} disabled={savingCategory}>
                <Save className="size-4 mr-1.5" />
                {savingCategory ? t("acc.shared.saving") : t("common.save")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const PAY_METHOD_LIST = ["CASH", "MTN_MOMO", "ORANGE_MONEY", "BANK_TRANSFER", "OTHER"] as const;

// ---------------------------------------------------------------------------
// Action cluster per expense state (table + mobile card)
// ---------------------------------------------------------------------------

function ExpenseActions({
  expense,
  canManage,
  canApprove,
  submittingId,
  approvingId,
  compact,
  onEdit,
  onSubmit,
  onApprove,
  onReject,
  onMarkPaid,
}: {
  expense: ExpenseRow;
  canManage: boolean;
  canApprove: boolean;
  submittingId: string | null;
  approvingId: string | null;
  compact?: boolean;
  onEdit: () => void;
  onSubmit: () => void;
  onApprove: () => void;
  onReject: () => void;
  onMarkPaid: () => void;
}) {
  const { t } = useI18n();
  const showEdit = canManage && (expense.status === "DRAFT" || expense.status === "REJECTED");
  const showSubmit = canManage && expense.status === "DRAFT";
  const showApprove =
    canApprove && (expense.status === "DRAFT" || expense.status === "PENDING");
  const showReject = canApprove && expense.status === "PENDING";
  const showMarkPaid = canManage && expense.status === "APPROVED";
  const none = !showEdit && !showSubmit && !showApprove && !showReject && !showMarkPaid;

  return (
    <div
      className={cn(
        "flex items-center gap-1.5",
        compact ? "flex-wrap" : "justify-end"
      )}
    >
      {showSubmit && (
        <Button
          variant="outline"
          size="sm"
          disabled={submittingId === expense.id}
          onClick={onSubmit}
        >
          <Send className="size-3.5 mr-1" />
          {submittingId === expense.id ? t("acc.shared.saving") : t("acc.exp.action.submit")}
        </Button>
      )}
      {showEdit && (
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil className="size-3.5 mr-1" />
          {t("common.edit")}
        </Button>
      )}
      {showApprove && (
        <Button
          variant="outline"
          size="sm"
          disabled={approvingId === expense.id}
          onClick={onApprove}
        >
          <BadgeCheck className="size-3.5 mr-1" />
          {t("acc.shared.approve")}
        </Button>
      )}
      {showReject && (
        <Button variant="ghost" size="sm" onClick={onReject}>
          <XCircle className="size-3.5 mr-1 text-rose-600" />
          {t("acc.exp.action.reject")}
        </Button>
      )}
      {showMarkPaid && (
        <Button variant="outline" size="sm" onClick={onMarkPaid}>
          <Banknote className="size-3.5 mr-1" />
          {t("acc.exp.action.markPaid")}
        </Button>
      )}
      {none && <span className="text-muted-foreground text-sm">—</span>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="text-right font-medium truncate">{value}</span>
    </div>
  );
}

export default ExpensesView;

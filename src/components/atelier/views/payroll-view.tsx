"use client";

// OSSZ ATELIER — salaries & payroll view (accounting module, confidential).
// Tab 1: payroll periods — create monthly periods (auto-drafted from salary
// profiles), edit lines while DRAFT, approve (Management) and record salary
// payments per line. Tab 2: salary profiles (remuneration structures).
// Tab 3: incentive payables — approved staff incentives awaiting payment.

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api } from "../client";
import { payrollStatusLabel, remunerationLabel } from "../i18n/core";
import { useI18n } from "../i18n/use-i18n";
import { can, useAppStore } from "../store";
import { CardRise, pressable } from "../motion-bits";
import type {
  IncentivePaymentRow,
  PayrollLineRow,
  PayrollPeriodRow,
  SalaryProfileRow,
} from "../types";
import { EmptyState, PageHeader, SectionCard, StatCard } from "../ui-bits";
import { MethodBadge, PaymentMethodSelect, todayIsoDate } from "./income-view";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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
import { useToast } from "@/hooks/use-toast";
import { REMUNERATION_TYPES } from "@/lib/atelier/constants";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Eye,
  HardHat,
  Lock,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Wallet,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Shared staff select (used by expenses + advances views too)
// ---------------------------------------------------------------------------

export type StaffOption = {
  id: string;
  name: string;
  role: string;
  isActive: boolean;
};

/** Active staff directory (GET /api/atelier/users). */
export function useStaffOptions() {
  const [staff, setStaff] = useState<StaffOption[] | null>(null);
  const loadStaff = useCallback(
    (): Promise<void> =>
      api
        .get<{ users: StaffOption[] }>("/api/atelier/users")
        .then((res) => setStaff((res.users ?? []).filter((u) => u.isActive)))
        .catch(() => setStaff([])),
    []
  );
  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);
  return { staff, reloadStaff: loadStaff };
}

export function StaffSelect({
  id,
  value,
  onChange,
  staff,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (staffId: string) => void;
  staff: StaffOption[] | null;
  placeholder?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full min-h-[44px]">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {(staff ?? []).map((s) => (
          <SelectItem key={s.id} value={s.id}>
            {s.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---------------------------------------------------------------------------
// Local presentational bits
// ---------------------------------------------------------------------------

const PAYROLL_STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-stone-100 text-stone-600 border-stone-300",
  APPROVED: "bg-teal-50 text-teal-800 border-teal-300",
  PARTIALLY_PAID: "bg-amber-50 text-amber-800 border-amber-300",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-300",
};

function PayrollStatusBadge({ status }: { status: string }) {
  const { lang } = useI18n();
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", PAYROLL_STATUS_STYLES[status] ?? "")}>
      {payrollStatusLabel(status, lang)}
    </Badge>
  );
}

function LinePayStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const paid = status === "PAID";
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap",
        paid
          ? "bg-emerald-50 text-emerald-800 border-emerald-300"
          : "bg-stone-100 text-stone-600 border-stone-300"
      )}
    >
      {t(`acc.linePayStatus.${status}`)}
    </Badge>
  );
}

function ProfileStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const active = status === "ACTIVE";
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap",
        active
          ? "bg-emerald-50 text-emerald-800 border-emerald-300"
          : "bg-stone-100 text-stone-500 border-stone-300"
      )}
    >
      {t(`acc.profileStatus.${status}`)}
    </Badge>
  );
}

/** Month label for payroll prefill, localized ("January 2027"). */
function monthLabelNow(lang: "en" | "fr"): string {
  const now = new Date();
  const month = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-US", {
    month: "long",
  }).format(now);
  return `${month} ${now.getFullYear()}`;
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function monthBounds(): { start: string; end: string } {
  const now = new Date();
  return {
    start: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)),
    end: isoDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

// ---------------------------------------------------------------------------
// Form states
// ---------------------------------------------------------------------------

type PeriodForm = { label: string; periodStart: string; periodEnd: string; notes: string };
type LineForm = {
  baseSalary: string;
  allowances: string;
  deductions: string;
  advancesRecovered: string;
  bonuses: string;
  remarks: string;
};
type ProfileForm = {
  staffId: string;
  remunerationType: string;
  rate: string;
  effectiveDate: string;
  frequency: string;
  allowance: string;
  remarks: string;
};
type MarkPaidForm = { paymentDate: string; paymentMethod: string; transactionRef: string };

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function PayrollView() {
  const user = useAppStore((s) => s.user);
  const { toast } = useToast();
  const { t, lang } = useI18n();
  const canManage = can(user, "accounting.manage");
  const canApprove = can(user, "accounting.approve");

  const [tab, setTab] = useState("periods");

  const { staff } = useStaffOptions();

  // periods
  const [periods, setPeriods] = useState<PayrollPeriodRow[] | null>(null);
  const [periodsError, setPeriodsError] = useState<string | null>(null);

  // profiles
  const [profiles, setProfiles] = useState<SalaryProfileRow[] | null>(null);
  const [profilesError, setProfilesError] = useState<string | null>(null);

  // incentive payables
  const [incentives, setIncentives] = useState<IncentivePaymentRow[] | null>(null);
  const [incentivesError, setIncentivesError] = useState<string | null>(null);

  // new period dialog
  const [periodDialogOpen, setPeriodDialogOpen] = useState(false);
  const [periodForm, setPeriodForm] = useState<PeriodForm>(() => {
    const b = monthBounds();
    return { label: "", periodStart: b.start, periodEnd: b.end, notes: "" };
  });
  const [savingPeriod, setSavingPeriod] = useState(false);

  // period detail dialog
  const [detailPeriod, setDetailPeriod] = useState<PayrollPeriodRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [approvingPeriod, setApprovingPeriod] = useState(false);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);
  const [periodToApprove, setPeriodToApprove] = useState<PayrollPeriodRow | null>(null);

  // line dialogs
  const [editingLine, setEditingLine] = useState<PayrollLineRow | null>(null);
  const [lineForm, setLineForm] = useState<LineForm>({
    baseSalary: "",
    allowances: "",
    deductions: "",
    advancesRecovered: "",
    bonuses: "",
    remarks: "",
  });
  const [savingLine, setSavingLine] = useState(false);
  const [payingLine, setPayingLine] = useState<PayrollLineRow | null>(null);
  const [markPaidForm, setMarkPaidForm] = useState<MarkPaidForm>({
    paymentDate: todayIsoDate(),
    paymentMethod: "CASH",
    transactionRef: "",
  });
  const [savingMarkPaid, setSavingMarkPaid] = useState(false);

  // profile dialogs
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<SalaryProfileRow | null>(null);
  const [profileForm, setProfileForm] = useState<ProfileForm>({
    staffId: "",
    remunerationType: "MONTHLY_FIXED",
    rate: "",
    effectiveDate: todayIsoDate(),
    frequency: "MONTHLY",
    allowance: "",
    remarks: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // incentive payment dialog
  const [payingIncentive, setPayingIncentive] = useState<IncentivePaymentRow | null>(null);
  const [incentivePayForm, setIncentivePayForm] = useState({
    paymentDate: todayIsoDate(),
    paymentMethod: "CASH",
  });
  const [payingIncentiveId, setPayingIncentiveId] = useState<string | null>(null);

  // ------------------------------------------------------------------ loaders

  const loadPeriods = useCallback(async () => {
    setPeriodsError(null);
    try {
      const res = await api.get<{ periods: PayrollPeriodRow[] }>("/api/atelier/accounting/payroll");
      setPeriods(res.periods ?? []);
    } catch (e) {
      setPeriodsError(e instanceof Error ? e.message : t("acc.loadError"));
      setPeriods([]);
    }
  }, [t]);

  const loadProfiles = useCallback(async () => {
    setProfilesError(null);
    try {
      const res = await api.get<{ profiles: SalaryProfileRow[] }>(
        "/api/atelier/accounting/salary-profiles"
      );
      setProfiles(res.profiles ?? []);
    } catch (e) {
      setProfilesError(e instanceof Error ? e.message : t("acc.loadError"));
      setProfiles([]);
    }
  }, [t]);

  const loadIncentives = useCallback(async () => {
    setIncentivesError(null);
    try {
      const res = await api.get<{ incentives: IncentivePaymentRow[] }>(
        "/api/atelier/accounting/incentive-payments"
      );
      setIncentives(res.incentives ?? []);
    } catch (e) {
      setIncentivesError(e instanceof Error ? e.message : t("acc.loadError"));
      setIncentives([]);
    }
  }, [t]);

  useEffect(() => {
    void loadPeriods();
  }, [loadPeriods]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    void loadIncentives();
  }, [loadIncentives]);

  // ------------------------------------------------------- period mutations

  function openNewPeriod() {
    const b = monthBounds();
    setPeriodForm({
      label: `${monthLabelNow(lang)} ${t("acc.pay.dialog.payrollWord")}`,
      periodStart: b.start,
      periodEnd: b.end,
      notes: "",
    });
    setPeriodDialogOpen(true);
  }

  async function savePeriod() {
    const label = periodForm.label.trim();
    if (label.length < 2) {
      toast({
        title: t("acc.pay.toast.labelTitle"),
        description: t("acc.pay.toast.labelDesc"),
        variant: "destructive",
      });
      return;
    }
    if (!periodForm.periodStart || !periodForm.periodEnd || periodForm.periodStart > periodForm.periodEnd) {
      toast({
        title: t("acc.pay.toast.periodTitle"),
        description: t("acc.pay.toast.periodDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingPeriod(true);
    try {
      const res = await api.post<{ period: PayrollPeriodRow }>("/api/atelier/accounting/payroll", {
        label,
        periodStart: periodForm.periodStart,
        periodEnd: periodForm.periodEnd,
        ...(periodForm.notes.trim() ? { notes: periodForm.notes.trim() } : {}),
      });
      toast({
        title: t("acc.pay.toast.periodCreated"),
        description: t("acc.pay.toast.periodCreatedDesc", {
          label: res.period.label,
          count: res.period.lineCount,
        }),
      });
      setPeriodDialogOpen(false);
      await loadPeriods();
    } catch (e) {
      toast({
        title: t("acc.pay.toast.periodFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingPeriod(false);
    }
  }

  async function openPeriodDetail(period: PayrollPeriodRow) {
    setDetailPeriod(period);
    setNotesDraft(period.notes ?? "");
    setDetailLoading(true);
    try {
      const res = await api.get<{ period: PayrollPeriodRow }>(`/api/atelier/accounting/payroll/${period.id}`);
      setDetailPeriod(res.period);
      setNotesDraft(res.period.notes ?? "");
    } catch (e) {
      toast({
        title: t("acc.pay.toast.detailFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
      setDetailPeriod(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function savePeriodNotes() {
    if (!detailPeriod) return;
    setSavingNotes(true);
    try {
      await api.patch(`/api/atelier/accounting/payroll/${detailPeriod.id}`, {
        action: "updateNotes",
        notes: notesDraft.trim() || null,
      });
      toast({ title: t("acc.pay.toast.notesSaved") });
      setDetailPeriod((p) => (p ? { ...p, notes: notesDraft.trim() || null } : p));
      await loadPeriods();
    } catch (e) {
      toast({
        title: t("acc.pay.toast.notesFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingNotes(false);
    }
  }

  async function approvePeriod() {
    if (!periodToApprove) return;
    setApprovingPeriod(true);
    try {
      await api.patch(`/api/atelier/accounting/payroll/${periodToApprove.id}`, { action: "approve" });
      toast({
        title: t("acc.pay.toast.approved"),
        description: t("acc.pay.toast.approvedDesc", { label: periodToApprove.label }),
      });
      setConfirmApproveOpen(false);
      setPeriodToApprove(null);
      await loadPeriods();
      // refresh the open detail dialog if it shows the same period
      setDetailPeriod((p) => (p && p.id === periodToApprove.id ? null : p));
    } catch (e) {
      toast({
        title: t("acc.pay.toast.approveFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setApprovingPeriod(false);
    }
  }

  // --------------------------------------------------------- line mutations

  function openEditLine(line: PayrollLineRow) {
    setEditingLine(line);
    setLineForm({
      baseSalary: String(line.baseSalary),
      allowances: String(line.allowances),
      deductions: String(line.deductions),
      advancesRecovered: String(line.advancesRecovered),
      bonuses: String(line.bonuses),
      remarks: line.remarks ?? "",
    });
  }

  async function saveLine() {
    if (!editingLine || !detailPeriod) return;
    const nums = {
      baseSalary: Number(lineForm.baseSalary),
      allowances: Number(lineForm.allowances),
      deductions: Number(lineForm.deductions),
      advancesRecovered: Number(lineForm.advancesRecovered),
      bonuses: Number(lineForm.bonuses),
    };
    for (const [key, n] of Object.entries(nums)) {
      if (!Number.isFinite(n) || n < 0) {
        toast({
          title: t("acc.pay.toast.lineInvalid"),
          description: t("acc.pay.toast.lineInvalidDesc", { field: key }),
          variant: "destructive",
        });
        return;
      }
    }
    setSavingLine(true);
    try {
      await api.patch(
        `/api/atelier/accounting/payroll/${detailPeriod.id}/lines/${editingLine.id}`,
        {
          ...nums,
          remarks: lineForm.remarks.trim() || null,
        }
      );
      toast({
        title: t("acc.pay.toast.lineSaved"),
        description: editingLine.staffName,
      });
      setEditingLine(null);
      await openPeriodDetail(detailPeriod);
      await loadPeriods();
    } catch (e) {
      toast({
        title: t("acc.pay.toast.lineSaveFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingLine(false);
    }
  }

  function openPayLine(line: PayrollLineRow) {
    setPayingLine(line);
    setMarkPaidForm({ paymentDate: todayIsoDate(), paymentMethod: "CASH", transactionRef: "" });
  }

  async function markLinePaid() {
    if (!payingLine || !detailPeriod) return;
    if (!markPaidForm.paymentDate) {
      toast({
        title: t("acc.pay.toast.missingDate"),
        description: t("acc.pay.toast.missingDateDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingMarkPaid(true);
    try {
      await api.patch(`/api/atelier/accounting/payroll/${detailPeriod.id}/lines/${payingLine.id}`, {
        action: "markPaid",
        paymentDate: markPaidForm.paymentDate,
        paymentMethod: markPaidForm.paymentMethod,
        ...(markPaidForm.transactionRef.trim()
          ? { transactionRef: markPaidForm.transactionRef.trim() }
          : {}),
      });
      toast({
        title: t("acc.pay.toast.linePaid"),
        description: t("acc.pay.toast.linePaidDesc", {
          staff: payingLine.staffName,
          amount: formatFCFA(payingLine.netPay),
        }),
      });
      setPayingLine(null);
      await openPeriodDetail(detailPeriod);
      await loadPeriods();
    } catch (e) {
      toast({
        title: t("acc.pay.toast.linePayFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingMarkPaid(false);
    }
  }

  // ------------------------------------------------------ profile mutations

  function openNewProfile() {
    setEditingProfile(null);
    setProfileForm({
      staffId: "",
      remunerationType: "MONTHLY_FIXED",
      rate: "",
      effectiveDate: todayIsoDate(),
      frequency: "MONTHLY",
      allowance: "",
      remarks: "",
    });
    setProfileDialogOpen(true);
  }

  function openEditProfile(profile: SalaryProfileRow) {
    setEditingProfile(profile);
    setProfileForm({
      staffId: profile.staffId,
      remunerationType: profile.remunerationType,
      rate: String(profile.rate),
      effectiveDate: profile.effectiveDate.slice(0, 10),
      frequency: profile.frequency ?? "MONTHLY",
      allowance: String(profile.allowance ?? 0),
      remarks: profile.remarks ?? "",
    });
    setProfileDialogOpen(true);
  }

  async function saveProfile() {
    if (!editingProfile && !profileForm.staffId) {
      toast({
        title: t("acc.pay.toast.selectStaff"),
        description: t("acc.pay.toast.selectStaffDesc"),
        variant: "destructive",
      });
      return;
    }
    const rate = Number(profileForm.rate);
    if (!Number.isFinite(rate) || rate <= 0 || !Number.isInteger(rate)) {
      toast({
        title: t("acc.pay.toast.rateInvalid"),
        description: t("acc.pay.toast.rateInvalidDesc"),
        variant: "destructive",
      });
      return;
    }
    if (!profileForm.effectiveDate) {
      toast({
        title: t("acc.pay.toast.missingDate"),
        description: t("acc.pay.toast.missingDateDesc"),
        variant: "destructive",
      });
      return;
    }
    const allowance = profileForm.allowance.trim() === "" ? 0 : Number(profileForm.allowance);
    if (!Number.isFinite(allowance) || allowance < 0 || !Number.isInteger(allowance)) {
      toast({
        title: t("acc.pay.toast.allowanceInvalid"),
        description: t("acc.pay.toast.allowanceInvalidDesc"),
        variant: "destructive",
      });
      return;
    }
    setSavingProfile(true);
    try {
      if (editingProfile) {
        await api.patch(`/api/atelier/accounting/salary-profiles/${editingProfile.id}`, {
          rate,
          allowance,
          frequency: profileForm.frequency,
          remarks: profileForm.remarks.trim() || null,
        });
        toast({
          title: t("acc.pay.toast.profileUpdated"),
          description: editingProfile.staffName,
        });
      } else {
        await api.post("/api/atelier/accounting/salary-profiles", {
          staffId: profileForm.staffId,
          remunerationType: profileForm.remunerationType,
          rate,
          effectiveDate: profileForm.effectiveDate,
          frequency: profileForm.frequency,
          allowance,
          ...(profileForm.remarks.trim() ? { remarks: profileForm.remarks.trim() } : {}),
        });
        toast({
          title: t("acc.pay.toast.profileCreated"),
          description: t("acc.pay.toast.profileCreatedDesc", { rate: formatFCFA(rate) }),
        });
      }
      setProfileDialogOpen(false);
      await loadProfiles();
    } catch (e) {
      toast({
        title: t("acc.pay.toast.profileFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  // ------------------------------------------------ incentive payment mark

  async function markIncentivePaid() {
    if (!payingIncentive) return;
    setPayingIncentiveId(payingIncentive.id);
    try {
      await api.patch(`/api/atelier/accounting/incentive-payments/${payingIncentive.id}`, {
        action: "markPaid",
        paymentDate: incentivePayForm.paymentDate,
        paymentMethod: incentivePayForm.paymentMethod,
      });
      toast({
        title: t("acc.pay.toast.incentivePaid"),
        description: t("acc.pay.toast.incentivePaidDesc", {
          staff: payingIncentive.staffName,
          amount: formatFCFA(payingIncentive.amount),
        }),
      });
      setPayingIncentive(null);
      await loadIncentives();
    } catch (e) {
      toast({
        title: t("acc.pay.toast.incentivePayFailed"),
        description: e instanceof Error ? e.message : t("acc.toast.unexpected"),
        variant: "destructive",
      });
    } finally {
      setPayingIncentiveId(null);
    }
  }

  // ----------------------------------------------------------------- render

  return (
    <div>
      <PageHeader title={t("acc.pay.title")} description={t("acc.pay.subtitle")} />

      <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 flex items-center gap-2 text-sm mb-4">
        <Lock className="size-4 shrink-0" />
        {t("acc.pay.confidential")}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="periods">
            <CalendarDays className="size-4 mr-1.5" />
            {t("acc.pay.tab.periods")}
          </TabsTrigger>
          <TabsTrigger value="profiles">
            <HardHat className="size-4 mr-1.5" />
            {t("acc.pay.tab.profiles")}
          </TabsTrigger>
          <TabsTrigger value="incentives">
            <Sparkles className="size-4 mr-1.5" />
            {t("acc.pay.tab.incentives")}
          </TabsTrigger>
        </TabsList>

        {/* ------------------------------------------------------ periods tab */}
        <TabsContent value="periods">
          <SectionCard
            title={t("acc.pay.periods.title")}
            action={
              canManage ? (
                <motion.div {...pressable} className="inline-flex">
                  <Button size="sm" onClick={openNewPeriod}>
                    <Plus className="size-4 mr-1.5" />
                    {t("acc.pay.newPeriod")}
                  </Button>
                </motion.div>
              ) : undefined
            }
            contentClassName="p-0"
          >
            {periodsError ? (
              <EmptyState
                icon={AlertTriangle}
                title={t("acc.loadError")}
                description={periodsError}
                action={
                  <Button variant="outline" size="sm" onClick={() => void loadPeriods()}>
                    {t("common.tryAgain")}
                  </Button>
                }
              />
            ) : periods === null ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : periods.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title={t("acc.pay.periods.emptyTitle")}
                description={
                  canManage ? t("acc.pay.periods.emptyDescManage") : t("acc.pay.periods.emptyDescView")
                }
                action={
                  canManage ? (
                    <Button size="sm" onClick={openNewPeriod}>
                      <Plus className="size-4 mr-1.5" />
                      {t("acc.pay.newPeriod")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                {/* md+ table */}
                <div className="hidden md:block overflow-auto max-h-[560px]">
                  <Table className="min-w-[980px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("acc.pay.periods.col.label")}</TableHead>
                        <TableHead>{t("acc.pay.periods.col.period")}</TableHead>
                        <TableHead>{t("acc.shared.status")}</TableHead>
                        <TableHead className="text-center">{t("acc.pay.periods.col.lines")}</TableHead>
                        <TableHead className="text-right">{t("acc.pay.periods.col.netPay")}</TableHead>
                        <TableHead className="text-right">{t("acc.pay.periods.col.paid")}</TableHead>
                        <TableHead className="text-right">{t("acc.shared.outstanding")}</TableHead>
                        {(canApprove || canManage) && (
                          <TableHead className="text-right">{t("common.actions")}</TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {periods.map((p) => {
                        const outstanding = Math.max(0, p.totalNetPay - p.paidTotal);
                        return (
                          <TableRow key={p.id}>
                            <TableCell>
                              <p className="font-medium">{p.label}</p>
                              {p.notes && (
                                <p className="text-xs text-muted-foreground max-w-[240px] truncate">{p.notes}</p>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">
                              {formatDate(p.periodStart)} → {formatDate(p.periodEnd)}
                            </TableCell>
                            <TableCell>
                              <PayrollStatusBadge status={p.status} />
                            </TableCell>
                            <TableCell className="text-center tabular-nums">{p.lineCount}</TableCell>
                            <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                              {formatFCFA(p.totalNetPay)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums whitespace-nowrap">
                              {formatFCFA(p.paidTotal)}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right tabular-nums whitespace-nowrap font-medium",
                                outstanding > 0 ? "text-amber-700" : "text-emerald-700"
                              )}
                            >
                              {formatFCFA(outstanding)}
                            </TableCell>
                            {(canApprove || canManage) && (
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button variant="ghost" size="sm" onClick={() => void openPeriodDetail(p)}>
                                    <Eye className="size-3.5 mr-1" />
                                    {t("common.view")}
                                  </Button>
                                  {canApprove && p.status === "DRAFT" && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setPeriodToApprove(p);
                                        setConfirmApproveOpen(true);
                                      }}
                                    >
                                      <BadgeCheck className="size-3.5 mr-1" />
                                      {t("acc.shared.approve")}
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* mobile cards */}
                <div className="md:hidden p-4 space-y-3 max-h-[640px] overflow-y-auto">
                  {periods.map((p, i) => {
                    const outstanding = Math.max(0, p.totalNetPay - p.paidTotal);
                    return (
                      <CardRise key={p.id} index={i}>
                        <div className="rounded-lg border bg-card p-4 w-full max-w-xl">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm">{p.label}</p>
                              <p className="text-xs text-muted-foreground">
                                {formatDate(p.periodStart)} → {formatDate(p.periodEnd)}
                              </p>
                            </div>
                            <PayrollStatusBadge status={p.status} />
                          </div>
                          <div className="mt-3 space-y-1.5 text-sm">
                            <Row label={t("acc.pay.periods.col.lines")} value={String(p.lineCount)} />
                            <Row label={t("acc.pay.periods.col.netPay")} value={formatFCFA(p.totalNetPay)} />
                            <Row label={t("acc.pay.periods.col.paid")} value={formatFCFA(p.paidTotal)} />
                            <Row
                              label={t("acc.shared.outstanding")}
                              value={formatFCFA(outstanding)}
                              tone={outstanding > 0 ? "warning" : "success"}
                            />
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" onClick={() => void openPeriodDetail(p)}>
                              <Eye className="size-3.5 mr-1" />
                              {t("common.view")}
                            </Button>
                            {canApprove && p.status === "DRAFT" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setPeriodToApprove(p);
                                  setConfirmApproveOpen(true);
                                }}
                              >
                                <BadgeCheck className="size-3.5 mr-1" />
                                {t("acc.shared.approve")}
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardRise>
                    );
                  })}
                </div>
              </>
            )}
          </SectionCard>
        </TabsContent>

        {/* ------------------------------------------------------ profiles tab */}
        <TabsContent value="profiles">
          <SectionCard
            title={t("acc.pay.profiles.title")}
            action={
              canManage ? (
                <motion.div {...pressable} className="inline-flex">
                  <Button size="sm" onClick={openNewProfile}>
                    <Plus className="size-4 mr-1.5" />
                    {t("acc.pay.newProfile")}
                  </Button>
                </motion.div>
              ) : undefined
            }
            contentClassName="p-0"
          >
            {profilesError ? (
              <EmptyState
                icon={AlertTriangle}
                title={t("acc.loadError")}
                description={profilesError}
                action={
                  <Button variant="outline" size="sm" onClick={() => void loadProfiles()}>
                    {t("common.tryAgain")}
                  </Button>
                }
              />
            ) : profiles === null ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : profiles.length === 0 ? (
              <EmptyState
                icon={HardHat}
                title={t("acc.pay.profiles.emptyTitle")}
                description={
                  canManage ? t("acc.pay.profiles.emptyDescManage") : t("acc.pay.profiles.emptyDescView")
                }
                action={
                  canManage ? (
                    <Button size="sm" onClick={openNewProfile}>
                      <Plus className="size-4 mr-1.5" />
                      {t("acc.pay.newProfile")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="hidden md:block overflow-auto max-h-[560px]">
                  <Table className="min-w-[900px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("acc.shared.staff")}</TableHead>
                        <TableHead>{t("acc.pay.profiles.col.type")}</TableHead>
                        <TableHead className="text-right">{t("acc.pay.profiles.col.rate")}</TableHead>
                        <TableHead className="text-right">{t("acc.pay.profiles.col.allowance")}</TableHead>
                        <TableHead>{t("acc.pay.profiles.col.effective")}</TableHead>
                        <TableHead>{t("acc.pay.profiles.col.frequency")}</TableHead>
                        <TableHead>{t("acc.shared.status")}</TableHead>
                        <TableHead>{t("acc.shared.remarks")}</TableHead>
                        {canManage && <TableHead className="text-right">{t("common.actions")}</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {profiles.map((pr) => (
                        <TableRow key={pr.id} className={cn(pr.status !== "ACTIVE" && "opacity-60")}>
                          <TableCell>
                            <p className="font-medium">{pr.staffName}</p>
                            <p className="text-xs text-muted-foreground">{pr.createdByName ?? "—"}</p>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="whitespace-nowrap">
                              {remunerationLabel(pr.remunerationType, lang)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium whitespace-nowrap">
                            {formatFCFA(pr.rate)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap">
                            {pr.allowance > 0 ? formatFCFA(pr.allowance) : "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{formatDate(pr.effectiveDate)}</TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {frequencyLabel(pr.frequency, t)}
                          </TableCell>
                          <TableCell>
                            <ProfileStatusBadge status={pr.status} />
                          </TableCell>
                          <TableCell className="text-muted-foreground max-w-[220px] truncate text-sm">
                            {pr.remarks ?? "—"}
                          </TableCell>
                          {canManage && (
                            <TableCell className="text-right">
                              <Button variant="ghost" size="sm" onClick={() => openEditProfile(pr)}>
                                <Pencil className="size-3.5 mr-1" />
                                {t("common.edit")}
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* mobile cards */}
                <div className="md:hidden p-4 space-y-3 max-h-[640px] overflow-y-auto">
                  {profiles.map((pr, i) => (
                    <CardRise key={pr.id} index={i}>
                      <div className="rounded-lg border bg-card p-4 w-full max-w-xl">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm">{pr.staffName}</p>
                            <p className="text-xs text-muted-foreground">
                              {remunerationLabel(pr.remunerationType, lang)}
                            </p>
                          </div>
                          <ProfileStatusBadge status={pr.status} />
                        </div>
                        <div className="mt-3 space-y-1.5 text-sm">
                          <Row label={t("acc.pay.profiles.col.rate")} value={formatFCFA(pr.rate)} />
                          <Row
                            label={t("acc.pay.profiles.col.allowance")}
                            value={pr.allowance > 0 ? formatFCFA(pr.allowance) : "—"}
                          />
                          <Row label={t("acc.pay.profiles.col.effective")} value={formatDate(pr.effectiveDate)} />
                          <Row label={t("acc.pay.profiles.col.frequency")} value={frequencyLabel(pr.frequency, t)} />
                        </div>
                        {canManage && (
                          <div className="mt-3">
                            <Button variant="outline" size="sm" onClick={() => openEditProfile(pr)}>
                              <Pencil className="size-3.5 mr-1" />
                              {t("common.edit")}
                            </Button>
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

        {/* ---------------------------------------------------- incentives tab */}
        <TabsContent value="incentives">
          <SectionCard title={t("acc.pay.incentives.title")} contentClassName="p-0">
            {incentivesError ? (
              <EmptyState
                icon={AlertTriangle}
                title={t("acc.loadError")}
                description={incentivesError}
                action={
                  <Button variant="outline" size="sm" onClick={() => void loadIncentives()}>
                    {t("common.tryAgain")}
                  </Button>
                }
              />
            ) : incentives === null ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : incentives.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title={t("acc.pay.incentives.emptyTitle")}
                description={t("acc.pay.incentives.emptyDesc")}
              />
            ) : (
              <>
                <div className="overflow-auto max-h-[560px]">
                  <Table className="min-w-[860px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("acc.shared.staff")}</TableHead>
                        <TableHead>{t("acc.pay.incentives.col.period")}</TableHead>
                        <TableHead className="text-right">{t("acc.shared.amount")}</TableHead>
                        <TableHead>{t("acc.pay.incentives.col.approved")}</TableHead>
                        <TableHead>{t("acc.shared.status")}</TableHead>
                        <TableHead>{t("acc.shared.method")}</TableHead>
                        {canManage && <TableHead className="text-right">{t("common.actions")}</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {incentives.map((inc) => (
                        <TableRow key={inc.id}>
                          <TableCell className="font-medium">{inc.staffName}</TableCell>
                          <TableCell className="tabular-nums">{inc.period}</TableCell>
                          <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                            {formatFCFA(inc.amount)}
                          </TableCell>
                          <TableCell className="text-muted-foreground whitespace-nowrap">
                            {formatDate(inc.approvedAt)} · {inc.approvedByName ?? "—"}
                          </TableCell>
                          <TableCell>
                            {inc.paymentStatus === "PAID" ? (
                              <div className="flex flex-col gap-0.5">
                                <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 whitespace-nowrap">
                                  {t("paymentStatus.PAID")}
                                </Badge>
                                <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                                  {formatDate(inc.paymentDate)}
                                </span>
                              </div>
                            ) : (
                              <Badge variant="outline" className="bg-stone-100 text-stone-600 border-stone-300 whitespace-nowrap">
                                {t("paymentStatus.UNPAID")}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <MethodBadge method={inc.paymentMethod} />
                          </TableCell>
                          {canManage && (
                            <TableCell className="text-right">
                              {inc.paymentStatus === "UNPAID" ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={payingIncentiveId === inc.id}
                                  onClick={() => {
                                    setPayingIncentive(inc);
                                    setIncentivePayForm({ paymentDate: todayIsoDate(), paymentMethod: "CASH" });
                                  }}
                                >
                                  <CheckCircle2 className="size-3.5 mr-1" />
                                  {t("acc.shared.markPaid")}
                                </Button>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* ------------------------------------------------ new period dialog */}
      <Dialog open={periodDialogOpen} onOpenChange={setPeriodDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.pay.dialog.newTitle")}</DialogTitle>
            <DialogDescription>{t("acc.pay.dialog.newDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="period-label">
                {t("acc.pay.dialog.label")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="period-label"
                maxLength={120}
                value={periodForm.label}
                onChange={(e) => setPeriodForm((f) => ({ ...f, label: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="period-start">
                  {t("acc.pay.dialog.start")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="period-start"
                  type="date"
                  value={periodForm.periodStart}
                  onChange={(e) => setPeriodForm((f) => ({ ...f, periodStart: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="period-end">
                  {t("acc.pay.dialog.end")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="period-end"
                  type="date"
                  value={periodForm.periodEnd}
                  onChange={(e) => setPeriodForm((f) => ({ ...f, periodEnd: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="period-notes">{t("acc.shared.notes")}</Label>
              <Textarea
                id="period-notes"
                rows={2}
                value={periodForm.notes}
                onChange={(e) => setPeriodForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
            <p className="text-xs text-muted-foreground">{t("acc.pay.dialog.prefillHint")}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPeriodDialogOpen(false)} disabled={savingPeriod}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void savePeriod()} disabled={savingPeriod}>
                {savingPeriod ? t("acc.shared.saving") : t("common.create")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ period detail dialog */}
      <Dialog open={detailPeriod !== null} onOpenChange={(o) => !o && setDetailPeriod(null)}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="pr-8">{detailPeriod?.label ?? ""}</DialogTitle>
            <DialogDescription>
              {detailPeriod
                ? `${formatDate(detailPeriod.periodStart)} → ${formatDate(detailPeriod.periodEnd)} · ${t(
                    "acc.pay.periods.col.lines"
                  )}: ${detailPeriod.lineCount}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {detailPeriod && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <PayrollStatusBadge status={detailPeriod.status} />
                <span className="text-xs text-muted-foreground">
                  {t("acc.pay.detail.createdBy", { name: detailPeriod.createdByName ?? "—" })}
                </span>
                {detailPeriod.approvedByName && (
                  <span className="text-xs text-muted-foreground">
                    · {t("acc.pay.detail.approvedBy", { name: detailPeriod.approvedByName })}{" "}
                    {detailPeriod.approvedAt ? `(${formatDate(detailPeriod.approvedAt)})` : ""}
                  </span>
                )}
              </div>

              {detailLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <StatCard
                      label={t("acc.pay.periods.col.netPay")}
                      value={formatFCFA(detailPeriod.totalNetPay)}
                      tone="info"
                    />
                    <StatCard label={t("acc.pay.periods.col.paid")} value={formatFCFA(detailPeriod.paidTotal)} />
                    <StatCard
                      label={t("acc.shared.outstanding")}
                      value={formatFCFA(Math.max(0, detailPeriod.totalNetPay - detailPeriod.paidTotal))}
                      tone="warning"
                    />
                  </div>

                  <div className="overflow-auto max-h-[320px] rounded-lg border">
                    <Table className="min-w-[880px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("acc.shared.staff")}</TableHead>
                          <TableHead className="text-right">{t("acc.pay.line.base")}</TableHead>
                          <TableHead className="text-right">{t("acc.pay.line.allowances")}</TableHead>
                          <TableHead className="text-right">{t("acc.pay.line.bonuses")}</TableHead>
                          <TableHead className="text-right">{t("acc.pay.line.deductions")}</TableHead>
                          <TableHead className="text-right">{t("acc.pay.line.advances")}</TableHead>
                          <TableHead className="text-right">{t("acc.pay.line.netPay")}</TableHead>
                          <TableHead>{t("acc.shared.status")}</TableHead>
                          <TableHead className="text-right">{t("common.actions")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(detailPeriod.lines ?? []).map((line) => (
                          <TableRow key={line.id}>
                            <TableCell className="font-medium">
                              {line.staffName}
                              {line.remarks && (
                                <p className="text-xs text-muted-foreground max-w-[200px] truncate">{line.remarks}</p>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{formatFCFA(line.baseSalary)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatFCFA(line.allowances)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatFCFA(line.bonuses)}</TableCell>
                            <TableCell className="text-right tabular-nums text-rose-700">
                              {formatFCFA(line.deductions)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-amber-700">
                              {formatFCFA(line.advancesRecovered)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                              {formatFCFA(line.netPay)}
                            </TableCell>
                            <TableCell>
                              <LinePayStatusBadge status={line.paymentStatus} />
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {detailPeriod.status === "DRAFT" && canManage && (
                                  <Button variant="ghost" size="sm" onClick={() => openEditLine(line)}>
                                    <Pencil className="size-3.5 mr-1" />
                                    {t("common.edit")}
                                  </Button>
                                )}
                                {line.paymentStatus === "PENDING" &&
                                  (detailPeriod.status === "APPROVED" ||
                                    detailPeriod.status === "PARTIALLY_PAID") &&
                                  canManage && (
                                    <Button variant="outline" size="sm" onClick={() => openPayLine(line)}>
                                      <Wallet className="size-3.5 mr-1" />
                                      {t("acc.shared.markPaid")}
                                    </Button>
                                  )}
                                {!(detailPeriod.status === "DRAFT" && canManage) &&
                                  !(
                                    line.paymentStatus === "PENDING" &&
                                    (detailPeriod.status === "APPROVED" ||
                                      detailPeriod.status === "PARTIALLY_PAID") &&
                                    canManage
                                  ) && <span className="text-muted-foreground text-sm">—</span>}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                        {(detailPeriod.lines ?? []).length === 0 && (
                          <TableRow>
                            <TableCell colSpan={9}>
                              <p className="text-center text-sm text-muted-foreground py-4">
                                {t("acc.pay.detail.noLines")}
                              </p>
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor="detail-notes">{t("acc.shared.notes")}</Label>
                      <Textarea
                        id="detail-notes"
                        rows={2}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder={t("common.optional")}
                        disabled={detailPeriod.status !== "DRAFT"}
                      />
                    </div>
                    <div className="flex sm:flex-col gap-2 sm:items-end sm:justify-end">
                      {detailPeriod.status === "DRAFT" && canManage && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={savingNotes}
                          onClick={() => void savePeriodNotes()}
                        >
                          <Save className="size-3.5 mr-1" />
                          {savingNotes ? t("acc.shared.saving") : t("common.save")}
                        </Button>
                      )}
                      {detailPeriod.status === "DRAFT" && canApprove && (
                        <motion.div {...pressable} className="inline-flex">
                          <Button
                            size="sm"
                            onClick={() => {
                              setPeriodToApprove(detailPeriod);
                              setConfirmApproveOpen(true);
                            }}
                          >
                            <BadgeCheck className="size-3.5 mr-1" />
                            {t("acc.shared.approve")}
                          </Button>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ approve confirm */}
      <AlertDialog open={confirmApproveOpen} onOpenChange={setConfirmApproveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("acc.pay.confirm.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("acc.pay.confirm.description", { label: periodToApprove?.label ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={approvingPeriod}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              disabled={approvingPeriod}
              onClick={(e) => {
                e.preventDefault();
                void approvePeriod();
              }}
            >
              {approvingPeriod ? t("acc.shared.approving") : t("acc.shared.approve")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ------------------------------------------------ line edit dialog */}
      <Dialog open={editingLine !== null} onOpenChange={(o) => !o && setEditingLine(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.pay.lineDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.pay.lineDialog.description", { staff: editingLine?.staffName ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <NumField
                id="line-base"
                label={t("acc.pay.line.base")}
                value={lineForm.baseSalary}
                onChange={(v) => setLineForm((f) => ({ ...f, baseSalary: v }))}
              />
              <NumField
                id="line-allowances"
                label={t("acc.pay.line.allowances")}
                value={lineForm.allowances}
                onChange={(v) => setLineForm((f) => ({ ...f, allowances: v }))}
              />
              <NumField
                id="line-bonuses"
                label={t("acc.pay.line.bonuses")}
                value={lineForm.bonuses}
                onChange={(v) => setLineForm((f) => ({ ...f, bonuses: v }))}
              />
              <NumField
                id="line-deductions"
                label={t("acc.pay.line.deductions")}
                value={lineForm.deductions}
                onChange={(v) => setLineForm((f) => ({ ...f, deductions: v }))}
              />
              <NumField
                id="line-advances"
                label={t("acc.pay.line.advances")}
                value={lineForm.advancesRecovered}
                onChange={(v) => setLineForm((f) => ({ ...f, advancesRecovered: v }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="line-remarks">{t("acc.shared.remarks")}</Label>
              <Textarea
                id="line-remarks"
                rows={2}
                value={lineForm.remarks}
                onChange={(e) => setLineForm((f) => ({ ...f, remarks: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingLine(null)} disabled={savingLine}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void saveLine()} disabled={savingLine}>
                <Save className="size-4 mr-1.5" />
                {savingLine ? t("acc.shared.saving") : t("common.saveChanges")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ mark line paid dialog */}
      <Dialog open={payingLine !== null} onOpenChange={(o) => !o && setPayingLine(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("acc.pay.payDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.pay.payDialog.description", {
                staff: payingLine?.staffName ?? "",
                amount: formatFCFA(payingLine?.netPay ?? null),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="payline-date">
                {t("acc.shared.date")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="payline-date"
                type="date"
                value={markPaidForm.paymentDate}
                onChange={(e) => setMarkPaidForm((f) => ({ ...f, paymentDate: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.method")}</Label>
              <PaymentMethodSelect
                value={markPaidForm.paymentMethod}
                onChange={(m) => setMarkPaidForm((f) => ({ ...f, paymentMethod: m }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="payline-ref">{t("acc.shared.transactionRef")}</Label>
              <Input
                id="payline-ref"
                maxLength={120}
                value={markPaidForm.transactionRef}
                onChange={(e) => setMarkPaidForm((f) => ({ ...f, transactionRef: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayingLine(null)} disabled={savingMarkPaid}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void markLinePaid()} disabled={savingMarkPaid}>
                <Wallet className="size-4 mr-1.5" />
                {savingMarkPaid ? t("acc.shared.saving") : t("acc.shared.markPaid")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ profile dialog */}
      <Dialog open={profileDialogOpen} onOpenChange={setProfileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingProfile
                ? t("acc.pay.profileDialog.editTitle")
                : t("acc.pay.profileDialog.newTitle")}
            </DialogTitle>
            <DialogDescription>{t("acc.pay.profileDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="profile-staff">
                {t("acc.shared.staff")} <span className="text-red-600">*</span>
              </Label>
              {editingProfile ? (
                <Input value={editingProfile.staffName} disabled />
              ) : (
                <StaffSelect
                  id="profile-staff"
                  value={profileForm.staffId}
                  onChange={(v) => setProfileForm((f) => ({ ...f, staffId: v }))}
                  staff={staff}
                  placeholder={t("acc.pay.profileDialog.selectStaff")}
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.pay.profiles.col.type")}</Label>
              {editingProfile ? (
                <Badge variant="secondary">
                  {remunerationLabel(editingProfile.remunerationType, lang)}
                </Badge>
              ) : (
                <Select
                  value={profileForm.remunerationType}
                  onValueChange={(v) => setProfileForm((f) => ({ ...f, remunerationType: v }))}
                >
                  <SelectTrigger className="w-full min-h-[44px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REMUNERATION_TYPES.map((rt) => (
                      <SelectItem key={rt} value={rt}>
                        {remunerationLabel(rt, lang)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumField
                id="profile-rate"
                label={t("acc.pay.profiles.col.rate")}
                value={profileForm.rate}
                onChange={(v) => setProfileForm((f) => ({ ...f, rate: v }))}
              />
              <NumField
                id="profile-allowance"
                label={t("acc.pay.profiles.col.allowance")}
                value={profileForm.allowance}
                onChange={(v) => setProfileForm((f) => ({ ...f, allowance: v }))}
              />
            </div>
            {!editingProfile && (
              <div className="space-y-1.5">
                <Label htmlFor="profile-effective">
                  {t("acc.pay.dialog.effectiveDate")} <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="profile-effective"
                  type="date"
                  value={profileForm.effectiveDate}
                  onChange={(e) => setProfileForm((f) => ({ ...f, effectiveDate: e.target.value }))}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{t("acc.pay.profiles.col.frequency")}</Label>
              <Select
                value={profileForm.frequency}
                onValueChange={(v) => setProfileForm((f) => ({ ...f, frequency: v }))}
              >
                <SelectTrigger className="w-full min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["MONTHLY", "WEEKLY", "DAILY"].map((fr) => (
                    <SelectItem key={fr} value={fr}>
                      {frequencyLabel(fr, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-remarks">{t("acc.shared.remarks")}</Label>
              <Textarea
                id="profile-remarks"
                rows={2}
                value={profileForm.remarks}
                onChange={(e) => setProfileForm((f) => ({ ...f, remarks: e.target.value }))}
                placeholder={t("common.optional")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProfileDialogOpen(false)} disabled={savingProfile}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void saveProfile()} disabled={savingProfile}>
                <Save className="size-4 mr-1.5" />
                {savingProfile
                  ? t("acc.shared.saving")
                  : editingProfile
                    ? t("common.saveChanges")
                    : t("common.create")}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ incentive pay dialog */}
      <Dialog open={payingIncentive !== null} onOpenChange={(o) => !o && setPayingIncentive(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("acc.pay.incentiveDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("acc.pay.incentiveDialog.description", {
                staff: payingIncentive?.staffName ?? "",
                amount: formatFCFA(payingIncentive?.amount ?? null),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="incpay-date">
                {t("acc.shared.date")} <span className="text-red-600">*</span>
              </Label>
              <Input
                id="incpay-date"
                type="date"
                value={incentivePayForm.paymentDate}
                onChange={(e) => setIncentivePayForm((f) => ({ ...f, paymentDate: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("acc.shared.method")}</Label>
              <PaymentMethodSelect
                value={incentivePayForm.paymentMethod}
                onChange={(m) => setIncentivePayForm((f) => ({ ...f, paymentMethod: m }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayingIncentive(null)} disabled={payingIncentiveId !== null}>
              {t("common.cancel")}
            </Button>
            <motion.div {...pressable} className="inline-flex">
              <Button onClick={() => void markIncentivePaid()} disabled={payingIncentiveId !== null}>
                {payingIncentiveId !== null ? t("acc.shared.saving") : t("acc.shared.markPaid")}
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

function NumField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "warning" | "success";
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span
        className={cn(
          "text-right font-medium tabular-nums",
          tone === "warning" && "text-amber-700",
          tone === "success" && "text-emerald-700"
        )}
      >
        {value}
      </span>
    </div>
  );
}

/** Frequency label with raw fallback (frequency is a free string server-side). */
function frequencyLabel(value: string, t: (key: string) => string): string {
  const key = `acc.frequency.${value}`;
  const translated = t(key);
  return translated === key ? value : translated;
}

export default PayrollView;

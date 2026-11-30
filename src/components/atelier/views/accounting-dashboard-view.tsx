"use client";

// OSSZ ATELIER — financial dashboard (accounting module).
// Preset date-range chips (today … year, custom) drive one aggregated payload:
// summary cards (revenue, expenses, payroll, advances, net result …), a
// revenue-vs-expenses line chart, an expense-category donut and a grouped
// monthly performance bar chart. Earthy palette only (teal/amber/green/rose).

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, qs } from "../client";
import { rangeLabel } from "../i18n/core";
import { useI18n } from "../i18n/use-i18n";
import { CardRise } from "../motion-bits";
import type { FinancialDashboard } from "../types";
import { EmptyState, PageHeader, SectionCard } from "../ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { DATE_RANGES } from "@/lib/atelier/constants";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Banknote,
  CalendarDays,
  CircleDollarSign,
  HandCoins,
  HardHat,
  Minus,
  PieChart as PieIcon,
  Receipt,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Palette (earthy tones only — teal / amber / green / rose / stone)
// ---------------------------------------------------------------------------

const CHART_COLORS = {
  revenue: "#0f766e", // teal-700
  payments: "#15803d", // green-700
  expenses: "#b45309", // amber-700
} as const;

const PIE_COLORS = [
  "#0f766e",
  "#b45309",
  "#44403c",
  "#15803d",
  "#be123c",
  "#78716c",
  "#a16207",
  "#4d7c0f",
  "#9a3412",
  "#57534e",
] as const;

function compactMoney(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(v);
}

/** Localized chart tooltip rendering FCFA values. */
function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string | number; value?: number | string; color?: string }>;
  label?: string | number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium mb-1">{label}</p>
      {payload.map((entry, i) => (
        <p key={i} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: entry.color }} />
            {entry.name}
          </span>
          <span className="font-semibold tabular-nums">{formatFCFA(Number(entry.value))}</span>
        </p>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Summary card (money-aware — smaller numerals to fit long FCFA amounts)
// ---------------------------------------------------------------------------

function DashCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  index = 0,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "default" | "success" | "danger" | "warning" | "info";
  index?: number;
}) {
  const tones: Record<string, string> = {
    default: "text-foreground",
    success: "text-emerald-700",
    danger: "text-red-700",
    warning: "text-amber-700",
    info: "text-teal-700",
  };
  return (
    <CardRise index={index}>
      <div className="rounded-xl border bg-card shadow-sm p-4 h-full">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide leading-tight">
            {label}
          </p>
          {Icon && (
            <span className="shrink-0 rounded-lg bg-primary/10 p-1.5">
              <Icon className="size-3.5 text-primary" />
            </span>
          )}
        </div>
        <p
          className={cn(
            "mt-2 text-lg sm:text-xl font-bold tabular-nums leading-tight break-words",
            tones[tone]
          )}
        >
          {value}
        </p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5 truncate">{hint}</p>}
      </div>
    </CardRise>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function AccountingDashboardView() {
  const { t, lang } = useI18n();

  const [preset, setPreset] = useState<string>("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [data, setData] = useState<FinancialDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((): Promise<void> => {
    if (preset === "custom" && (!from || !to)) return Promise.resolve();
    return api
      .get<{ dashboard: FinancialDashboard }>(
        `/api/atelier/accounting/dashboard${qs({ range: preset, from, to })}`
      )
      .then((res) => {
        if (res?.dashboard) {
          setError(null);
          setData(res.dashboard);
        } else {
          setData(null);
          setError(t("acc.dash.loadErrorFallback"));
        }
      })
      .catch((e) => {
        setData(null);
        setError(e instanceof Error ? e.message : t("acc.dash.loadErrorFallback"));
      });
  }, [preset, from, to, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const cards = data?.cards;
  const netResult = cards?.netOperatingResult;
  const netTone =
    netResult == null ? "default" : netResult < 0 ? "danger" : netResult > 0 ? "success" : "default";

  const categoryTotal =
    data?.categoryBreakdown?.reduce((sum, c) => sum + (c.amount ?? 0), 0) ?? 0;

  return (
    <div>
      <PageHeader title={t("acc.dash.title")} description={t("acc.dash.subtitle")}>
        <Button variant="outline" size="sm" onClick={() => void load()} aria-label={t("acc.dash.refresh")}>
          <RefreshCw className="size-4 mr-1.5" />
          {t("acc.dash.refresh")}
        </Button>
      </PageHeader>

      {/* range chips */}
      <CardRise className="mb-4">
        <div className="rounded-xl border bg-card shadow-sm p-4">
          <div className="flex flex-wrap items-center gap-2">
            {DATE_RANGES.map((r) => (
              <motion.button
                key={r}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setPreset(r);
                  setData(null);
                }}
                className={cn(
                  "rounded-full border px-3 min-h-[36px] text-xs font-medium transition-colors",
                  preset === r
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background hover:bg-accent"
                )}
                aria-pressed={preset === r}
              >
                {rangeLabel(r, lang)}
              </motion.button>
            ))}
          </div>
          {preset === "custom" && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dash-from">{t("acc.shared.from")}</Label>
                <Input
                  id="dash-from"
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dash-to">{t("acc.shared.to")}</Label>
                <Input id="dash-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
          )}
          {data && (
            <p className="mt-3 text-xs text-muted-foreground">
              {rangeLabel(data.range.preset, lang)} · {formatDate(data.range.from)} →{" "}
              {formatDate(data.range.to)}
            </p>
          )}
        </div>
      </CardRise>

      {error ? (
        <EmptyState
          icon={AlertTriangle}
          title={t("acc.loadError")}
          description={error}
          action={
            <Button variant="outline" size="sm" onClick={() => void load()}>
              {t("common.tryAgain")}
            </Button>
          }
        />
      ) : data === null ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Skeleton className="h-72 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      ) : (
        <>
          {/* ------------------------------------------------------ cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 mb-4">
            <DashCard
              index={0}
              label={t("acc.dash.card.totalRevenue")}
              value={formatFCFA(cards?.totalRevenue)}
              icon={Wallet}
              tone="info"
            />
            <DashCard
              index={1}
              label={t("acc.dash.card.paymentsReceived")}
              value={formatFCFA(cards?.paymentsReceived)}
              icon={Banknote}
              tone="success"
            />
            <DashCard
              index={2}
              label={t("acc.dash.card.outstandingBalances")}
              value={formatFCFA(cards?.outstandingBalances)}
              icon={CircleDollarSign}
              tone="warning"
            />
            <DashCard
              index={3}
              label={t("acc.dash.card.totalExpenses")}
              value={formatFCFA(cards?.totalExpenses)}
              icon={Receipt}
            />
            <DashCard
              index={4}
              label={t("acc.dash.card.pendingExpenses")}
              value={formatFCFA(cards?.pendingExpenses)}
              icon={Receipt}
              tone="warning"
            />
            <DashCard
              index={5}
              label={t("acc.dash.card.totalSalaries")}
              value={formatFCFA(cards?.totalSalaries)}
              icon={HardHat}
            />
            <DashCard
              index={6}
              label={t("acc.dash.card.salariesOutstanding")}
              value={formatFCFA(cards?.salariesOutstanding)}
              icon={HardHat}
              tone="warning"
            />
            <DashCard
              index={7}
              label={t("acc.dash.card.advancesOutstanding")}
              value={formatFCFA(cards?.advancesOutstanding)}
              icon={HandCoins}
              tone="warning"
            />
            <DashCard
              index={8}
              label={t("acc.dash.card.incentivesPayable")}
              value={formatFCFA(cards?.incentivesPayable)}
              icon={Sparkles}
              tone="warning"
            />
            <DashCard
              index={9}
              label={t("acc.dash.card.netOperatingResult")}
              value={formatFCFA(netResult)}
              hint={
                netResult == null
                  ? undefined
                  : netResult < 0
                    ? t("acc.dash.card.negativeResult")
                    : netResult > 0
                      ? t("acc.dash.card.positiveResult")
                      : t("acc.dash.card.balancedResult")
              }
              icon={netResult != null && netResult < 0 ? TrendingDown : TrendingUp}
              tone={netTone as "default" | "success" | "danger"}
            />
            <DashCard
              index={10}
              label={t("acc.dash.card.currentMonthRevenue")}
              value={formatFCFA(cards?.currentMonthRevenue)}
              icon={CalendarDays}
              tone="info"
            />
            <DashCard
              index={11}
              label={t("acc.dash.card.currentMonthExpenses")}
              value={formatFCFA(cards?.currentMonthExpenses)}
              icon={CalendarDays}
            />
          </div>

          {/* ---------------------------------------------- charts row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
            <SectionCard title={t("acc.dash.chart.revenueExpenses")} contentClassName="p-4">
              {data.series.length === 0 ? (
                <EmptyState
                  icon={TrendingUp}
                  title={t("acc.dash.chart.noData")}
                  description={t("acc.dash.chart.noDataDesc")}
                />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        tickFormatter={(v: number) => compactMoney(v)}
                      />
                      <RechartsTooltip content={<ChartTooltip />} />
                      <Line
                        type="monotone"
                        dataKey="revenue"
                        name={t("acc.dash.legend.revenue")}
                        stroke={CHART_COLORS.revenue}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="expenses"
                        name={t("acc.dash.legend.expenses")}
                        stroke={CHART_COLORS.expenses}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>

            <SectionCard title={t("acc.dash.chart.categories")} contentClassName="p-4">
              {data.categoryBreakdown.length === 0 ? (
                <EmptyState
                  icon={PieIcon}
                  title={t("acc.dash.chart.noData")}
                  description={t("acc.dash.chart.noCategories")}
                />
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="h-56 w-full sm:w-1/2">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.categoryBreakdown}
                          dataKey="amount"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={80}
                          paddingAngle={2}
                          strokeWidth={1}
                        >
                          {data.categoryBreakdown.map((_, i) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full sm:w-1/2 max-h-56 overflow-y-auto pr-1 space-y-1.5">
                    {data.categoryBreakdown.map((c, i) => {
                      const share =
                        categoryTotal > 0 ? Math.round((c.amount / categoryTotal) * 100) : 0;
                      return (
                        <div key={c.name} className="flex items-center justify-between gap-3 text-sm">
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="size-2.5 rounded-full shrink-0"
                              style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                            />
                            <span className="truncate">{c.name}</span>
                          </span>
                          <span className="text-right shrink-0">
                            <span className="font-medium tabular-nums">{formatFCFA(c.amount)}</span>
                            <span className="text-xs text-muted-foreground ml-1.5">{share}%</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </SectionCard>
          </div>

          {/* ---------------------------------------------- monthly chart */}
          <SectionCard title={t("acc.dash.chart.monthly")} contentClassName="p-4" className="mb-4">
            {data.monthly.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title={t("acc.dash.chart.noData")}
                description={t("acc.dash.chart.noDataDesc")}
              />
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tickFormatter={(v: number) => compactMoney(v)}
                    />
                    <RechartsTooltip content={<ChartTooltip />} />
                    <Bar
                      dataKey="revenue"
                      name={t("acc.dash.legend.revenue")}
                      fill={CHART_COLORS.revenue}
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="payments"
                      name={t("acc.dash.legend.payments")}
                      fill={CHART_COLORS.payments}
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="expenses"
                      name={t("acc.dash.legend.expenses")}
                      fill={CHART_COLORS.expenses}
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>

          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Minus className="size-3" />
            {t("acc.dash.footerNote")}
          </p>
        </>
      )}
    </div>
  );
}

export default AccountingDashboardView;

"use client";

// OSSZ ATELIER — financial reports view (accounting module).
// Generates the 13 server-side financial reports for a date range: translated
// column headers (t(labelKey) with humanized fallback), money columns right-
// aligned in FCFA, a totals footer, CSV export (BOM for Excel) and printing.

import { useCallback, useState } from "react";
import { motion } from "framer-motion";
import { api, qs } from "../client";
import { useI18n } from "../i18n/use-i18n";
import { CardRise, pressable } from "../motion-bits";
import type { ReportResult } from "../types";
import { EmptyState, PageHeader, SectionCard } from "../ui-bits";
import { Button } from "@/components/ui/button";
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
import { useToast } from "@/hooks/use-toast";
import { ACCOUNTING_REPORTS } from "@/lib/atelier/constants";
import { formatDate, formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AlertTriangle, FileSpreadsheet, Printer, RefreshCw, Search } from "lucide-react";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Keys whose values are money (rendered with formatFCFA). */
const MONEY_KEY_RE =
  /(amount|total|paid|balance|revenue|expense|net|salary|salaries|value|cost|price|outstanding|payments|recovered|advance|bonus|allowance|deduction|contribution|material|transport|labour)/i;

/** Keys rendered as a percentage (never FCFA). */
const PERCENT_KEY_RE = /(margin|percent|pct|rate)/i;

function isMoneyKey(key: string): boolean {
  return MONEY_KEY_RE.test(key) && !PERCENT_KEY_RE.test(key);
}

function isNumericColumn(
  key: string,
  rows: Array<Record<string, string | number | null>>
): boolean {
  // a numeric column has a number in the first row carrying a value
  return rows.some((r) => typeof r[key] === "number");
}

function formatNumber(value: number): string {
  const locale = navigator.language || "en";
  return new Intl.NumberFormat(locale).format(value);
}

function isPercentKey(key: string): boolean {
  return PERCENT_KEY_RE.test(key);
}

/** ISO date strings are rendered with the localized date format. */
function looksLikeIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}([T ].*)?$/.test(value);
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function AccountingReportsView() {
  const { toast } = useToast();
  const { t } = useI18n();

  const [type, setType] = useState<string>("monthly");
  const [from, setFrom] = useState<string>(defaultMonthStart());
  const [to, setTo] = useState<string>(defaultToday());

  const [report, setReport] = useState<ReportResult | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.get<{ report: ReportResult }>(
        `/api/atelier/accounting/reports${qs({ type, from, to })}`
      );
      if (res?.report) {
        setReport(res.report);
      } else {
        setError(t("acc.rep.missingResult"));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("acc.rep.loadErrorFallback"));
      setReport(null);
    } finally {
      setGenerating(false);
    }
  }, [type, from, to, t]);

  function headerLabel(labelKey: string): string {
    const translated = t(labelKey);
    if (translated !== labelKey) return translated;
    // Missing dictionary entry — humanize the trailing key segment.
    const last = labelKey.split(".").pop() ?? labelKey;
    return last
      .replace(/_/g, " ")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/\s+/g, " ")
      .trim();
  }

  function cellValue(key: string, value: string | number | null): string {
    if (value == null) return "—";
    if (typeof value === "number") {
      if (isMoneyKey(key) && !isPercentKey(key)) return formatFCFA(value);
      if (isPercentKey(key)) return `${formatNumber(value)} %`;
      return formatNumber(value);
    }
    if (looksLikeIsoDate(value)) return formatDate(value);
    return value;
  }

  function isMoney(key: string, rows: Array<Record<string, string | number | null>>): boolean {
    return isMoneyKey(key) && isNumericColumn(key, rows);
  }

  function exportCsv(): void {
    if (!report) return;
    const header = report.columns.map((c) => headerLabel(c.labelKey));
    const body = report.rows.map((row) => report.columns.map((c) => row[c.key] ?? ""));
    const hasTotals = report.columns.some((c) => report.totals?.[c.key] != null);
    const totals = hasTotals
      ? [
          t("acc.rep.total"),
          ...report.columns.slice(1).map((c) => report.totals?.[c.key] ?? ""),
        ]
      : [];
    const rows = [header, ...body, ...(hasTotals ? [totals] : [])];
    downloadCsvBlob(`ossz-${report.type}-${to || defaultToday()}.csv`, rows);
  }

  // ----------------------------------------------------------------- render

  return (
    <div>
      <PageHeader title={t("acc.rep.title")} description={t("acc.rep.subtitle")} />

      {/* controls — hidden when printing */}
      <CardRise className="mb-4 print:hidden">
        <div className="rounded-xl border bg-card shadow-sm p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="rep-type">{t("acc.rep.type")}</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="rep-type" className="w-full min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACCOUNTING_REPORTS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`acc.report.${r}.title`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-from">{t("acc.shared.from")}</Label>
              <Input
                id="rep-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-to">{t("acc.shared.to")}</Label>
              <Input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <motion.div {...pressable} className="inline-flex">
              <Button className="w-full min-h-[44px]" onClick={() => void generate()} disabled={generating}>
                <Search className="size-4 mr-1.5" />
                {generating ? t("acc.rep.generating") : t("acc.rep.generate")}
              </Button>
            </motion.div>
          </div>
        </div>
      </CardRise>

      {error ? (
        <EmptyState
          icon={AlertTriangle}
          title={t("acc.rep.loadError")}
          description={error}
          action={
            <Button variant="outline" size="sm" onClick={() => void generate()}>
              {t("common.tryAgain")}
            </Button>
          }
        />
      ) : generating ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-64" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : report ? (
        <SectionCard
          title={t(`acc.report.${report.type}.title`)}
          contentClassName="p-0"
          action={
            <div className="flex items-center gap-2 print:hidden">
              <Button variant="outline" size="sm" onClick={exportCsv}>
                <FileSpreadsheet className="size-4 mr-1" />
                {t("acc.rep.exportCsv")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="size-4 mr-1" />
                {t("acc.rep.print")}
              </Button>
            </div>
          }
        >
          <div className="p-4 border-b flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-muted-foreground">
              {t("acc.rep.generatedFor", {
                from: report.from ? formatDate(report.from) : "—",
                to: report.to ? formatDate(report.to) : "—",
              })}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("acc.rep.rowCount", { count: report.rows.length })}
            </p>
          </div>
          {report.rows.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title={t("acc.rep.empty.title")}
              description={t("acc.rep.empty.desc")}
            />
          ) : (
            <div className="overflow-auto max-h-[640px]">
              <Table
                className={cn(
                  "min-w",
                  report.columns.length > 5 ? "min-w-[1000px]" : "min-w-[640px]"
                )}
              >
                <TableHeader>
                  <TableRow>
                    {report.columns.map((c) => (
                      <TableHead
                        key={c.key}
                        className={cn(
                          c.align === "right" || isMoney(c.key, report.rows)
                            ? "text-right"
                            : undefined
                        )}
                      >
                        {headerLabel(c.labelKey)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.rows.map((row, i) => (
                    <TableRow key={i}>
                      {report.columns.map((c) => (
                        <TableCell
                          key={c.key}
                          className={cn(
                            (c.align === "right" || isMoney(c.key, report.rows)) &&
                              "text-right tabular-nums"
                          )}
                        >
                          {cellValue(c.key, row[c.key])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
                {report.columns.some((c) => report.totals?.[c.key] != null) && (
                  <tfoot className="sticky bottom-0 bg-card border-t font-semibold shadow-[0_-1px_0_hsl(var(--border))]">
                    <TableRow>
                      {report.columns.map((c, idx) => {
                        const total = report.totals?.[c.key];
                        return (
                          <TableCell
                            key={c.key}
                            className={cn(
                              (c.align === "right" || isMoney(c.key, report.rows)) &&
                                "text-right tabular-nums",
                              idx === 0 && "font-semibold"
                            )}
                          >
                            {idx === 0 && total == null
                              ? t("acc.rep.total")
                              : total == null
                                ? ""
                                : typeof total === "number"
                                  ? isMoneyKey(c.key)
                                    ? formatFCFA(total)
                                    : isPercentKey(c.key)
                                      ? `${formatNumber(total)} %`
                                      : formatNumber(total)
                                  : String(total)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  </tfoot>
                )}
              </Table>
            </div>
          )}
        </SectionCard>
      ) : (
        <EmptyState
          icon={RefreshCw}
          title={t("acc.rep.placeholder.title")}
          description={t("acc.rep.placeholder.desc")}
          action={
            <Button size="sm" onClick={() => void generate()} disabled={generating}>
              <Search className="size-4 mr-1.5" />
              {t("acc.rep.generate")}
            </Button>
          }
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

function defaultToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

function defaultMonthStart(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** CSV download with a BOM so Excel opens UTF-8 correctly. */
function downloadCsvBlob(filename: string, rows: Array<Array<string | number | null>>): void {
  const csv = rows.map((r) => r.map(csvCell).join(",")).join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default AccountingReportsView;

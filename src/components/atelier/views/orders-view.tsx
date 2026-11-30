"use client";

// OSSZ ATELIER — order registry: filter orders and jump into the unified
// creation wizard or the order detail view (creation/editing/detail now live
// in order-create-view / order-detail-view).

import { useCallback, useEffect, useState } from "react";
import { api, qs } from "../client";
import { can, useAppStore } from "../store";
import { useI18n } from "../i18n/use-i18n";
import { priorityLabel } from "../i18n/core";
import type { OrderSummary } from "../types";
import { DueDate, EmptyState, PageHeader, PriorityBadge, ProgressCell } from "../ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PRIORITIES } from "@/lib/atelier/constants";
import { formatFCFA, formatDate } from "@/lib/format";
import { AlertTriangle, Package, Plus, Search } from "lucide-react";

function useDebounced<T>(value: T, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function isPast(iso: string | null): boolean {
  return !!iso && new Date(iso).getTime() < Date.now();
}

export function OrdersView() {
  const user = useAppStore((s) => s.user);
  const openOrder = useAppStore((s) => s.openOrder);
  const startNewOrder = useAppStore((s) => s.startNewOrder);
  const { t, lang } = useI18n();
  const canManage = can(user, "orders.manage");

  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const debouncedSearch = useDebounced(search);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ orders: OrderSummary[] }>(
        `/api/atelier/orders${qs({ search: debouncedSearch, priority, from, to })}`
      );
      setOrders(res.orders ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("orders.loadFail"));
    }
  }, [debouncedSearch, priority, from, to, t]);

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [load]);

  const hasFilters = !!search || !!priority || !!from || !!to;

  return (
    <div>
      <PageHeader
        title={t("orders.title")}
        description={t("orders.subtitle")}
      >
        {canManage && (
          <Button onClick={() => startNewOrder()}>
            <Plus className="size-4 mr-1.5" />
            {t("orders.register")}
          </Button>
        )}
      </PageHeader>

      <div className="mb-4 flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("orders.searchPlaceholder")}
            className="pl-8"
            aria-label={t("orders.searchLabel")}
          />
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <Select value={priority || "all"} onValueChange={(v) => setPriority(v === "all" ? "" : v)}>
            <SelectTrigger className="w-[150px]" aria-label={t("orders.filterPriorityLabel")}>
              <SelectValue placeholder={t("orders.priorityPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("orders.allPriorities")}</SelectItem>
              {PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {priorityLabel(p, lang)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-[145px]"
              aria-label={t("orders.fromDateLabel")}
            />
            <span className="text-muted-foreground text-sm">{t("orders.toLabel")}</span>
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-[145px]"
              aria-label={t("orders.toDateLabel")}
            />
          </div>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("");
                setPriority("");
                setFrom("");
                setTo("");
              }}
            >
              {t("orders.clear")}
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <EmptyState
          icon={AlertTriangle}
          title={t("orders.loadFailedTitle")}
          description={error}
          action={
            <Button variant="outline" size="sm" onClick={load}>
              {t("common.tryAgain")}
            </Button>
          }
        />
      ) : orders === null ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-lg border">
          <EmptyState
            icon={Package}
            title={hasFilters ? t("orders.emptyFiltersTitle") : t("orders.emptyTitle")}
            description={
              hasFilters
                ? t("orders.emptyFiltersDesc")
                : t("orders.emptyDesc")
            }
            action={
              canManage && !hasFilters ? (
                <Button size="sm" onClick={() => startNewOrder()}>
                  <Plus className="size-4 mr-1.5" />
                  {t("orders.register")}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="rounded-lg border overflow-x-auto">
          <Table className="min-w-[980px]">
            <TableHeader>
              <TableRow>
                <TableHead>{t("orders.colOrder")}</TableHead>
                <TableHead>{t("orders.colCustomer")}</TableHead>
                <TableHead>{t("orders.colGarment")}</TableHead>
                <TableHead className="text-center">{t("orders.colPieces")}</TableHead>
                <TableHead>{t("orders.colPriority")}</TableHead>
                <TableHead>{t("orders.colDelivery")}</TableHead>
                <TableHead className="min-w-52">{t("orders.colProduction")}</TableHead>
                <TableHead>{t("orders.colRegistered")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow
                  key={o.id}
                  className="cursor-pointer"
                  onClick={() => openOrder(o.id)}
                >
                  <TableCell className="font-medium whitespace-nowrap">
                    <p className="flex items-center gap-2">
                      {o.orderNumber}
                      {o.isDraft && (
                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300">
                          {t("od.draft")}
                        </Badge>
                      )}
                    </p>
                    {o.totalValue != null && (
                      <p className="text-xs text-muted-foreground tabular-nums">{formatFCFA(o.totalValue)}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium truncate">{o.customerName}</p>
                    <p className="text-xs text-muted-foreground truncate">{o.customerPhone}</p>
                  </TableCell>
                  <TableCell className="max-w-56">
                    <p className="truncate">{o.description}</p>
                    <p className="text-xs text-muted-foreground truncate">{o.garmentCategory}</p>
                  </TableCell>
                  <TableCell className="text-center tabular-nums">{o.numberOfPieces}</TableCell>
                  <TableCell>
                    <PriorityBadge priority={o.priority} />
                  </TableCell>
                  <TableCell>
                    <DueDate deadline={o.expectedDeliveryDate} overdue={isPast(o.expectedDeliveryDate)} />
                  </TableCell>
                  <TableCell>
                    <ProgressCell value={o.avgProgress} />
                    <p className="text-xs text-muted-foreground mt-1">
                      {o.taskCount === 0
                        ? t("orders.noTasks")
                        : t(o.taskCount > 1 ? "orders.tasksDonePlural" : "orders.tasksDone", {
                            done: o.completedTaskCount,
                            total: o.taskCount,
                          })}
                    </p>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDate(o.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

"use client";

// OSSZ ATELIER — application root: session bootstrap + view router.
// Views render inside PageTransition for smooth, mobile-app-style changes.

import { useEffect } from "react";
import { useAppStore } from "./store";
import { LoginView } from "./login-view";
import { AppShell } from "./app-shell";
import { useI18n } from "./i18n/use-i18n";
import { DashboardView } from "./views/dashboard-view";
import { TasksView } from "./views/tasks-view";
import { TaskCreateView } from "./views/task-create-view";
import { TaskDetailView } from "./views/task-detail-view";
import { CustomersView } from "./views/customers-view";
import { OrdersView } from "./views/orders-view";
import { UsersView } from "./views/users-view";
import { PerformanceView } from "./views/performance-view";
import { IncentivesView } from "./views/incentives-view";
import { ReportsView } from "./views/reports-view";
import { AuditView } from "./views/audit-view";
import { StagesView } from "./views/stages-view";
import { NotificationsView } from "./views/notifications-view";
import { OrderCreateView } from "./views/order-create-view";
import { OrderDetailView } from "./views/order-detail-view";
import { AccountingDashboardView } from "./views/accounting-dashboard-view";
import { IncomeView } from "./views/income-view";
import { ExpensesView } from "./views/expenses-view";
import { PayrollView } from "./views/payroll-view";
import { AdvancesView } from "./views/advances-view";
import { SuppliersView } from "./views/suppliers-view";
import { AccountingReportsView } from "./views/accounting-reports-view";
import { ErrorBoundary } from "./error-boundary";
import { PageTransition } from "./motion-bits";
import { Scissors } from "lucide-react";

export default function AtelierApp() {
  const status = useAppStore((s) => s.status);
  const view = useAppStore((s) => s.view);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const applyStoredLang = useAppStore((s) => s.applyStoredLang);
  const { t } = useI18n();

  useEffect(() => {
    applyStoredLang();
    bootstrap();
  }, [applyStoredLang, bootstrap]);

  if (status === "loading") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
        <div className="size-16 rounded-2xl bg-primary/10 flex items-center justify-center">
          <Scissors className="size-7 text-primary" />
        </div>
        <p className="font-display text-lg font-semibold">OSSZ Atelier</p>
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return <LoginView />;
  }

  return (
    <AppShell>
      <ErrorBoundary label={view}>
        <PageTransition keyName={view}>{renderView(view)}</PageTransition>
      </ErrorBoundary>
    </AppShell>
  );
}

function renderView(view: string) {
  switch (view) {
    case "tasks":
      return <TasksView />;
    case "task-create":
      return <TaskCreateView />;
    case "task-detail":
      return <TaskDetailView />;
    case "orders":
      return <OrdersView />;
    case "order-create":
      return <OrderCreateView />;
    case "order-detail":
      return <OrderDetailView />;
    case "customers":
      return <CustomersView />;
    case "users":
      return <UsersView />;
    case "performance":
      return <PerformanceView />;
    case "incentives":
      return <IncentivesView />;
    case "reports":
      return <ReportsView />;
    case "audit":
      return <AuditView />;
    case "stages":
      return <StagesView />;
    case "notifications":
      return <NotificationsView />;
    case "accounting-dashboard":
      return <AccountingDashboardView />;
    case "income":
      return <IncomeView />;
    case "expenses":
      return <ExpensesView />;
    case "payroll":
      return <PayrollView />;
    case "advances":
      return <AdvancesView />;
    case "suppliers":
      return <SuppliersView />;
    case "accounting-reports":
      return <AccountingReportsView />;
    default:
      return <DashboardView />;
  }
}

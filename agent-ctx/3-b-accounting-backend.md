# Task 3-b — ACCOUNTING BACKEND (OSSZ ATELIER)

Agent: 3-b (accounting backend) · Status: COMPLETE · All curl checks passed · `bun run lint` clean.

## Files written (owned by this agent)

Routes under `src/app/api/atelier/accounting/`:
- `dashboard/route.ts` — GET (range preset or custom from/to → resolveRange + computeDashboard; accounting.view) → `{ dashboard: FinancialDashboard }`
- `payments/route.ts` — GET (filters search/orderId/from/to/method, orderBy paymentDate desc, running priorPaid per order computed from full ascending payment history) + POST (accounting.manage; order must exist, NOT draft, totalValue set → else 400 "Set the order value before recording payments."; amount > outstanding → 409 `Payment exceeds the outstanding balance of X FCFA`; PAY-#### ref; audit PAYMENT_RECORDED) → `{ payment: PaymentRow }` 201
- `payments/orders/route.ts` — GET (all orders with totalValue != null; paidTotal via `db.payment.groupBy`; includes drafts, isDraft flag exposed) → `{ orders: [...] }`
- `expenses/route.ts` — GET (filters search/categoryId/status/orderId/staffId/from/to; serializeExpense) + POST (accounting.manage; category must exist+active; receiptData must be `data:` URL ≤ 950k chars → 400 "Receipt file is too large (maximum ~700KB)"; EXP-####; audit EXPENSE_RECORDED)
- `expenses/[id]/route.ts` — PATCH actions: `update` (manage; only DRAFT/PENDING), `submit` (manage; DRAFT→PENDING), `approve` (approve; PENDING→APPROVED), `reject` (approve; reason prefixed into remarks `Rejected: {reason} | old`), `markPaid` (manage; APPROVED→PAID, paymentDate default now). Audits EXPENSE_* each.
- `expense-categories/route.ts` + `expense-categories/[id]/route.ts` — GET (36 seeded + expenseCount via groupBy), POST (name unique-insensitive → 409; code auto `CAT-####`), PATCH (name/group/description/isActive)
- `salary-profiles/route.ts` + `[id]/route.ts` — accounting.salaries ONLY. POST: soft-warn (`warning` field in response) when the staff already has ACTIVE profiles. PATCH: rate/allowance/status/frequency/remunerationType/remarks.
- `payroll/route.ts` — GET (periods + lineCount/totalNetPay/paidTotal aggregates) + POST (label unique; auto lines from latest ACTIVE profile per staff: base=rate if MONTHLY_FIXED else 0, allowances, advancesRecovered = min(staff outstanding advances, base+allowances), netPay computed; period+createMany in one tx; audit PAYROLL_CREATED)
- `payroll/[id]/route.ts` — GET (period + lines) + PATCH `approve` (accounting.approve; DRAFT→APPROVED, approvedBy/At) / `updateNotes` (salaries)
- `payroll/[id]/lines/[lineId]/route.ts` — PATCH edit (salaries; period DRAFT only; netPay recomputed; advancesRecovered ≤ staff outstanding → else 400) + PATCH `{action:"markPaid"}` (salaries; period APPROVED/PARTIALLY_PAID only; sets PAID + paymentDate/method/transactionRef; creates FIFO `AdvanceRecovery` rows (source PAYROLL) against DISBURSED/PARTIALLY_RECOVERED advances and updates their recoveredAmount/status; recomputes period status PAID/PARTIALLY_PAID; notifies staff SALARY_PAID; audit PAYROLL_LINE_PAID)
- `advances/route.ts` + `[id]/route.ts` + `[id]/recoveries/route.ts` — GET (filters staffId/status; recoveries array included), POST (manage; ADV-####; PENDING_APPROVAL), PATCH approve/disburse (approve perm; disburse notifies staff ADVANCE_DISBURSED)/cancel (only when recoveredAmount == 0), recoveries POST (manage; amount ≤ outstanding; MANUAL source; updates status PARTIALLY/FULLY_RECOVERED; audit ADVANCE_RECOVERED)
- `suppliers/route.ts` + `[id]/route.ts` — GET (purchaseCount/totalPurchases via groupBy), POST/PATCH (manage)
- `purchases/route.ts` + `[id]/route.ts` — GET (filters supplierId/orderId/paymentStatus/from/to; items included), POST (manage; items 1..50, lineTotal = round(qty×unitPrice) server-side, paidAmount ≤ totalCost, paymentStatus derived UNPAID/PARTIALLY_PAID/PAID; PUR-####; audit PURCHASE_RECORDED), PATCH paidAmount/paymentMethod → recompute status (audit PURCHASE_PAYMENT_UPDATED)
- `order-costs/route.ts` — POST (manage; `{ allocation: {id, orderId, amount, note, date, allocatedByName} }` 201; audit LABOUR_ALLOCATED) + DELETE ?id= (audit LABOUR_ALLOCATION_REMOVED) → `{ ok: true }`
- `incentive-payments/route.ts` + `[id]/route.ts` — GET (accounting.view) → `{ incentives: IncentivePaymentRow[] }`; PATCH `{action:"markPaid"}` (permission `incentives.payment`; updates IncentivePayment AND mirrors paymentStatus/paymentDate to source IncentiveRecord; notifies staff INCENTIVE_PAID; audit INCENTIVE_PAID)
- `reports/route.ts` — GET (accounting.reports; type ∈ 13 values; from/to default current year). All 13 report types implemented with real DB data; rows are primitives only; columns use i18n `labelKey`s `acc.report.col*` (see below).

Edited (only permitted files):
- `src/lib/atelier/finance.ts` — added: serializeRecovery/AdvanceRecoveryRow; serializeAdvance now takes optional `recoveries` param (returns `recoveries: AdvanceRecoveryRow[]`); outstandingAdvancesForStaff(staffIds); serializeExpenseCategory, serializeSalaryProfile, serializePayrollLine, serializePayrollPeriod (with lineCount/totalNetPay/paidTotal + optional lines), serializeSupplier, serializePurchase, derivePurchasePaymentStatus, serializeIncentivePayment + row types.
- `src/app/api/atelier/incentives/records/[id]/route.ts` — REVIEW APPROVED now wraps record update + IncentivePayment upsert (incentiveRecordId unique; amount = round(approvedAmount); approvedAt/By mirrored) in ONE transaction + audit `INCENTIVE_PAYABLE_CREATED`; PAYMENT action now also updates/creates the matching IncentivePayment (paymentStatus PAID + paymentDate + optional paymentMethod — schema gained optional `paymentMethod` field). All existing behavior/response shapes preserved.

## Report labelKeys (frontend must translate these)

acc.report.colDate, colReference, colDescription, colOrder, colCustomer, colStaff, colSupplier, colAmount, colCount, colCategory, colGroup, colStatus, colPeriod, colMonth, colTotalCost, colPaid, colOutstanding, colMethod, colRevenue, colPayments, colExpenses, colNet, colSalaries, colNetOperating, colMargin, colOrderValue, colMaterials, colTransport, colOther, colLabour, colGrossContribution, colStaffCount, colBase, colAllowances, colBonuses, colDeductions, colAdvancesRecovered, colNetPay, colPaidTotal, colSince, colRecoveredAmount, colDateIssued.

Snapshot reports (outstandingSalaries, staffAdvances, outstandingBalances, orderProfitability) return `from/to: null`; range-bound reports return ISO bounds.

## Money rules honored

Revenue = non-draft Order.totalValue by orderDate; Payments by paymentDate; Expenses = APPROVED/PAID only by dateIncurred; Salaries = payroll netPay of APPROVED/PARTIALLY_PAID/PAID periods; purchases tracked separately; advances recovery never creates expenses; incentive payables counted once via IncentivePayment.

## Verified (curl, MGMT + STAFF tokens)

1. dashboard MGMT 200 {dashboard} (12 cards, series, categoryBreakdown, monthly); STAFF 403.
2. payments/orders initially `[]` (all totalValue null); after setting OSSZ-2026-001=150000 (prisma one-liner — PATCH orders route does NOT accept totalValue, zod strips it): POST 75000 → outstandingAfter 75000 (PAY-0001); POST 30000 → outstandingAfter 45000 (PAY-0002); POST 50000 → 409 "Payment exceeds the outstanding balance of 45000 FCFA"; GET payments shows both with correct running balances; payment on valueless order → 400 "Set the order value before recording payments."
3. EXP-0001 (TRANSPORT cat, orderId+staffId) → approve → markPaid; dashboard totalExpenses 8000.
4. Salary profile (MONTHLY_FIXED 100000, allowance 10000) → payroll period auto-line (base 100000, allow 10000, advRec 0, netPay 110000) → period approve → line markPaid CASH → line PAID, period PAID, paidTotal 110000.
5. ADV-0001 20000 → approve → disburse → recovery 5000 → PARTIALLY_RECOVERED/outstanding 15000; new payroll suggests advancesRecovered 15000 (netPay 95000). Later Dec line markPaid → FIFO AdvanceRecovery (source PAYROLL, payrollPeriodId set) → advance FULLY_RECOVERED (20000).
6. Supplier + PUR-0001 (3×15000 + 1×5000 → totalCost 50000 server-side) → PATCH paidAmount 20000 → PARTIALLY_PAID; supplier aggregates purchaseCount 1 / totalPurchases 50000.
7. order-costs POST (exact 6-field allocation shape) + DELETE {ok:true} + repeat DELETE 404.
8. All 13 reports 200 with valid columns/rows/totals (daily 334 day rows, monthly 11, annual 12 with salaries, expenseCategories 1, transport 1, materialPurchases 1, payrollMonthly 1, outstandingSalaries 0 rows valid shape, staffAdvances 1, paymentHistory 2 with outstandingAfter, outstandingBalances 3, orderProfitability 3 (materials 50000/transport 8000/labour 12000 on OSSZ-2026-001), operatingPerformance 11 with margin%).
9. STAFF token 403 on ALL accounting GETs (dashboard, payments, payments/orders, expenses, expense-categories, payroll, advances, suppliers, purchases, salary-profiles, incentive-payments, reports) and POSTs. ADMIN: salaries 200, accounting.approve → 403 (MANAGEMENT only) — matrix respected.
10. `bun run lint` passes project-wide; `bunx tsc --noEmit` clean for all my files (only pre-existing examples/skills errors remain).

Extra: notifications SALARY_PAID / ADVANCE_DISBURSED / INCENTIVE_PAID created after commit; full audit trail (PAYMENT_RECORDED, EXPENSE_*, SALARY_PROFILE_*, PAYROLL_*, ADVANCE_*, SUPPLIER_*, PURCHASE_*, LABOUR_*, INCENTIVE_PAYABLE_CREATED, INCENTIVE_PAID).

## For other agents / coordinator

- Data added during verification (all legitimate, KEEP): order OSSZ-2026-001 totalValue 150000 (set via prisma because the orders PATCH route ignores totalValue — Agent B's route), PAY-0001/0002, EXP-0001 PAID 8000, EXP-0002 REJECTED, EXP-0003 PENDING with receipt, salary profile (rate now 105000), payroll Nov 2026 (PAID 110000) + Dec 2026 (PAID 98000, FIFO-recovered the advance), ADV-0001 (FULLY_RECOVERED), supplier Kinsale Fabrics Ltd, PUR-0001 PARTIALLY_PAID, labour allocation 12000 on OSSZ-2026-001, inactive test category CAT-0037, incentive payables (30000 + 18000 both PAID).
- NOTE: another agent set totalValue on TEST-UNIFIED-001/002 orders (250000 each) during my run — reports picked them up correctly.
- Dev server restarted a few times during verification (frontend agent compiling) — retried curls; if the frontend views 502/error once, just retry.
- SQLite has no `mode: "insensitive"` — duplicate-name checks fetch + compare lowercased.

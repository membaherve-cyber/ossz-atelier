# Task 3-a + 4-b — Unified Order Creation & Order Details (work record)

Agent: orders backend + frontend (3-a + 4-b)
Date: 2026-11-30

## Context

A previous session of this same task had already implemented the full feature set.
This session performed a complete code review of every mandated file against the
spec, fixed the issues found, re-verified everything end-to-end, and cleaned up
all test residue. The accounting backend integration was already live and was
exercised as part of verification.

## Files (mandated scope)

- `src/app/api/atelier/orders/route.ts` — GET list + POST unified creation
- `src/app/api/atelier/orders/[id]/route.ts` — GET detail + PATCH (totalValue, finalizeDraft)
- `src/components/atelier/views/order-create-view.tsx` — 4-section wizard
- `src/components/atelier/views/order-detail-view.tsx` — detail view
- `src/components/atelier/views/orders-view.tsx` — registry (startNewOrder/openOrder/value/draft badge)
- `src/components/atelier/i18n/dict/order-create.ts` ("oc.") + `order-detail.ts` ("od.")
- `src/components/atelier/types.ts` — CreateOrderPayload / OrderDetail (incl. labourAllocations)

## Changes made this session

1. `src/app/api/atelier/orders/route.ts`
   - Removed leftover `zzzWatchProbe: 123` field from `serializeOrder` (artifact not
     part of the OrderSummary contract; response now matches the documented shape
     exactly: totalValue + isDraft included, nothing extra).
   - Fixed a real bug in the post-commit notification loop: task lookup used
     `tasks.find(t => t.garmentPiece === p.garmentPiece)`, so when the same piece
     name was assigned to two different staff (multi-staff support — allowed by the
     duplicate guard), BOTH notifications linked the FIRST task. Now index-based:
     `createdTaskIds[i]` maps to `pieces[i]` 1:1. Verified in DB: two same-name
     pieces produce two TASK_ASSIGNED notifications with two distinct taskIds.
2. `src/components/atelier/views/order-detail-view.tsx`
   - Gross contribution stat tile now colored green (positive) / red (negative) /
     neutral (null or zero) per spec ("grossContribution with green/red color").
3. Removed stray empty `src/components/atelier/views/_linttest/` directory.
4. Data hygiene: deleted 25 orphaned TASK_ASSIGNED notifications referencing the
   deleted TEST-UNIFIED orders/tasks (leftover from verification runs); the
   4 original seed orders, their payments and labour allocations are intact.

## Verification (all passing)

`agent-ctx/verify-orders-unified.py` — 47/47 checks pass. Highlights:

1. POST /api/atelier/orders (new customer + 3 pieces, mixed staff incl.
   info@osszcollection.com id from GET /api/atelier/users) → 201;
   tasks ASSIGNED/UNASSIGNED with quantities (2/1/3), numberOfPieces auto = 6;
   stage states created (FULL=12, SEWING=9, IRONING=8 rows); deadlines: override
   vs order-delivery fallback; priorities: override vs order inheritance;
   GET /api/atelier/orders/[id] → order+tasks+payments+financials+activity+
   labourAllocations all present (customerEmail/Address/Notes too).
2. Draft flow: draft=true + assignedStaffId → tasks UNASSIGNED, isDraft true;
   finalizeDraft → 400 (not all assigned); PATCH tasks/[id] {action:"ASSIGN"}
   → 200; finalizeDraft → 200; finalizeDraft on non-draft → 400.
3. PATCH {totalValue: 200000} → 200, GET confirms 200000 (also verified
   null-clears on the draft and 95000 update in the suite).
4. Exact-duplicate pieces (same name+category+staff+instructions) → 400;
   same name + different staff → 201 (multi-staff).
5. STAFF token (info@osszcollection.com) GET /orders → 403, GET /orders/[id] → 403.
6. Existing 4 orders (OSSZ-2025-009, OSSZ-2025-014, OSSZ-2026-001 w/ 150000 +
   2 payments + 12000 labour, OSSZ-2026-002) list fine after cleanup.
7. `bun run lint` → clean. dev.log → no compile errors.
8. Accounting integration: payment POST (outstandingAfter running balance,
   overpayment → 409), labour allocation POST/DELETE reflected in financials
   (grossContribution = value − costs), activity feed shows PAYMENT/LABOUR events.
9. Browser (agent-browser, EN + FR): orders registry rows clickable + totalValue
   displayed; order detail renders header/tasks/payments/financials/activity;
   create wizard renders all 4 sections + progress indicator + both submit
   buttons; French translations verified live; zero console errors.

## Deviations / notes

- `pieces` is optional in the POST schema (min 1, max 50 when present): matches
  `CreateOrderPayload.pieces?: OrderPieceInput[]` in types.ts and preserves the
  legacy header-only creation flow. numberOfPieces defaults to 1 without pieces.
- i18n key prefixes follow the pre-existing dict files: "oc." (order-create),
  "od." (order-detail), reusing "oc.*" labels inside the detail dialogs.
- No test files added; verification scripts live in agent-ctx (not app code).

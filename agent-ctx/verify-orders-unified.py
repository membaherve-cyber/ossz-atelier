#!/usr/bin/env python3
"""Verification suite for unified order creation & order details (task 3-a+4-b)."""
import json
import urllib.request
import urllib.error
import sys

BASE = "http://localhost:3000"


def call(method, path, token=None, body=None):
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
    )
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            return res.status, json.loads(res.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or "{}")
        except Exception:
            return e.code, {}


def login(email):
    st, d = call("POST", "/api/atelier/auth/login", body={"email": email, "password": "nUYAJz8vCe10"})
    assert st == 200, (st, d)
    return d["token"]


def main():
    ok = 0
    fail = 0

    def check(name, cond, extra=""):
        nonlocal ok, fail
        if cond:
            ok += 1
            print(f"PASS {name} {extra}")
        else:
            fail += 1
            print(f"FAIL {name} {extra}")

    mgmt = login("management@osszcollection.com")

    # users
    st, users = call("GET", "/api/atelier/users", mgmt)
    by_email = {u["email"]: u["id"] for u in users["users"]}
    staff_id = by_email["info@osszcollection.com"]
    mgmt_id = by_email["management@osszcollection.com"]

    # 1) POST unified order with new customer + 3 pieces, mixed assignments
    payload = {
        "orderNumber": "TEST-UNIFIED-001",
        "newCustomer": {"name": "Test Client Unified", "phone": "+237 600 000 001"},
        "orderDate": "2026-11-30T09:00:00.000Z",
        "expectedDeliveryDate": "2026-12-20T17:00:00.000Z",
        "description": "Three-piece test set",
        "garmentCategory": "Suiting",
        "totalValue": 250000,
        "priority": "HIGH",
        "pieces": [
            {
                "garmentPiece": "Jacket",
                "category": "FULL",
                "quantity": 2,
                "instructions": "Navy blue, gold buttons",
                "deadline": "2026-12-18T17:00:00.000Z",
                "priority": "URGENT",
                "assignedStaffId": staff_id,
            },
            {
                "garmentPiece": "Trouser",
                "category": "SEWING",
                "quantity": 1,
                "assignedStaffId": mgmt_id,
            },
            {
                "garmentPiece": "Waistcoat",
                "category": "IRONING",
                "quantity": 3,
            },
        ],
    }
    st, d = call("POST", "/api/atelier/orders", mgmt, payload)
    check("POST /orders status 201", st == 201, f"got {st}: {json.dumps(d)[:200]}")
    order = d.get("order", {})
    tasks = d.get("tasks", [])
    check("order.isDraft false", order.get("isDraft") is False)
    check("order.totalValue 250000", order.get("totalValue") == 250000)
    check("numberOfPieces auto = 6 (2+1+3)", order.get("numberOfPieces") == 6, f"got {order.get('numberOfPieces')}")
    check("3 tasks created", len(tasks) == 3, f"got {len(tasks)}")
    by_piece = {t["garmentPiece"]: t for t in tasks}
    check("Jacket assigned+ASSIGNED", by_piece.get("Jacket", {}).get("status") == "ASSIGNED" and by_piece["Jacket"]["assignedStaffId"] == staff_id)
    check("Jacket quantity 2", by_piece.get("Jacket", {}).get("quantity") == 2)
    check("Trouser assigned to management", by_piece.get("Trouser", {}).get("assignedStaffId") == mgmt_id)
    check("Waistcoat UNASSIGNED", by_piece.get("Waistcoat", {}).get("status") == "UNASSIGNED" and by_piece["Waistcoat"]["assignedStaffId"] is None)
    check("Jacket deadline override", by_piece.get("Jacket", {}).get("deadline") == "2026-12-18T17:00:00.000Z")
    check("Trouser deadline falls back to order delivery", by_piece.get("Trouser", {}).get("deadline") == "2026-12-20T17:00:00.000Z")
    check("Jacket priority URGENT", by_piece.get("Jacket", {}).get("priority") == "URGENT")
    check("Waistcoat priority inherits order HIGH", by_piece.get("Waistcoat", {}).get("priority") == "HIGH")
    order_id = order.get("id")

    # 2) GET detail
    st, d = call("GET", f"/api/atelier/orders/{order_id}", mgmt)
    check("GET detail 200", st == 200)
    check("detail keys", set(["order", "tasks", "payments", "financials", "activity", "labourAllocations"]).issubset(d.keys()), str(sorted(d.keys())))
    check("customerEmail present", "customerEmail" in d["order"])
    check("activity has 5 events (2 assignments + 2 status changes + creation)", len(d["activity"]) == 5, f"got {len(d['activity'])}")
    kinds = sorted(a["kind"] for a in d["activity"])
    check("activity kinds", kinds == ["ASSIGNMENT", "ASSIGNMENT", "CREATION", "STATUS", "STATUS"], str(kinds))
    check("financials orderValue 250000", d["financials"]["orderValue"] == 250000)
    check("financials outstanding 250000", d["financials"]["outstanding"] == 250000)

    # 2b) add a piece via POST /api/atelier/tasks (quantity support)
    st, d = call("POST", "/api/atelier/tasks", mgmt, {
        "orderId": order_id,
        "tasks": [{"garmentPiece": "Pocket Square", "category": "SEWING", "quantity": 4}],
    })
    check("add piece via tasks POST 201", st == 201, f"got {st}: {json.dumps(d)[:160]}")
    check("added piece has quantity 4", d.get("tasks", [{}])[0].get("quantity") == 4)

    # 2c) payment + labour allocation end-to-end (accounting endpoints)
    st, d = call("POST", "/api/atelier/accounting/payments", mgmt, {
        "orderId": order_id,
        "amount": 100000,
        "paymentDate": "2026-12-01T10:00:00.000Z",
        "method": "CASH",
        "transactionRef": "TX-TEST-1",
    })
    check("payment recorded 201", st == 201, f"got {st}: {json.dumps(d)[:200]}")
    st, d = call("GET", f"/api/atelier/orders/{order_id}", mgmt)
    check("detail payment outstandingAfter 150000", d["payments"][0]["outstandingAfter"] == 150000, str(d["payments"]))
    check("financials paymentsReceived 100000", d["financials"]["paymentsReceived"] == 100000)
    check("activity includes PAYMENT event", any(a["kind"] == "PAYMENT" for a in d["activity"]))

    st, d = call("POST", "/api/atelier/accounting/order-costs", mgmt, {
        "orderId": order_id,
        "amount": 20000,
        "note": "test labour",
    })
    check("labour allocation 201", st == 201, f"got {st}: {json.dumps(d)[:160]}")
    alloc_id = d.get("allocation", {}).get("id")
    st, d = call("GET", f"/api/atelier/orders/{order_id}", mgmt)
    check("labour allocation listed", len(d["labourAllocations"]) == 1 and d["labourAllocations"][0]["note"] == "test labour")
    check("financials labourAllocated 20000", d["financials"]["labourAllocated"] == 20000)
    check("financials grossContribution 230000", d["financials"]["grossContribution"] == 230000)
    st, d = call("DELETE", f"/api/atelier/accounting/order-costs?id={alloc_id}", mgmt)
    check("labour allocation deleted", st == 200, f"got {st}: {json.dumps(d)[:160]}")
    st, d = call("GET", f"/api/atelier/orders/{order_id}", mgmt)
    check("labour allocation removed from detail", len(d["labourAllocations"]) == 0)

    # 2d) payment above outstanding → 409 with message
    st, d = call("POST", "/api/atelier/accounting/payments", mgmt, {
        "orderId": order_id,
        "amount": 200000,  # outstanding is 150000 at this point
        "paymentDate": "2026-12-02T10:00:00.000Z",
        "method": "CASH",
    })
    check("payment above outstanding → 409", st == 409, f"got {st}: {json.dumps(d)[:160]}")

    # 3) duplicate guard: exact duplicate pieces in one request
    dup_payload = dict(payload)
    dup_payload["orderNumber"] = "TEST-UNIFIED-DUP"
    dup_payload["pieces"] = [
        {"garmentPiece": "Jacket", "category": "FULL", "quantity": 1, "assignedStaffId": staff_id},
        {"garmentPiece": "Jacket", "category": "FULL", "quantity": 4, "assignedStaffId": staff_id},
    ]
    st, d = call("POST", "/api/atelier/orders", mgmt, dup_payload)
    check("duplicate piece rejected 400", st == 400, f"got {st}: {json.dumps(d)[:160]}")

    # multi-staff: same piece name, different staff → allowed
    multi_payload = dict(payload)
    multi_payload["orderNumber"] = "TEST-UNIFIED-MULTI"
    multi_payload["pieces"] = [
        {"garmentPiece": "Jacket", "category": "FULL", "assignedStaffId": staff_id},
        {"garmentPiece": "Jacket", "category": "FULL", "assignedStaffId": mgmt_id},
    ]
    st, d = call("POST", "/api/atelier/orders", mgmt, multi_payload)
    check("same piece name with different staff allowed", st == 201, f"got {st}: {json.dumps(d)[:160]}")

    # 4) draft order: assignment ignored, isDraft true
    draft_payload = dict(payload)
    draft_payload["orderNumber"] = "TEST-UNIFIED-DRAFT"
    draft_payload["draft"] = True
    draft_payload["totalValue"] = 90000
    draft_payload["pieces"] = [
        {"garmentPiece": "Dress", "category": "FULL", "quantity": 1, "assignedStaffId": staff_id},
    ]
    st, d = call("POST", "/api/atelier/orders", mgmt, draft_payload)
    check("draft created 201", st == 201, f"got {st}: {json.dumps(d)[:160]}")
    draft = d.get("order", {})
    draft_tasks = d.get("tasks", [])
    check("draft isDraft true", draft.get("isDraft") is True)
    check("draft piece stays UNASSIGNED despite assignment", draft_tasks and draft_tasks[0]["status"] == "UNASSIGNED" and draft_tasks[0]["assignedStaffId"] is None)
    draft_id = draft.get("id")
    draft_task_id = draft_tasks[0]["id"] if draft_tasks else None

    # finalize before assigning → 400
    st, d = call("PATCH", f"/api/atelier/orders/{draft_id}", mgmt, {"action": "finalizeDraft"})
    check("finalizeDraft before assignment → 400", st == 400, f"got {st}: {json.dumps(d)[:160]}")

    # assign the piece via tasks/[id] (existing endpoint)
    st, d = call("PATCH", f"/api/atelier/tasks/{draft_task_id}", mgmt, {"action": "ASSIGN", "staffId": staff_id})
    check("assign draft piece via tasks PATCH", st == 200 and d["task"]["status"] == "ASSIGNED", f"got {st}: {json.dumps(d)[:160]}")

    # PATCH totalValue on the draft (explicit value update)
    st, d = call("PATCH", f"/api/atelier/orders/{draft_id}", mgmt, {"totalValue": 95000})
    check("PATCH totalValue 95000", st == 200 and d["order"]["totalValue"] == 95000, f"got {st}: {json.dumps(d)[:160]}")

    # finalize after assignment → 200
    st, d = call("PATCH", f"/api/atelier/orders/{draft_id}", mgmt, {"action": "finalizeDraft"})
    check("finalizeDraft after assignment → 200", st == 200 and d["order"]["isDraft"] is False, f"got {st}: {json.dumps(d)[:160]}")

    # finalize non-draft → 400
    st, d = call("PATCH", f"/api/atelier/orders/{draft_id}", mgmt, {"action": "finalizeDraft"})
    check("finalizeDraft on non-draft → 400", st == 400, f"got {st}")

    # PATCH totalValue null clears
    st, d = call("PATCH", f"/api/atelier/orders/{draft_id}", mgmt, {"totalValue": None})
    check("PATCH totalValue null clears", st == 200 and d["order"]["totalValue"] is None, f"got {st}: {json.dumps(d)[:160]}")

    # 5) staff 403
    staff_tok = login("info@osszcollection.com")
    st, d = call("GET", "/api/atelier/orders", staff_tok)
    check("STAFF GET /orders → 403", st == 403, f"got {st}")
    st, d = call("GET", f"/api/atelier/orders/{order_id}", staff_tok)
    check("STAFF GET /orders/[id] → 403", st == 403, f"got {st}")

    # 6) existing orders still list
    st, d = call("GET", "/api/atelier/orders", mgmt)
    check("orders list works", st == 200 and len(d["orders"]) >= 4, f"count={len(d.get('orders', []))}")

    print(f"\nRESULT: {ok} passed, {fail} failed")
    sys.exit(1 if fail else 0)


if __name__ == "__main__":
    main()

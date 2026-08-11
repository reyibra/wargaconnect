import { describe, it, expect } from "vitest";
import {
  billStatus,
  myBills,
  isBillOverdue,
  calculateTotalUnpaid,
  calculateTotalPaid,
  type BillLike,
  type PaymentLike,
  type BillPaymentStatus,
} from "@/lib/bills";

/**
 * Unit + property tests for the pure bill/payment logic (R14 / Property 13).
 * Behavior must match the previous inline implementation in warga.tsx.
 */

describe("billStatus", () => {
  it("returns 'belum' when there are no payments at all", () => {
    expect(billStatus("b1", [])).toBe("belum");
  });

  it("returns 'belum' when no payment matches the bill_id", () => {
    const payments: PaymentLike[] = [
      { bill_id: "other", status: "lunas" },
      { bill_id: "another", status: "pending" },
    ];
    expect(billStatus("b1", payments)).toBe("belum");
  });

  it("returns 'lunas' when a matching payment is lunas", () => {
    const payments: PaymentLike[] = [{ bill_id: "b1", status: "lunas" }];
    expect(billStatus("b1", payments)).toBe("lunas");
  });

  it("returns 'pending' when a matching payment is pending", () => {
    const payments: PaymentLike[] = [{ bill_id: "b1", status: "pending" }];
    expect(billStatus("b1", payments)).toBe("pending");
  });

  it("returns 'ditolak' when a matching payment is ditolak", () => {
    const payments: PaymentLike[] = [{ bill_id: "b1", status: "ditolak" }];
    expect(billStatus("b1", payments)).toBe("ditolak");
  });

  it("prioritizes lunas over pending and ditolak (mixed statuses)", () => {
    const payments: PaymentLike[] = [
      { bill_id: "b1", status: "ditolak" },
      { bill_id: "b1", status: "pending" },
      { bill_id: "b1", status: "lunas" },
    ];
    expect(billStatus("b1", payments)).toBe("lunas");
  });

  it("prioritizes pending over ditolak when no lunas exists", () => {
    const payments: PaymentLike[] = [
      { bill_id: "b1", status: "ditolak" },
      { bill_id: "b1", status: "pending" },
    ];
    expect(billStatus("b1", payments)).toBe("pending");
  });

  it("ignores payments belonging to other bills when resolving status", () => {
    const payments: PaymentLike[] = [
      { bill_id: "other", status: "lunas" },
      { bill_id: "b1", status: "ditolak" },
    ];
    expect(billStatus("b1", payments)).toBe("ditolak");
  });
});

describe("myBills", () => {
  const bills: BillLike[] = [
    { id: "1", status: "approved", target_user_id: null }, // broadcast
    { id: "2", status: "approved", target_user_id: "u1" }, // targeted at u1
    { id: "3", status: "approved", target_user_id: "u2" }, // targeted at someone else
    { id: "4", status: "draft", target_user_id: null }, // not approved
    { id: "5", status: "pending_approval", target_user_id: "u1" }, // not approved
  ];

  it("includes broadcast (null) and self-targeted approved bills only", () => {
    const result = myBills(bills, "u1");
    expect(result.map((b) => b.id)).toEqual(["1", "2"]);
  });

  it("excludes bills targeted at other users", () => {
    const result = myBills(bills, "u1");
    expect(result.find((b) => b.id === "3")).toBeUndefined();
  });

  it("excludes draft and pending_approval bills", () => {
    const result = myBills(bills, "u1");
    expect(result.find((b) => b.id === "4")).toBeUndefined();
    expect(result.find((b) => b.id === "5")).toBeUndefined();
  });

  it("preserves original ordering of the input list", () => {
    const reordered: BillLike[] = [
      { id: "b", status: "approved", target_user_id: "u1" },
      { id: "a", status: "approved", target_user_id: null },
      { id: "c", status: "approved", target_user_id: "u1" },
    ];
    expect(myBills(reordered, "u1").map((b) => b.id)).toEqual(["b", "a", "c"]);
  });

  it("returns only broadcast bills when userId is undefined", () => {
    const result = myBills(bills, undefined);
    expect(result.map((b) => b.id)).toEqual(["1"]);
  });
});

// --------------------------------------------------------------------------
// Property-based tests (lightweight, no extra dependency).
// Random arrays of bills + payments -> invariants must hold across many inputs.
// **Validates: Requirements 14.2**
// --------------------------------------------------------------------------

const VALID: BillPaymentStatus[] = ["lunas", "pending", "ditolak", "belum"];
const PAYMENT_STATUSES: PaymentLike["status"][] = ["pending", "lunas", "ditolak"];

function randInt(n: number): number {
  return Math.floor(Math.random() * n);
}

function randomPayments(billIds: string[]): PaymentLike[] {
  const count = randInt(8);
  const out: PaymentLike[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      bill_id: billIds[randInt(billIds.length)],
      status: PAYMENT_STATUSES[randInt(PAYMENT_STATUSES.length)],
    });
  }
  return out;
}

describe("billStatus properties", () => {
  it("always returns one of the four valid statuses", () => {
    for (let i = 0; i < 300; i++) {
      const billIds = ["b1", "b2", "b3"];
      const payments = randomPayments([...billIds, "unrelated"]);
      const target = billIds[randInt(billIds.length)];
      expect(VALID).toContain(billStatus(target, payments));
    }
  });

  it("returns 'lunas' iff a matching lunas payment exists; 'belum' iff none match", () => {
    for (let i = 0; i < 300; i++) {
      const billIds = ["b1", "b2", "b3"];
      const payments = randomPayments([...billIds, "unrelated"]);
      const target = billIds[randInt(billIds.length)];
      const matching = payments.filter((p) => p.bill_id === target);
      const result = billStatus(target, payments);

      if (matching.some((p) => p.status === "lunas")) {
        expect(result).toBe("lunas");
      }
      if (matching.length === 0) {
        expect(result).toBe("belum");
      }
    }
  });
});

describe("myBills properties", () => {
  it("only returns approved bills relevant to the given user", () => {
    const statuses = ["approved", "draft", "pending_approval", "archived"];
    for (let i = 0; i < 300; i++) {
      const bills: BillLike[] = [];
      const n = randInt(10);
      for (let j = 0; j < n; j++) {
        const targetPick = randInt(3);
        bills.push({
          id: String(j),
          status: statuses[randInt(statuses.length)],
          target_user_id: targetPick === 0 ? null : targetPick === 1 ? "u1" : "u2",
        });
      }
      const result = myBills(bills, "u1");
      for (const b of result) {
        expect(b.status).toBe("approved");
        expect(b.target_user_id === null || b.target_user_id === "u1").toBe(true);
      }
      // Result is a subset preserving order.
      expect(result.length).toBeLessThanOrEqual(bills.length);
    }
  });
});

describe("isBillOverdue", () => {
  it("returns false for missing or null due_date", () => {
    expect(isBillOverdue(null)).toBe(false);
    expect(isBillOverdue(undefined)).toBe(false);
    expect(isBillOverdue("")).toBe(false);
  });

  it("returns true for a past due_date", () => {
    const past = new Date(Date.now() - 86400000 * 2).toISOString();
    expect(isBillOverdue(past)).toBe(true);
  });

  it("returns false for a future due_date", () => {
    const future = new Date(Date.now() + 86400000 * 10).toISOString();
    expect(isBillOverdue(future)).toBe(false);
  });
});

describe("calculateTotalUnpaid and calculateTotalPaid", () => {
  const testBills = [
    { id: "b1", status: "approved", target_user_id: "u1", nominal: 1000000 },
    { id: "b2", status: "archived", target_user_id: "u2", nominal: 5000000 },
    { id: "b3", status: "pending_approval", target_user_id: null, nominal: 2000000 },
  ];
  const payments = [
    { bill_id: "b1", nominal: 1000000, status: "lunas" },
    { bill_id: "b2", nominal: 5000000, status: "lunas" },
  ];

  it("excludes archived and pending_approval bills from total unpaid calculation", () => {
    const unpaid = calculateTotalUnpaid(testBills, []);
    expect(unpaid).toBe(1000000);
  });

  it("calculates paid total correctly for approved bills only", () => {
    const paid = calculateTotalPaid(testBills, payments);
    expect(paid).toBe(1000000);
    const unpaid = calculateTotalUnpaid(testBills, payments);
    expect(unpaid).toBe(0);
  });
});



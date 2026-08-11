/**
 * Pure business logic for tagihan (bills) & pembayaran (payments).
 *
 * Extracted from `src/routes/warga.tsx` (R13/R14). These functions are pure —
 * no I/O, no side effects — so they can be unit/property tested in isolation.
 * Behavior MUST remain identical to the previous inline implementations
 * (Property 13).
 */

/** Minimal shape of a bill row that the pure helpers read. */
export type BillLike = {
  id: string;
  status: string;
  target_user_id: string | null;
};

/** Minimal shape of a payment row that the pure helpers read. */
export type PaymentLike = {
  bill_id: string;
  status: "pending" | "lunas" | "ditolak";
};

/** Resolved payment status for a single bill. */
export type BillPaymentStatus = "lunas" | "pending" | "ditolak" | "belum";

/**
 * Determine the payment status of a bill from its payments.
 *
 * Priority: lunas > pending > ditolak > belum. A bill with no matching
 * payment resolves to "belum".
 */
export function billStatus(billId: string, payments: PaymentLike[]): BillPaymentStatus {
  const ps = payments.filter((p) => p.bill_id === billId);
  if (ps.some((p) => p.status === "lunas")) return "lunas";
  if (ps.some((p) => p.status === "pending")) return "pending";
  if (ps.some((p) => p.status === "ditolak")) return "ditolak";
  return "belum";
}

/**
 * Filter bills to those relevant for a given warga: only `approved` bills that
 * are either broadcast (`target_user_id === null`) or targeted at `userId`.
 * Draft / pending_approval bills are ignored. Original ordering is preserved.
 */
export function myBills<T extends BillLike>(bills: T[], userId: string | undefined): T[] {
  return bills.filter(
    (b) => b.status === "approved" && (b.target_user_id === null || b.target_user_id === userId),
  );
}

/**
 * Check if a bill is past its due date.
 */
export function isBillOverdue(dueDate: string | Date | null | undefined): boolean {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  if (isNaN(due.getTime())) return false;
  due.setHours(23, 59, 59, 999);
  return Date.now() > due.getTime();
}

export type PaymentRowLike = {
  bill_id: string;
  nominal?: number;
  status: string;
};

/**
 * Calculate total paid amount for approved bills using actual verified payments.
 * Sums p.nominal for payments with status === "lunas" belonging to approved bills.
 */
export function calculateTotalPaid<T extends BillLike & { nominal: number }>(
  bills: T[],
  payments: PaymentRowLike[],
  totalWarga: number = 0,
): number {
  const approvedBills = new Map(bills.filter((b) => b.status === "approved").map((b) => [b.id, b]));
  const paidByBill = new Map<string, number>();

  payments.forEach((p) => {
    if (p.status === "lunas" && approvedBills.has(p.bill_id)) {
      const b = approvedBills.get(p.bill_id)!;
      let amount = p.nominal ? Number(p.nominal) : 0;
      if (!amount) {
        if (b.target_user_id) {
          amount = Number(b.nominal);
        } else if (totalWarga > 0) {
          amount = Math.round(Number(b.nominal) / totalWarga);
        } else {
          amount = Number(b.nominal);
        }
      }
      paidByBill.set(p.bill_id, (paidByBill.get(p.bill_id) ?? 0) + amount);
    }
  });

  let total = 0;
  paidByBill.forEach((val) => {
    total += val;
  });
  return total;
}

/**
 * Calculate total unpaid amount for approved bills.
 * Subtracts verified paid amount per bill from bill nominal (or expected target).
 */
export function calculateTotalUnpaid<T extends BillLike & { nominal: number }>(
  bills: T[],
  payments: PaymentRowLike[],
  totalWarga: number = 0,
): number {
  const approvedBills = bills.filter((b) => b.status === "approved");
  const paidByBill = new Map<string, number>();

  payments.forEach((p) => {
    if (p.status === "lunas") {
      const b = bills.find((bill) => bill.id === p.bill_id);
      if (b) {
        let amount = p.nominal ? Number(p.nominal) : 0;
        if (!amount) {
          if (b.target_user_id) {
            amount = Number(b.nominal);
          } else if (totalWarga > 0) {
            amount = Math.round(Number(b.nominal) / totalWarga);
          } else {
            amount = Number(b.nominal);
          }
        }
        paidByBill.set(p.bill_id, (paidByBill.get(p.bill_id) ?? 0) + amount);
      }
    }
  });

  return approvedBills.reduce((s, b) => {
    const paidForB = paidByBill.get(b.id) ?? 0;
    const remaining = Math.max(Number(b.nominal) - paidForB, 0);
    return s + remaining;
  }, 0);
}



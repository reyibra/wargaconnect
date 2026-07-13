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

import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Unit tests for verifyPayment branching (R14 / Property 13 / R13).
 * The supabase client is mocked so we can assert which tables are written and
 * the key field values, without touching a real database.
 */

// Shared, hoisted mock state so the vi.mock factory can reference it.
const h = vi.hoisted(() => {
  const calls: { table: string; op: string; payload: unknown }[] = [];
  const state = { updateError: null as null | { message: string } };
  const supabase = {
    from(table: string) {
      return {
        select(_fields: string) {
          return {
            eq(_col: string, _val: unknown) {
              return {
                maybeSingle() {
                  return Promise.resolve({ data: null, error: null });
                },
              };
            },
          };
        },
        update(payload: unknown) {
          calls.push({ table, op: "update", payload });
          return {
            eq(_col: string, _val: unknown) {
              return Promise.resolve({ error: state.updateError });
            },
          };
        },
        insert(payload: unknown) {
          calls.push({ table, op: "insert", payload });
          return Promise.resolve({ error: null });
        },
      };
    },
  };
  return { calls, state, supabase };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: h.supabase }));

import { verifyPayment, type VerifiablePayment } from "@/lib/payments";

const payment: VerifiablePayment = {
  id: "p1",
  nominal: 50000,
  user_id: "u1",
  bills: { judul: "Iuran Januari" },
  profiles: { nama: "Budi" },
};

function tablesInserted(): string[] {
  return h.calls.filter((c) => c.op === "insert").map((c) => c.table);
}

beforeEach(() => {
  h.calls.length = 0;
  h.state.updateError = null;
});

describe("verifyPayment - accept", () => {
  it("updates payments to lunas and inserts finance_transactions AND notifications", async () => {
    const result = await verifyPayment({ payment, accept: true, actorId: "a1" });
    expect(result).toEqual({ ok: true });

    const update = h.calls.find((c) => c.op === "update");
    expect(update?.table).toBe("payments");
    expect(update?.payload).toMatchObject({ status: "lunas", verified_by: "a1" });
    expect((update?.payload as { verified_at: string }).verified_at).toBeTruthy();

    expect(tablesInserted()).toEqual(["finance_transactions", "notifications"]);

    const fintx = h.calls.find((c) => c.op === "insert" && c.table === "finance_transactions");
    expect(fintx?.payload).toMatchObject({
      tipe: "masuk",
      kategori: "Iuran Warga",
      nominal: 50000,
      payment_id: "p1",
      created_by: "a1",
    });
    expect((fintx?.payload as { deskripsi: string }).deskripsi).toContain("Iuran Januari");
    expect((fintx?.payload as { deskripsi: string }).deskripsi).toContain("Budi");

    const notif = h.calls.find((c) => c.op === "insert" && c.table === "notifications");
    expect(notif?.payload).toMatchObject({
      user_id: "u1",
      judul: "Pembayaran Diverifikasi",
      tipe: "payment",
      link: "/warga",
    });
    expect((notif?.payload as { isi: string }).isi).toContain("Iuran Januari");
  });
});

describe("verifyPayment - reject", () => {
  it("updates payments to ditolak and inserts notifications ONLY (no finance_transactions)", async () => {
    const result = await verifyPayment({ payment, accept: false, actorId: "a1" });
    expect(result).toEqual({ ok: true });

    const update = h.calls.find((c) => c.op === "update");
    expect(update?.table).toBe("payments");
    expect(update?.payload).toMatchObject({ status: "ditolak", verified_by: "a1" });

    expect(tablesInserted()).toEqual(["notifications"]);
    expect(tablesInserted()).not.toContain("finance_transactions");

    const notif = h.calls.find((c) => c.op === "insert" && c.table === "notifications");
    expect(notif?.payload).toMatchObject({ judul: "Pembayaran Ditolak" });
    expect((notif?.payload as { isi: string }).isi).toContain("ditolak");
  });
});

describe("verifyPayment - update failure", () => {
  it("returns an error and performs no inserts when the update fails", async () => {
    h.state.updateError = { message: "RLS blocked" };
    const result = await verifyPayment({ payment, accept: true, actorId: "a1" });
    expect(result).toEqual({ ok: false, error: "RLS blocked" });
    expect(tablesInserted()).toEqual([]);
  });
});

/**
 * Shared payment verification logic (R13).
 *
 * Extracted from `src/routes/bendahara.tsx` `VerifikasiSection.verify` so the
 * update + finance transaction + notification flow lives in one place and can
 * be reused/tested. Behavior MUST remain identical to the previous inline
 * implementation (Property 13): same finance_transactions fields and same
 * notification text.
 */
import { supabase } from "@/integrations/supabase/client";
import { rupiah } from "@/lib/format";

/** Minimal shape of a payment row that verifyPayment reads. */
export type VerifiablePayment = {
  id: string;
  nominal: number;
  user_id: string;
  bills?: { judul: string | null } | null;
  profiles?: { nama: string | null } | null;
};

export type VerifyPaymentArgs = {
  payment: VerifiablePayment;
  accept: boolean;
  actorId: string | undefined;
};

export type VerifyPaymentResult = { ok: boolean; error?: string };

/**
 * Verify (accept/reject) a payment:
 * 1. Update `payments` status/verified_by/verified_at.
 * 2. If accepted, insert a `finance_transactions` row.
 * 3. Insert a `notifications` row for the payer.
 */
export async function verifyPayment({
  payment,
  accept,
  actorId,
}: VerifyPaymentArgs): Promise<VerifyPaymentResult> {
  const { error } = await supabase
    .from("payments")
    .update({
      status: accept ? "lunas" : "ditolak",
      verified_by: actorId,
      verified_at: new Date().toISOString(),
    })
    .eq("id", payment.id);
  if (error) return { ok: false, error: error.message };

  if (accept) {
    const { data: existingTx } = await supabase
      .from("finance_transactions")
      .select("id")
      .eq("payment_id", payment.id)
      .maybeSingle();

    if (!existingTx) {
      await supabase.from("finance_transactions").insert({
        tipe: "masuk",
        kategori: "Iuran Warga",
        nominal: payment.nominal,
        deskripsi: `Pembayaran ${payment.bills?.judul ?? ""} oleh ${payment.profiles?.nama ?? ""}`,
        payment_id: payment.id,
        created_by: actorId,
      });
    }
  }

  await supabase.from("notifications").insert({
    user_id: payment.user_id,
    judul: accept ? "Pembayaran Diverifikasi" : "Pembayaran Ditolak",
    isi: accept
      ? `Pembayaran "${payment.bills?.judul}" sebesar ${rupiah(Number(payment.nominal))} telah diverifikasi bendahara. Terima kasih.`
      : `Pembayaran "${payment.bills?.judul}" ditolak oleh bendahara. Silakan periksa kembali dan kirim ulang bukti transfer.`,
    tipe: "payment",
    link: "/warga",
  });

  return { ok: true };
}

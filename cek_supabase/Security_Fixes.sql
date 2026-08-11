-- =============================================================
-- WARGACONNECT — SECURITY FIXES (Fase 1)
-- Idempotent; jalankan di Supabase SQL Editor di atas final_schema.sql.
-- Memetakan R1..R6 (RLS/skema) + index awal (R8). Aman dijalankan ulang.
--
-- CATATAN EKSEKUSI: File ini TIDAK dijalankan otomatis. Tidak tersedia tool
-- eksekusi database langsung; pengguna menjalankannya SECARA MANUAL di
-- Supabase SQL Editor. Karena itu seluruh statement dibuat idempotent
-- (DROP ... IF EXISTS / CREATE OR REPLACE / CREATE INDEX IF NOT EXISTS)
-- sehingga aman dijalankan ulang tanpa error.
-- =============================================================

-- -------------------------------------------------------------
-- R1: profiles UPDATE — penjagaan kolom sensitif via BEFORE UPDATE trigger.
--     (WITH CHECK tidak bisa membandingkan NEW vs OLD, sehingga dipakai trigger.)
-- -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profiles_sensitive_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Admin/superadmin boleh mengubah kolom apa pun (termasuk status/persetujuan).
  IF public.is_admin_or_super(auth.uid()) THEN
    RETURN NEW;
  END IF;
  -- Non-admin: kolom sensitif harus tidak berubah (kalau berubah → tolak).
  IF NEW.status          IS DISTINCT FROM OLD.status
     OR NEW.approved_at     IS DISTINCT FROM OLD.approved_at
     OR NEW.approved_by     IS DISTINCT FROM OLD.approved_by
     OR NEW.rejected_reason IS DISTINCT FROM OLD.rejected_reason THEN
    RAISE EXCEPTION 'Tidak diizinkan mengubah kolom status/persetujuan pada profiles';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_guard_sensitive ON public.profiles;
CREATE TRIGGER trg_profiles_guard_sensitive
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profiles_sensitive_columns();

-- Pertegas policy self-update dengan WITH CHECK kepemilikan baris (row-level).
DROP POLICY IF EXISTS "User dapat update profil sendiri" ON public.profiles;
CREATE POLICY "User dapat update profil sendiri"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());
-- Policy "Admin dapat update semua profil" tetap; trigger mengizinkan admin apa pun.

-- -------------------------------------------------------------
-- R2: bills UPDATE — segregation of duties via WITH CHECK berbasis nilai baris baru.
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Bendahara update tagihan" ON public.bills;
CREATE POLICY "Bendahara update tagihan"
  ON public.bills FOR UPDATE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()))
  WITH CHECK (public.is_bendahara_or_super(auth.uid()) AND status <> 'approved');

DROP POLICY IF EXISTS "Admin approve tagihan" ON public.bills;
CREATE POLICY "Admin approve tagihan"
  ON public.bills FOR UPDATE TO authenticated
  USING (public.is_admin_or_super(auth.uid()))
  WITH CHECK (public.is_admin_or_super(auth.uid()));
-- Semantik: bendahara murni tidak bisa lolos WITH CHECK saat status='approved'
-- (policy bendahara menolak 'approved', policy admin butuh is_admin_or_super). Admin/super bisa.

-- -------------------------------------------------------------
-- R3: DELETE policy untuk bills & complaints.
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Bendahara/super hapus tagihan" ON public.bills;
CREATE POLICY "Bendahara/super hapus tagihan"
  ON public.bills FOR DELETE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()));

DROP POLICY IF EXISTS "Staff hapus keluhan / warga hapus miliknya" ON public.complaints;
CREATE POLICY "Staff hapus keluhan / warga hapus miliknya"
  ON public.complaints FOR DELETE TO authenticated
  USING (public.is_admin_or_super(auth.uid()) OR user_id = auth.uid());

-- -------------------------------------------------------------
-- R4: payments UPDATE untuk warga (kirim ulang bukti).
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Warga kirim ulang pembayaran" ON public.payments;
CREATE POLICY "Warga kirim ulang pembayaran"
  ON public.payments FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status IN ('ditolak','pending'))
  WITH CHECK (user_id = auth.uid() AND status = 'pending');
-- Warga hanya bisa mengubah baris miliknya yang belum lunas dan hasilnya harus 'pending'
-- (tidak bisa self-set 'lunas'). Policy "Bendahara verifikasi pembayaran" tetap (R4.5).

-- -------------------------------------------------------------
-- R5: activity_logs INSERT harus user_id = auth.uid().
--     Fungsi SECURITY DEFINER (bypass RLS) tetap dapat menulis (R5.3).
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Insert log oleh authenticated" ON public.activity_logs;
CREATE POLICY "Insert log oleh authenticated"
  ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
-- Policy SELECT activity_logs tidak diubah (R5.4).

-- -------------------------------------------------------------
-- R8 (awal): index untuk kolom FK & filter yang sering dipakai (Fase 2 melengkapi).
-- Idempotent; hasil query tidak berubah.
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_payments_user_id            ON public.payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_bill_id            ON public.payments(bill_id);
CREATE INDEX IF NOT EXISTS idx_payments_status             ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_bills_status                ON public.bills(status);
CREATE INDEX IF NOT EXISTS idx_bills_due_date              ON public.bills(due_date);
CREATE INDEX IF NOT EXISTS idx_bills_target_user_id        ON public.bills(target_user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_user_id          ON public.complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status           ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id       ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_fintx_tanggal               ON public.finance_transactions(tanggal);
CREATE INDEX IF NOT EXISTS idx_fintx_payment_id            ON public.finance_transactions(payment_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id       ON public.activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at    ON public.activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id          ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_complaint_replies_complaint ON public.complaint_replies(complaint_id);
CREATE INDEX IF NOT EXISTS idx_expense_requests_req_by     ON public.expense_requests(requested_by);
CREATE INDEX IF NOT EXISTS idx_expense_requests_status     ON public.expense_requests(status);


-- Migration: Master Fix for RLS DELETE policies & Data Synchronization across all tables
-- Solves all silent deletion failures, foreign key constraint blocks, and financial report anomalies

-- ============================================================================
-- 1. DATA CLEANUP: Remove orphan transactions from previously deleted payments
-- ============================================================================
DELETE FROM public.finance_transactions 
WHERE payment_id IS NOT NULL 
  AND payment_id NOT IN (SELECT id FROM public.payments);

DELETE FROM public.finance_transactions 
WHERE tipe = 'masuk' AND payment_id IS NULL;

-- ============================================================================
-- 2. CASCADE DELETE CONSTRAINT: Ensure automatic deletion of finance_transactions when payments are deleted
-- ============================================================================
ALTER TABLE public.finance_transactions
  DROP CONSTRAINT IF EXISTS finance_transactions_payment_id_fkey;

ALTER TABLE public.finance_transactions
  ADD CONSTRAINT finance_transactions_payment_id_fkey
  FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE CASCADE;

-- ============================================================================
-- 3. RLS DELETE POLICIES: Grant DELETE permissions to staff/superadmin/owners
-- ============================================================================

-- Payments
DROP POLICY IF EXISTS "Staff hapus pembayaran" ON public.payments;
DROP POLICY IF EXISTS "Bendahara hapus pembayaran" ON public.payments;
DROP POLICY IF EXISTS "Staff/super hapus pembayaran" ON public.payments;

CREATE POLICY "Staff/super hapus pembayaran" ON public.payments
  FOR DELETE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()) OR public.is_admin_or_super(auth.uid()));

-- Bills
DROP POLICY IF EXISTS "Bendahara/super hapus tagihan" ON public.bills;
DROP POLICY IF EXISTS "Staff/super hapus tagihan" ON public.bills;

CREATE POLICY "Staff/super hapus tagihan" ON public.bills
  FOR DELETE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()) OR public.is_admin_or_super(auth.uid()));

-- Expense Requests
DROP POLICY IF EXISTS "Staff/super hapus pengajuan pengeluaran" ON public.expense_requests;
DROP POLICY IF EXISTS "Bendahara/super hapus pengeluaran" ON public.expense_requests;

CREATE POLICY "Staff/super hapus pengajuan pengeluaran" ON public.expense_requests
  FOR DELETE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()) OR public.is_admin_or_super(auth.uid()));

-- Finance Transactions
DROP POLICY IF EXISTS "Staff/super hapus transaksi keuangan" ON public.finance_transactions;

CREATE POLICY "Staff/super hapus transaksi keuangan" ON public.finance_transactions
  FOR DELETE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()) OR public.is_admin_or_super(auth.uid()));

-- Profiles (Fixes Warga deletion)
DROP POLICY IF EXISTS "Admin/super hapus profil" ON public.profiles;

CREATE POLICY "Admin/super hapus profil" ON public.profiles
  FOR DELETE TO authenticated
  USING (public.is_admin_or_super(auth.uid()));

-- User Roles (Fixes Role deletion)
DROP POLICY IF EXISTS "Admin/super hapus user_role" ON public.user_roles;

CREATE POLICY "Admin/super hapus user_role" ON public.user_roles
  FOR DELETE TO authenticated
  USING (public.is_admin_or_super(auth.uid()) OR public.has_role(auth.uid(), 'superadmin'));

-- Layanan Requests (Fixes Layanan deletion)
DROP POLICY IF EXISTS "Staff/super hapus pengajuan layanan" ON public.layanan_requests;

CREATE POLICY "Staff/super hapus pengajuan layanan" ON public.layanan_requests
  FOR DELETE TO authenticated
  USING (public.is_admin_or_super(auth.uid()) OR public.is_bendahara_or_super(auth.uid()) OR user_id = auth.uid());

-- Complaint Replies (Fixes Complaint reply deletion)
DROP POLICY IF EXISTS "Hapus balasan keluhan sendiri / staff" ON public.complaint_replies;

CREATE POLICY "Hapus balasan keluhan sendiri / staff" ON public.complaint_replies
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_or_super(auth.uid()) OR public.is_bendahara_or_super(auth.uid()));

-- Notifications (Fixes Notification deletion)
DROP POLICY IF EXISTS "User hapus notifikasi sendiri" ON public.notifications;
DROP POLICY IF EXISTS "User/staff hapus notifikasi" ON public.notifications;

CREATE POLICY "User/staff hapus notifikasi" ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_or_super(auth.uid()) OR public.is_bendahara_or_super(auth.uid()));

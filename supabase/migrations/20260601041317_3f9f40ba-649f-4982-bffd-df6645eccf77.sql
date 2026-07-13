
-- Enum for expense request status
DO $$ BEGIN
  CREATE TYPE public.expense_request_status AS ENUM ('pending','approved','rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.expense_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  category text NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0),
  receipt_url text,
  requested_by uuid NOT NULL,
  approved_by uuid,
  status public.expense_request_status NOT NULL DEFAULT 'pending',
  rejection_reason text,
  finance_transaction_id uuid REFERENCES public.finance_transactions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_requests TO authenticated;
GRANT ALL ON public.expense_requests TO service_role;

ALTER TABLE public.expense_requests ENABLE ROW LEVEL SECURITY;

-- Bendahara melihat pengajuan sendiri; admin/superadmin lihat semua
CREATE POLICY "Lihat pengajuan pengeluaran"
ON public.expense_requests FOR SELECT
TO authenticated
USING (
  requested_by = auth.uid()
  OR public.is_admin_or_super(auth.uid())
  OR public.has_role(auth.uid(), 'bendahara')
);

-- Bendahara (atau superadmin) membuat pengajuan
CREATE POLICY "Bendahara buat pengajuan"
ON public.expense_requests FOR INSERT
TO authenticated
WITH CHECK (
  requested_by = auth.uid()
  AND (public.has_role(auth.uid(), 'bendahara') OR public.has_role(auth.uid(), 'superadmin'))
  AND status = 'pending'
);

-- Admin/superadmin approve/reject; bendahara boleh update (cancel/edit) miliknya selama masih pending
CREATE POLICY "Admin approve/reject pengajuan"
ON public.expense_requests FOR UPDATE
TO authenticated
USING (public.is_admin_or_super(auth.uid()))
WITH CHECK (public.is_admin_or_super(auth.uid()));

CREATE POLICY "Bendahara edit pengajuan pending miliknya"
ON public.expense_requests FOR UPDATE
TO authenticated
USING (requested_by = auth.uid() AND status = 'pending')
WITH CHECK (requested_by = auth.uid() AND status = 'pending');

CREATE POLICY "Bendahara hapus pengajuan pending miliknya"
ON public.expense_requests FOR DELETE
TO authenticated
USING (
  (requested_by = auth.uid() AND status = 'pending')
  OR public.has_role(auth.uid(), 'superadmin')
);

-- Foreign keys for embedded selects in PostgREST
ALTER TABLE public.expense_requests
  ADD CONSTRAINT expense_requests_requested_by_profiles_fkey
  FOREIGN KEY (requested_by) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.expense_requests
  ADD CONSTRAINT expense_requests_approved_by_profiles_fkey
  FOREIGN KEY (approved_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Updated_at trigger
CREATE TRIGGER expense_requests_set_updated_at
BEFORE UPDATE ON public.expense_requests
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Approval trigger: when status transitions to approved, create finance_transaction
CREATE OR REPLACE FUNCTION public.handle_expense_request_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id uuid;
BEGIN
  -- Only act on status change
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'approved' THEN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'Hanya pengajuan pending yang dapat disetujui';
    END IF;

    INSERT INTO public.finance_transactions (tipe, kategori, nominal, deskripsi, tanggal, created_by)
    VALUES ('keluar', NEW.category, NEW.amount,
            COALESCE(NEW.description, NEW.title),
            CURRENT_DATE, NEW.approved_by)
    RETURNING id INTO v_tx_id;

    NEW.finance_transaction_id := v_tx_id;
    NEW.approved_at := now();

    -- Notify bendahara
    INSERT INTO public.notifications (user_id, judul, isi, tipe, link)
    VALUES (NEW.requested_by, 'Pengajuan pengeluaran disetujui',
            'Pengajuan "' || NEW.title || '" sebesar Rp ' || NEW.amount::text || ' telah disetujui.',
            'success', '/bendahara');

    INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
    VALUES (NEW.approved_by, 'approve_expense', 'expense_requests',
            jsonb_build_object('expense_id', NEW.id, 'amount', NEW.amount));

  ELSIF NEW.status = 'rejected' THEN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'Hanya pengajuan pending yang dapat ditolak';
    END IF;
    IF NEW.rejection_reason IS NULL OR length(trim(NEW.rejection_reason)) = 0 THEN
      RAISE EXCEPTION 'Alasan penolakan wajib diisi';
    END IF;
    NEW.approved_at := now();

    INSERT INTO public.notifications (user_id, judul, isi, tipe, link)
    VALUES (NEW.requested_by, 'Pengajuan pengeluaran ditolak',
            'Pengajuan "' || NEW.title || '" ditolak. Alasan: ' || NEW.rejection_reason,
            'warning', '/bendahara');

    INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
    VALUES (NEW.approved_by, 'reject_expense', 'expense_requests',
            jsonb_build_object('expense_id', NEW.id, 'reason', NEW.rejection_reason));
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER expense_requests_decision
BEFORE UPDATE ON public.expense_requests
FOR EACH ROW EXECUTE FUNCTION public.handle_expense_request_decision();

-- Notify all admins on new pending request
CREATE OR REPLACE FUNCTION public.notify_admins_new_expense_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, judul, isi, tipe, link)
  SELECT ur.user_id,
         'Pengajuan pengeluaran baru',
         'Pengajuan "' || NEW.title || '" sebesar Rp ' || NEW.amount::text || ' menunggu persetujuan.',
         'info', '/admin'
  FROM public.user_roles ur
  WHERE ur.role IN ('admin','superadmin');

  INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
  VALUES (NEW.requested_by, 'create_expense_request', 'expense_requests',
          jsonb_build_object('expense_id', NEW.id, 'amount', NEW.amount));
  RETURN NEW;
END;
$$;

CREATE TRIGGER expense_requests_notify_admins
AFTER INSERT ON public.expense_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_new_expense_request();

-- Realtime
ALTER TABLE public.expense_requests REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.expense_requests;

-- Storage bucket for receipts
INSERT INTO storage.buckets (id, name, public)
VALUES ('expense-receipts', 'expense-receipts', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Bendahara upload bukti pengeluaran"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'expense-receipts'
  AND (public.has_role(auth.uid(), 'bendahara') OR public.is_admin_or_super(auth.uid()))
);

CREATE POLICY "Staff lihat bukti pengeluaran"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'expense-receipts'
  AND (public.has_role(auth.uid(), 'bendahara') OR public.is_admin_or_super(auth.uid()))
);

CREATE POLICY "Bendahara hapus bukti pengeluaran miliknya"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'expense-receipts'
  AND (public.has_role(auth.uid(), 'bendahara') OR public.is_admin_or_super(auth.uid()))
);


-- 1. Profile extensions
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS nik text,
  ADD COLUMN IF NOT EXISTS tanggal_lahir date,
  ADD COLUMN IF NOT EXISTS jenis_kelamin text,
  ADD COLUMN IF NOT EXISTS alamat_lengkap text,
  ADD COLUMN IF NOT EXISTS status_tinggal text,
  ADD COLUMN IF NOT EXISTS pekerjaan text,
  ADD COLUMN IF NOT EXISTS emergency_contact text,
  ADD COLUMN IF NOT EXISTS ktp_url text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending_verification',
  ADD COLUMN IF NOT EXISTS profile_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS rejected_reason text,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid;

-- 2. NIK helpers
CREATE OR REPLACE FUNCTION public.mask_nik(_nik text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN _nik IS NULL OR length(_nik) < 8 THEN NULL
    ELSE substring(_nik, 1, 4) || repeat('*', greatest(length(_nik) - 8, 0)) || substring(_nik, length(_nik) - 3)
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_bendahara_or_super(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('superadmin','bendahara')
  );
$$;

-- 3. Update handle_new_user (status pending)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, nama, blok_rumah, no_hp, status, profile_completed)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nama', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'blok_rumah',
    NEW.raw_user_meta_data->>'no_hp',
    'pending_verification',
    false
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'warga')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

-- Ensure trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Mark existing test accounts as active so they bypass approval gate
UPDATE public.profiles SET status = 'active', profile_completed = true
WHERE id IN (SELECT user_id FROM public.user_roles WHERE role IN ('superadmin','admin','bendahara'));
UPDATE public.profiles SET status = 'active'
WHERE nama IS NOT NULL AND status = 'pending_verification' AND created_at < now();

-- 4. Finance policies: only bendahara/super for write
DROP POLICY IF EXISTS "Admin/Bendahara kelola tagihan" ON public.bills;
CREATE POLICY "Bendahara/Super kelola tagihan" ON public.bills
  FOR ALL TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()))
  WITH CHECK (public.is_bendahara_or_super(auth.uid()));

DROP POLICY IF EXISTS "Staff verifikasi pembayaran" ON public.payments;
CREATE POLICY "Bendahara verifikasi pembayaran" ON public.payments
  FOR UPDATE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()));

DROP POLICY IF EXISTS "Staff hapus pembayaran" ON public.payments;
CREATE POLICY "Bendahara hapus pembayaran" ON public.payments
  FOR DELETE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()));

DROP POLICY IF EXISTS "Bendahara/Admin kelola transaksi" ON public.finance_transactions;
CREATE POLICY "Bendahara kelola transaksi" ON public.finance_transactions
  FOR ALL TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()))
  WITH CHECK (public.is_bendahara_or_super(auth.uid()));

-- 5. KTP storage bucket (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('ktp', 'ktp', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "User upload KTP sendiri" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ktp' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "User lihat KTP sendiri / admin lihat semua" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'ktp' AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin_or_super(auth.uid())));

CREATE POLICY "User update KTP sendiri" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'ktp' AND auth.uid()::text = (storage.foldername(name))[1]);

-- 6. Realtime publication
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.payments REPLICA IDENTITY FULL;
ALTER TABLE public.complaints REPLICA IDENTITY FULL;
ALTER TABLE public.complaint_replies REPLICA IDENTITY FULL;
ALTER TABLE public.announcements REPLICA IDENTITY FULL;
ALTER TABLE public.finance_transactions REPLICA IDENTITY FULL;
ALTER TABLE public.profiles REPLICA IDENTITY FULL;

DO $$ BEGIN
  PERFORM 1; ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.complaint_replies;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.finance_transactions;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- =========================================================
-- ENUMS
-- =========================================================
CREATE TYPE public.app_role AS ENUM ('superadmin', 'admin', 'bendahara', 'warga');
CREATE TYPE public.bill_status AS ENUM ('belum_bayar', 'pending', 'lunas');
CREATE TYPE public.payment_status AS ENUM ('pending', 'lunas', 'ditolak');
CREATE TYPE public.announcement_category AS ENUM ('umum', 'kegiatan', 'darurat', 'maintenance', 'keuangan');
CREATE TYPE public.complaint_status AS ENUM ('pending', 'processing', 'completed', 'rejected');
CREATE TYPE public.transaction_type AS ENUM ('masuk', 'keluar');

-- =========================================================
-- PROFILES
-- =========================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nama TEXT NOT NULL,
  blok_rumah TEXT,
  no_hp TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- USER ROLES (separate table to prevent privilege escalation)
-- =========================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer to avoid recursive RLS
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('superadmin','admin','bendahara')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_super(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('superadmin','admin')
  );
$$;

-- Trigger: auto create profile + warga role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nama, blok_rumah, no_hp)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nama', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'blok_rumah',
    NEW.raw_user_meta_data->>'no_hp'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'warga')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS profiles
CREATE POLICY "Profil dapat dilihat oleh user terautentikasi"
  ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "User dapat update profil sendiri"
  ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());
CREATE POLICY "Admin dapat update semua profil"
  ON public.profiles FOR UPDATE TO authenticated USING (public.is_admin_or_super(auth.uid()));
CREATE POLICY "Admin dapat insert profil"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (public.is_admin_or_super(auth.uid()) OR id = auth.uid());

-- RLS user_roles
CREATE POLICY "User lihat role sendiri"
  ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin_or_super(auth.uid()));
CREATE POLICY "Hanya superadmin yang kelola role"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'superadmin'))
  WITH CHECK (public.has_role(auth.uid(), 'superadmin'));

-- =========================================================
-- ANNOUNCEMENTS
-- =========================================================
CREATE TABLE public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  judul TEXT NOT NULL,
  isi TEXT NOT NULL,
  kategori public.announcement_category NOT NULL DEFAULT 'umum',
  attachment_url TEXT,
  pinned BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_announcements_updated BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Semua user lihat pengumuman"
  ON public.announcements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin kelola pengumuman"
  ON public.announcements FOR ALL TO authenticated
  USING (public.is_admin_or_super(auth.uid()))
  WITH CHECK (public.is_admin_or_super(auth.uid()));

CREATE TABLE public.announcement_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  isi TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.announcement_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Semua user lihat komentar" ON public.announcement_comments
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "User tulis komentar sendiri" ON public.announcement_comments
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Hapus komentar sendiri / admin" ON public.announcement_comments
  FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.is_admin_or_super(auth.uid()));

-- =========================================================
-- BILLS & PAYMENTS
-- =========================================================
CREATE TABLE public.bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  judul TEXT NOT NULL,
  deskripsi TEXT,
  nominal NUMERIC(14,2) NOT NULL CHECK (nominal >= 0),
  periode TEXT,
  due_date DATE NOT NULL,
  target_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE, -- NULL = untuk semua warga
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_bills_updated BEFORE UPDATE ON public.bills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Semua user lihat tagihan" ON public.bills
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Bendahara kelola tagihan" ON public.bills
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nominal NUMERIC(14,2) NOT NULL CHECK (nominal >= 0),
  bukti_url TEXT,
  status public.payment_status NOT NULL DEFAULT 'pending',
  catatan TEXT,
  verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_payments_updated BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Warga lihat pembayaran sendiri / staff lihat semua" ON public.payments
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_staff(auth.uid()));
CREATE POLICY "Warga upload pembayaran sendiri" ON public.payments
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Staff verifikasi pembayaran" ON public.payments
  FOR UPDATE TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff hapus pembayaran" ON public.payments
  FOR DELETE TO authenticated USING (public.is_staff(auth.uid()));

-- =========================================================
-- FINANCE TRANSACTIONS
-- =========================================================
CREATE TABLE public.finance_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipe public.transaction_type NOT NULL,
  kategori TEXT NOT NULL,
  nominal NUMERIC(14,2) NOT NULL CHECK (nominal >= 0),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  deskripsi TEXT,
  payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.finance_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Semua user lihat transaksi (transparan)" ON public.finance_transactions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Bendahara/Admin kelola transaksi" ON public.finance_transactions
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

-- =========================================================
-- NOTIFICATIONS
-- =========================================================
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  judul TEXT NOT NULL,
  isi TEXT,
  tipe TEXT NOT NULL DEFAULT 'info', -- info, payment, announcement, complaint, alert
  link TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "User lihat notifikasi sendiri" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'superadmin'));
CREATE POLICY "User update notifikasi sendiri" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Staff kirim notifikasi" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()) OR user_id = auth.uid());
CREATE POLICY "User hapus notifikasi sendiri" ON public.notifications
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- =========================================================
-- COMPLAINTS
-- =========================================================
CREATE TABLE public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  judul TEXT NOT NULL,
  kategori TEXT NOT NULL DEFAULT 'umum',
  deskripsi TEXT NOT NULL,
  foto_url TEXT,
  status public.complaint_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_complaints_updated BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Warga lihat keluhan sendiri / staff semua" ON public.complaints
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_staff(auth.uid()));
CREATE POLICY "Warga buat keluhan sendiri" ON public.complaints
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Staff update keluhan" ON public.complaints
  FOR UPDATE TO authenticated USING (public.is_staff(auth.uid()) OR user_id = auth.uid());
CREATE POLICY "Staff hapus keluhan" ON public.complaints
  FOR DELETE TO authenticated USING (public.is_staff(auth.uid()) OR user_id = auth.uid());

CREATE TABLE public.complaint_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  isi TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.complaint_replies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lihat balasan untuk keluhan yang boleh dilihat"
  ON public.complaint_replies FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.complaints c
            WHERE c.id = complaint_id
              AND (c.user_id = auth.uid() OR public.is_staff(auth.uid())))
  );
CREATE POLICY "Tulis balasan jika boleh akses keluhan"
  ON public.complaint_replies FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id
        AND (c.user_id = auth.uid() OR public.is_staff(auth.uid()))
    )
  );

-- =========================================================
-- ACTIVITY LOGS
-- =========================================================
CREATE TABLE public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  aksi TEXT NOT NULL,
  entitas TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Hanya superadmin/admin lihat log" ON public.activity_logs
  FOR SELECT TO authenticated USING (public.is_admin_or_super(auth.uid()));
CREATE POLICY "Insert log oleh authenticated" ON public.activity_logs
  FOR INSERT TO authenticated WITH CHECK (true);

-- =========================================================
-- SETTINGS (key-value)
-- =========================================================
CREATE TABLE public.settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Semua user lihat settings" ON public.settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin kelola settings" ON public.settings
  FOR ALL TO authenticated
  USING (public.is_admin_or_super(auth.uid()))
  WITH CHECK (public.is_admin_or_super(auth.uid()));

-- =========================================================
-- STORAGE BUCKETS
-- =========================================================
INSERT INTO storage.buckets (id, name, public) VALUES
  ('bukti-pembayaran', 'bukti-pembayaran', false),
  ('pengumuman', 'pengumuman', true),
  ('keluhan', 'keluhan', false),
  ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Bukti: warga upload sendiri"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'bukti-pembayaran' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Bukti: warga lihat sendiri / staff lihat semua"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'bukti-pembayaran' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_staff(auth.uid())));

CREATE POLICY "Pengumuman: publik lihat" ON storage.objects FOR SELECT USING (bucket_id = 'pengumuman');
CREATE POLICY "Pengumuman: admin upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'pengumuman' AND public.is_admin_or_super(auth.uid()));
CREATE POLICY "Pengumuman: admin update/delete"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'pengumuman' AND public.is_admin_or_super(auth.uid()));
CREATE POLICY "Pengumuman: admin hapus"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'pengumuman' AND public.is_admin_or_super(auth.uid()));

CREATE POLICY "Keluhan: warga upload sendiri"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'keluhan' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Keluhan: warga lihat sendiri / staff lihat semua"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'keluhan' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_staff(auth.uid())));

CREATE POLICY "Avatars: publik lihat" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Avatars: user upload sendiri"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Avatars: user update sendiri"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- =========================================================
-- REALTIME
-- =========================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;

-- =========================================================
-- SEED DEMO ACCOUNTS (auth.users + identities + roles + profiles)
-- =========================================================
DO $$
DECLARE
  v_super UUID := '11111111-1111-1111-1111-111111111111';
  v_admin UUID := '22222222-2222-2222-2222-222222222222';
  v_bendahara UUID := '33333333-3333-3333-3333-333333333333';
  v_warga UUID := '44444444-4444-4444-4444-444444444444';
  v_warga2 UUID := '55555555-5555-5555-5555-555555555555';
  v_warga3 UUID := '66666666-6666-6666-6666-666666666666';
  v_users JSONB := jsonb_build_array(
    jsonb_build_object('id', v_super, 'email','superadmin@wargaconnect.id','password','super123','nama','Owner Sistem','blok','-','role','superadmin'),
    jsonb_build_object('id', v_admin, 'email','admin@wargaconnect.id','password','admin123','nama','Bpk. Rahmad H.','blok','A-01','role','admin'),
    jsonb_build_object('id', v_bendahara, 'email','bendahara@wargaconnect.id','password','bendahara123','nama','Ibu Sari W.','blok','A-02','role','bendahara'),
    jsonb_build_object('id', v_warga, 'email','warga@wargaconnect.id','password','warga123','nama','Ibu Anisa P.','blok','A-08','role','warga'),
    jsonb_build_object('id', v_warga2, 'email','budi@wargaconnect.id','password','warga123','nama','Bpk. Budi S.','blok','B-03','role','warga'),
    jsonb_build_object('id', v_warga3, 'email','citra@wargaconnect.id','password','warga123','nama','Ibu Citra L.','blok','C-12','role','warga')
  );
  u JSONB;
  v_id UUID;
  v_bill1 UUID := gen_random_uuid();
  v_bill2 UUID := gen_random_uuid();
  v_bill3 UUID := gen_random_uuid();
  v_ann1 UUID := gen_random_uuid();
  v_ann2 UUID := gen_random_uuid();
  v_ann3 UUID := gen_random_uuid();
BEGIN
  FOR u IN SELECT * FROM jsonb_array_elements(v_users) LOOP
    v_id := (u->>'id')::UUID;
    -- Insert auth user
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      u->>'email', crypt(u->>'password', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('nama', u->>'nama','blok_rumah', u->>'blok'),
      now(), now(), '', '', '', ''
    ) ON CONFLICT (id) DO NOTHING;

    -- Identity
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (
      gen_random_uuid(), v_id,
      jsonb_build_object('sub', v_id::text, 'email', u->>'email', 'email_verified', true),
      'email', u->>'email', now(), now(), now()
    ) ON CONFLICT DO NOTHING;

    -- Profile (trigger may already create; ensure consistent data)
    INSERT INTO public.profiles (id, nama, blok_rumah, no_hp)
    VALUES (v_id, u->>'nama', u->>'blok', '+6281234567' || lpad((random()*999)::int::text, 3, '0'))
    ON CONFLICT (id) DO UPDATE SET nama = EXCLUDED.nama, blok_rumah = EXCLUDED.blok_rumah;

    -- Role override (trigger inserts 'warga'; add desired role)
    INSERT INTO public.user_roles (user_id, role) VALUES (v_id, (u->>'role')::public.app_role)
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- Settings
  INSERT INTO public.settings (key, value) VALUES
    ('rt_info', jsonb_build_object(
      'nama','RT 05 / RW 12 — Perumahan Bumi Asri',
      'alamat','Jl. Mawar Indah No. 1, Bandung',
      'rekening', jsonb_build_object('bank','BCA','no','1234567890','an','Kas RT 05'),
      'kas_awal', 18500000
    ))
  ON CONFLICT (key) DO NOTHING;

  -- Announcements
  INSERT INTO public.announcements (id, judul, isi, kategori, pinned, created_by, created_at) VALUES
    (v_ann1, 'Kerja Bakti Minggu Pagi', 'Mari bersama-sama menjaga kebersihan lingkungan. Berkumpul di pos ronda pukul 07.00 WIB. Akan disediakan konsumsi.', 'kegiatan', true, v_admin, now() - interval '1 day'),
    (v_ann2, 'Iuran Kas Bulan November', 'Mohon iuran kas RT bulan November sebesar Rp 75.000 dapat ditransfer ke rekening BCA 1234567890 a/n Kas RT 05 paling lambat tanggal 10 November 2026.', 'keuangan', false, v_admin, now() - interval '3 day'),
    (v_ann3, 'Pemadaman Listrik Terjadwal', 'PLN akan melakukan pemeliharaan jaringan pada Sabtu, 16 November 2026 pukul 09.00 - 12.00 WIB.', 'maintenance', false, v_admin, now() - interval '5 day');

  -- Bills (untuk semua warga: target NULL)
  INSERT INTO public.bills (id, judul, deskripsi, nominal, periode, due_date, target_user_id, created_by) VALUES
    (v_bill1, 'Iuran Kas RT November 2026', 'Iuran rutin bulanan untuk operasional RT.', 75000, 'November 2026', '2026-11-10', NULL, v_admin),
    (v_bill2, 'Iuran Keamanan November', 'Honor petugas keamanan lingkungan.', 50000, 'November 2026', '2026-11-15', NULL, v_admin),
    (v_bill3, 'Iuran Kebersihan November', 'Honor petugas kebersihan & pengangkutan sampah.', 25000, 'November 2026', '2026-11-15', NULL, v_admin);

  -- Payments
  -- Warga utama: 1 lunas, 1 pending, 1 belum bayar
  INSERT INTO public.payments (bill_id, user_id, nominal, status, verified_by, verified_at, catatan, created_at) VALUES
    (v_bill1, v_warga, 75000, 'lunas', v_bendahara, now() - interval '2 day', 'Sudah diverifikasi.', now() - interval '3 day'),
    (v_bill2, v_warga, 50000, 'pending', NULL, NULL, 'Menunggu verifikasi bendahara.', now() - interval '6 hour');
  -- Warga 2 & 3
  INSERT INTO public.payments (bill_id, user_id, nominal, status, verified_by, verified_at, created_at) VALUES
    (v_bill1, v_warga2, 75000, 'lunas', v_bendahara, now() - interval '5 day', now() - interval '6 day'),
    (v_bill1, v_warga3, 75000, 'pending', NULL, NULL, now() - interval '1 day');

  -- Finance Transactions (6 bulan)
  INSERT INTO public.finance_transactions (tipe, kategori, nominal, tanggal, deskripsi, created_by) VALUES
    ('masuk','Iuran Warga', 4200000, CURRENT_DATE - 150, 'Iuran Juni 2026', v_bendahara),
    ('keluar','Operasional', 1200000, CURRENT_DATE - 145, 'Honor satpam Juni', v_bendahara),
    ('masuk','Iuran Warga', 4350000, CURRENT_DATE - 120, 'Iuran Juli 2026', v_bendahara),
    ('keluar','Kebersihan', 800000, CURRENT_DATE - 115, 'Honor petugas kebersihan', v_bendahara),
    ('masuk','Iuran Warga', 4500000, CURRENT_DATE - 90, 'Iuran Agustus 2026', v_bendahara),
    ('keluar','Acara', 1500000, CURRENT_DATE - 80, 'Acara 17 Agustus', v_bendahara),
    ('masuk','Iuran Warga', 4400000, CURRENT_DATE - 60, 'Iuran September 2026', v_bendahara),
    ('keluar','Operasional', 1100000, CURRENT_DATE - 55, 'Listrik pos ronda', v_bendahara),
    ('masuk','Iuran Warga', 4600000, CURRENT_DATE - 30, 'Iuran Oktober 2026', v_bendahara),
    ('keluar','Maintenance', 950000, CURRENT_DATE - 25, 'Perbaikan portal', v_bendahara),
    ('masuk','Iuran Warga', 2400000, CURRENT_DATE - 5, 'Iuran November (sebagian)', v_bendahara),
    ('keluar','Operasional', 600000, CURRENT_DATE - 2, 'ATK & konsumsi rapat', v_bendahara);

  -- Notifications
  INSERT INTO public.notifications (user_id, judul, isi, tipe, link) VALUES
    (v_warga, 'Pembayaran Diverifikasi', 'Pembayaran iuran kas bulan November 2026 Anda telah diverifikasi.', 'payment', '/warga/tagihan'),
    (v_warga, 'Pengumuman Baru', 'Kerja bakti Minggu pagi pukul 07.00 di pos ronda.', 'announcement', '/warga/info'),
    (v_warga, 'Tagihan Hampir Jatuh Tempo', 'Iuran keamanan jatuh tempo 15 November 2026.', 'alert', '/warga/tagihan'),
    (v_warga2, 'Pembayaran Diverifikasi', 'Pembayaran iuran kas bulan November Anda telah diverifikasi.', 'payment', '/warga/tagihan'),
    (v_warga3, 'Bukti Pembayaran Diterima', 'Bukti pembayaran Anda sedang diverifikasi.', 'payment', '/warga/tagihan');

  -- Complaints
  INSERT INTO public.complaints (user_id, judul, kategori, deskripsi, status) VALUES
    (v_warga, 'Lampu jalan blok A mati', 'fasilitas', 'Sudah 3 hari lampu jalan depan rumah blok A-08 tidak menyala. Mohon segera diperbaiki.', 'processing'),
    (v_warga2, 'Sampah menumpuk', 'kebersihan', 'Sampah di TPS belum diangkut sejak 2 hari lalu.', 'pending'),
    (v_warga3, 'Suara bising malam', 'keamanan', 'Beberapa malam terakhir ada suara bising kendaraan dini hari.', 'completed');
END $$;

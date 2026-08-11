-- =========================================================
-- WARGACONNECT — KARTU KELUARGA & DATA WARGA (NIK LOGIN) SCHEMA
-- =========================================================

-- 1. TABEL KARTU KELUARGA (KK)
CREATE TABLE IF NOT EXISTS public.kartu_keluarga (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  no_kk TEXT NOT NULL UNIQUE,
  kepala_keluarga TEXT NOT NULL,
  alamat_blok TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.kartu_keluarga ENABLE ROW LEVEL SECURITY;

-- 2. TABEL DATA WARGA (ANGGOTA KK DENGAN NIK REGISTERED BY RT)
CREATE TABLE IF NOT EXISTS public.data_warga (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kk_id UUID REFERENCES public.kartu_keluarga(id) ON DELETE CASCADE,
  no_kk TEXT NOT NULL,
  nik TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  hub_keluarga TEXT NOT NULL DEFAULT 'Anggota',
  jenis_kelamin TEXT,
  tanggal_lahir DATE,
  no_hp TEXT,
  blok_rumah TEXT,
  pekerjaan TEXT,
  status_tinggal TEXT DEFAULT 'Tetap',
  avatar_url TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.data_warga ENABLE ROW LEVEL SECURITY;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_data_warga_nik ON public.data_warga(nik);
CREATE INDEX IF NOT EXISTS idx_data_warga_no_kk ON public.data_warga(no_kk);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS set_kartu_keluarga_updated_at ON public.kartu_keluarga;
CREATE TRIGGER set_kartu_keluarga_updated_at
  BEFORE UPDATE ON public.kartu_keluarga
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_data_warga_updated_at ON public.data_warga;
CREATE TRIGGER set_data_warga_updated_at
  BEFORE UPDATE ON public.data_warga
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS POLICIES FOR KARTU KELUARGA
DROP POLICY IF EXISTS "Kartu keluarga read policy" ON public.kartu_keluarga;
CREATE POLICY "Kartu keluarga read policy" ON public.kartu_keluarga
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Staff create/update/delete KK" ON public.kartu_keluarga;
CREATE POLICY "Staff create/update/delete KK" ON public.kartu_keluarga
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('superadmin', 'admin', 'bendahara'))
  );

-- RLS POLICIES FOR DATA WARGA
DROP POLICY IF EXISTS "Data warga read policy" ON public.data_warga;
CREATE POLICY "Data warga read policy" ON public.data_warga
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Staff write Data Warga" ON public.data_warga;
CREATE POLICY "Staff write Data Warga" ON public.data_warga
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('superadmin', 'admin', 'bendahara'))
  );

DROP POLICY IF EXISTS "Warga update own data_warga" ON public.data_warga;
CREATE POLICY "Warga update own data_warga" ON public.data_warga
  FOR UPDATE TO authenticated USING (user_id = auth.uid());

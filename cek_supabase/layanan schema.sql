-- =============================================================
-- LAYANAN REQUESTS — Fitur Pengajuan Layanan Warga
-- =============================================================

-- 1. ENUM
CREATE TYPE public.layanan_status AS ENUM ('menunggu', 'disetujui', 'ditolak');

-- 2. TABLE
CREATE TABLE public.layanan_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  jenis_layanan TEXT NOT NULL,  -- Administrasi Kependudukan, Pencatatan Sipil, Keterangan Domisili, SKTM
  keterangan TEXT,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  status public.layanan_status NOT NULL DEFAULT 'menunggu',
  handled_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  handled_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.layanan_requests ENABLE ROW LEVEL SECURITY;

-- 3. TRIGGER
CREATE TRIGGER trg_layanan_requests_updated BEFORE UPDATE ON public.layanan_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. RLS POLICIES
CREATE POLICY "Warga lihat layanan sendiri / staff lihat semua"
  ON public.layanan_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_staff(auth.uid()));

CREATE POLICY "Warga buat layanan sendiri"
  ON public.layanan_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admin/Ketua RT kelola layanan"
  ON public.layanan_requests FOR UPDATE TO authenticated
  USING (public.is_admin_or_super(auth.uid()));

-- 5. REALTIME
ALTER TABLE public.layanan_requests REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.layanan_requests;


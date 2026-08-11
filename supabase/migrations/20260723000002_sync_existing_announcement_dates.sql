-- Backfill existing announcements with created_at date if tanggal_kegiatan is null
UPDATE public.announcements
SET tanggal_kegiatan = created_at::date
WHERE tanggal_kegiatan IS NULL;

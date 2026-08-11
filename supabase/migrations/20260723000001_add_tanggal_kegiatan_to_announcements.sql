-- Add tanggal_kegiatan column to public.announcements
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'announcements' 
    AND column_name = 'tanggal_kegiatan'
  ) THEN
    ALTER TABLE public.announcements ADD COLUMN tanggal_kegiatan DATE;
  END IF;
END $$;

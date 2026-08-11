-- Add 'lain-lain' and 'lain lain' to public.announcement_category ENUM if it exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'announcement_category') THEN
    ALTER TYPE public.announcement_category ADD VALUE IF NOT EXISTS 'lain-lain';
    ALTER TYPE public.announcement_category ADD VALUE IF NOT EXISTS 'lain lain';
  END IF;
END $$;

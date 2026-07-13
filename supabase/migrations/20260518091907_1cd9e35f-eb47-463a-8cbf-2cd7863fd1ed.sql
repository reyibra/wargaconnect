
-- Add direct FK from payments/complaints to public.profiles so PostgREST embeds work reliably
ALTER TABLE public.payments
  ADD CONSTRAINT payments_user_id_profiles_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.complaints
  ADD CONSTRAINT complaints_user_id_profiles_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.complaint_replies
  ADD CONSTRAINT complaint_replies_user_id_profiles_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Ensure bills change events stream realtime to all dashboards
ALTER PUBLICATION supabase_realtime ADD TABLE public.bills;

-- Ensure tables have full row replication for realtime (covers UPDATE/DELETE)
ALTER TABLE public.complaints REPLICA IDENTITY FULL;
ALTER TABLE public.payments REPLICA IDENTITY FULL;
ALTER TABLE public.complaint_replies REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.bills REPLICA IDENTITY FULL;

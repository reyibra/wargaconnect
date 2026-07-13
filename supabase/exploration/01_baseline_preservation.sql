-- =============================================================================
-- WARGACONNECT — BASELINE PRESERVATION OBSERVATION (Task 0.2)
-- Spec: .kiro/specs/wargaconnect-critical-fixes/  (design.md → "Expected
--       Behavior → Preservation Requirements (Fase 1)" and "Preservation
--       Checking"; Correctness Properties 2, 4, 7, 9, 10;
--       requirements 1.2, 1.4, 2.1, 2.3, 2.4, 4.5, 5.1, 5.3, 5.4, 6.1)
--
-- PURPOSE (READ FIRST):
--   This is the OBSERVATION-FIRST companion to 00_reproduce_bugs.sql. Where that
--   file reproduces the BUG conditions C(X), this file records the LEGITIMATE
--   (non-bug) behaviors ¬C(X) that MUST remain IDENTICAL after the Fase 1 fix
--   migration (20260701000000_security_fixes.sql) is applied.
--
--   Run these blocks on the CURRENTLY UN-FIXED schema
--   (supabase/migrations/20260628000000_final_schema.sql) FIRST and write the
--   observed outcome into the "-- Bn: OBSERVED BASELINE (___)" blank next to each
--   scenario. After the fix is applied (Task 6 checklist), re-run the SAME blocks
--   and assert the outcome is UNCHANGED. Any divergence is a preservation
--   regression and must be investigated.
--
-- HOW TO RUN (MANUAL — there is no automated DB executor):
--   1. Open the Supabase SQL Editor (or psql) against your project.
--   2. Fill in the <PLACEHOLDER-UUID> tokens using the "SEED / LOOKUP" helper.
--   3. Run one scenario block at a time. Each block is wrapped in
--      BEGIN … ROLLBACK so it never mutates real data.
--   4. Record the observed result in the "-- Bn: OBSERVED BASELINE" line.
--
-- HOW ROLE SIMULATION WORKS (same mechanism as 00_reproduce_bugs.sql):
--   PostgREST/Supabase evaluates RLS as the `authenticated` Postgres role while
--   `auth.uid()` reads the JWT claim `sub`. We reproduce that with:
--       SET LOCAL role authenticated;
--       SET LOCAL request.jwt.claims = '{"sub":"<uuid>","role":"authenticated"}';
--   The helper functions is_admin_or_super()/is_bendahara_or_super()/is_staff()
--   are SECURITY DEFINER and resolve the effective role from public.user_roles
--   for that `sub`. Pick a `sub` whose user_roles row is warga / bendahara /
--   admin as required by each scenario.
--
--   IMPORTANT: each scenario runs inside its own transaction and ROLLBACK so the
--   exploration never mutates real data.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- SEED / LOOKUP — collect the ids you'll paste into the scenarios below.
-- Run these as a superuser / service role (bypasses RLS) to find real ids.
-- -----------------------------------------------------------------------------
-- A warga (owns profile + payments):
--   SELECT ur.user_id AS warga_id
--   FROM public.user_roles ur WHERE ur.role = 'warga' LIMIT 1;
-- A bendahara (verifies payments, creates bills/expense requests):
--   SELECT ur.user_id AS bendahara_id
--   FROM public.user_roles ur WHERE ur.role = 'bendahara' LIMIT 1;
-- An admin (or superadmin) (approves registrations & bills):
--   SELECT ur.user_id AS admin_id
--   FROM public.user_roles ur WHERE ur.role IN ('admin','superadmin') LIMIT 1;
-- A pending-registration profile the admin would approve (B2):
--   SELECT id AS pending_profile_id, status FROM public.profiles
--   WHERE status <> 'active' LIMIT 1;   -- or just reuse warga_id (rolled back)
-- A pending payment belonging to the warga above (B3):
--   SELECT id AS payment_id, user_id, status, nominal, bill_id
--   FROM public.payments WHERE status = 'pending' LIMIT 1;
-- A bill awaiting admin approval (B4):
--   SELECT id AS bill_id, status, target_user_id, nominal, due_date
--   FROM public.bills WHERE status = 'pending_approval' LIMIT 1;
-- A bill with target_user_id = NULL for the broadcast baseline (B6):
--   SELECT id AS untargeted_bill_id FROM public.bills
--   WHERE target_user_id IS NULL LIMIT 1;
-- A pending expense request the admin would approve (B5b, trigger log):
--   SELECT id AS expense_id, status, requested_by FROM public.expense_requests
--   WHERE status = 'pending' LIMIT 1;

-- Paste your looked-up values here for convenience (reference only):
--   WARGA-UUID            = <PLACEHOLDER>
--   BENDAHARA-UUID        = <PLACEHOLDER>
--   ADMIN-UUID            = <PLACEHOLDER>
--   PENDING-PROFILE-ID    = <PLACEHOLDER>   (status <> 'active')
--   PENDING-PAYMENT-ID    = <PLACEHOLDER>   (status = 'pending')
--   PENDING-BILL-ID       = <PLACEHOLDER>   (status = 'pending_approval')
--   UNTARGETED-BILL-ID    = <PLACEHOLDER>   (target_user_id IS NULL)
--   PENDING-EXPENSE-ID    = <PLACEHOLDER>   (status = 'pending')


-- =============================================================================
-- B1 — Warga updates NON-sensitive profile columns → SUCCEEDS.
--      ¬isBugCondition_R1: the warga touches only nama/no_hp/alamat_lengkap/
--      avatar_url/ktp_url/profile_completed (NONE of status/approved_at/
--      approved_by/rejected_reason). Policy "User dapat update profil sendiri"
--      (final_schema.sql:387-388, USING id = auth.uid()) allows it today, and it
--      MUST still succeed after the fix (the R1 BEFORE UPDATE trigger only
--      guards sensitive columns; the tightened WITH CHECK still permits the
--      owner's own row).
--      Design: Property 2. Requirements 1.2, 1.4.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<WARGA-UUID>","role":"authenticated"}';

  WITH upd AS (
    UPDATE public.profiles
       SET nama = 'Uji Baseline',
           no_hp = '081200000000',
           alamat_lengkap = 'Jl. Baseline No. 1',
           avatar_url = 'https://example.test/avatar.png',
           ktp_url = 'https://example.test/ktp.png',
           profile_completed = true
     WHERE id = '<WARGA-UUID>'
    RETURNING id, nama, profile_completed, status
  )
  SELECT count(*) AS rows_updated,
         (SELECT status FROM upd) AS status_unchanged
  FROM upd;
ROLLBACK;
-- B1: EXPECTED BASELINE (UN-fixed): rows_updated = 1; the non-sensitive columns
--     change and `status` is UNCHANGED by this statement. This MUST stay
--     identical after the fix.
-- B1: OBSERVED BASELINE (____________________________________________________)


-- =============================================================================
-- B2 — Admin updates profiles.status (approve / reject registration) → SUCCEEDS.
--      Mirrors admin.tsx PersetujuanSection.approve (lines 260-266:
--      status='active', approved_at, approved_by) and .reject (lines 274-278:
--      status='rejected', rejected_reason). Allowed today by policy
--      "Admin dapat update semua profil" (final_schema.sql:389-390) and MUST
--      still succeed after the fix (the R1 guard exempts admin/superadmin).
--      Design: Property 2. Requirements 1.2, 1.4.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  -- Approve (PersetujuanSection.approve):
  WITH upd AS (
    UPDATE public.profiles
       SET status = 'active',
           approved_at = now(),
           approved_by = '<ADMIN-UUID>'
     WHERE id = '<PENDING-PROFILE-ID>'
    RETURNING id, status
  )
  SELECT count(*) AS rows_updated, (SELECT status FROM upd) AS new_status FROM upd;
ROLLBACK;

BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  -- Reject (PersetujuanSection.reject):
  WITH upd AS (
    UPDATE public.profiles
       SET status = 'rejected',
           rejected_reason = 'Baseline reject test'
     WHERE id = '<PENDING-PROFILE-ID>'
    RETURNING id, status
  )
  SELECT count(*) AS rows_updated, (SELECT status FROM upd) AS new_status FROM upd;
ROLLBACK;
-- B2: EXPECTED BASELINE (UN-fixed): each block rows_updated = 1, new_status =
--     'active' / 'rejected' respectively. MUST stay identical after the fix.
-- B2: OBSERVED BASELINE (____________________________________________________)


-- =============================================================================
-- B3 — Bendahara verifies a payment → SUCCEEDS (full flow).
--      Mirrors bendahara.tsx VerifikasiSection.verify (lines 274-299):
--        1) UPDATE payments SET status='lunas'/'ditolak', verified_by,
--           verified_at   (policy "Bendahara verifikasi pembayaran",
--           final_schema.sql:439-440)
--        2) on accept, INSERT finance_transactions (policy
--           "Bendahara kelola transaksi", final_schema.sql:445-448)
--        3) INSERT notifications for the payer (policy "Staff kirim notifikasi",
--           final_schema.sql:455-456)
--      All three MUST still succeed after the fix (Property 7 preservation).
--      Design: Property 7. Requirement 4.5.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<BENDAHARA-UUID>","role":"authenticated"}';

  -- Step 1: verify (accept) the payment.
  WITH upd AS (
    UPDATE public.payments
       SET status = 'lunas',
           verified_by = '<BENDAHARA-UUID>',
           verified_at = now()
     WHERE id = '<PENDING-PAYMENT-ID>'
    RETURNING id, status, verified_by, nominal
  )
  SELECT count(*) AS rows_updated, (SELECT status FROM upd) AS new_status FROM upd;

  -- Step 2: record the finance transaction (as the app does on accept).
  WITH ins_tx AS (
    INSERT INTO public.finance_transactions (tipe, kategori, nominal, deskripsi, payment_id, created_by)
    VALUES ('masuk', 'Iuran Warga', 1000,
            'Baseline: pembayaran diverifikasi', '<PENDING-PAYMENT-ID>', '<BENDAHARA-UUID>')
    RETURNING id
  )
  SELECT count(*) AS finance_tx_inserted FROM ins_tx;

  -- Step 3: notify the payer.
  WITH ins_notif AS (
    INSERT INTO public.notifications (user_id, judul, isi, tipe, link)
    VALUES ('<WARGA-UUID>', 'Pembayaran Diverifikasi',
            'Baseline: pembayaran telah diverifikasi bendahara.', 'payment', '/warga')
    RETURNING id
  )
  SELECT count(*) AS notifications_inserted FROM ins_notif;
ROLLBACK;
-- B3: EXPECTED BASELINE (UN-fixed): rows_updated = 1 (status='lunas'),
--     finance_tx_inserted = 1, notifications_inserted = 1. MUST stay identical
--     after the fix. (Reject path is analogous: status='ditolak', no finance tx,
--     one notification.)
-- B3: OBSERVED BASELINE (____________________________________________________)


-- =============================================================================
-- B4 — Admin approves / rejects a bill → SUCCEEDS.
--      Mirrors admin.tsx TagihanApprovalSection.approve (lines 1074-1079:
--      status='approved', approved_by, approved_at) and .reject (lines 1099-1103:
--      status='archived', rejection_reason). Allowed today by policy
--      "Admin approve tagihan" (final_schema.sql:430-432) and MUST still succeed
--      after the fix (Property 4 preservation; the tightened bendahara WITH CHECK
--      does not restrict admin/superadmin).
--      Design: Property 4. Requirements 2.1, 2.3, 2.4.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  -- Approve:
  WITH upd AS (
    UPDATE public.bills
       SET status = 'approved',
           approved_by = '<ADMIN-UUID>',
           approved_at = now()
     WHERE id = '<PENDING-BILL-ID>'
    RETURNING id, status
  )
  SELECT count(*) AS rows_updated, (SELECT status FROM upd) AS new_status FROM upd;
ROLLBACK;

BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  -- Reject (archive with reason):
  WITH upd AS (
    UPDATE public.bills
       SET status = 'archived',
           rejection_reason = 'Baseline reject test'
     WHERE id = '<PENDING-BILL-ID>'
    RETURNING id, status
  )
  SELECT count(*) AS rows_updated, (SELECT status FROM upd) AS new_status FROM upd;
ROLLBACK;
-- B4: EXPECTED BASELINE (UN-fixed): each block rows_updated = 1, new_status =
--     'approved' / 'archived' respectively. MUST stay identical after the fix.
-- B4: OBSERVED BASELINE (____________________________________________________)


-- =============================================================================
-- B5 — activity_logs writes that MUST keep working.
--   B5a: direct client INSERT with user_id = auth.uid() → SUCCEEDS. This mirrors
--        the app's own log writes (e.g. admin.tsx approve_bill/reject_bill at
--        lines 1090-1093 / 1104-1107 use user_id = user?.id = auth.uid()).
--        Allowed today by "Insert log oleh authenticated" WITH CHECK (true)
--        (final_schema.sql:517-518) and MUST still succeed after the fix, whose
--        WITH CHECK (user_id = auth.uid()) accepts self-attributed rows.
--   B5b: log written by a SECURITY DEFINER trigger → SUCCEEDS (bypasses RLS).
--        Approving an expense_request fires handle_expense_request_decision
--        (final_schema.sql:273-325) which inserts an 'approve_expense' log row.
--        This MUST keep working regardless of the R5 INSERT policy change.
--      Design: Property 9. Requirements 5.1, 5.3, 5.4.
-- =============================================================================
-- B5a — self-attributed client insert.
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  WITH ins AS (
    INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
    VALUES ('<ADMIN-UUID>', 'baseline_self_log', 'profiles',
            '{"note":"self-attributed log"}'::jsonb)
    RETURNING id, user_id
  )
  SELECT count(*) AS rows_inserted, (SELECT user_id FROM ins) AS log_owner FROM ins;
ROLLBACK;
-- B5a: EXPECTED BASELINE (UN-fixed): rows_inserted = 1, log_owner = <ADMIN-UUID>
--      (= auth.uid()). MUST stay identical after the fix.
-- B5a: OBSERVED BASELINE (___________________________________________________)

-- B5b — SECURITY DEFINER trigger log (expense approval).
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  -- Approving the expense fires the SECURITY DEFINER trigger, which writes a log.
  UPDATE public.expense_requests
     SET status = 'approved',
         approved_by = '<ADMIN-UUID>'
   WHERE id = '<PENDING-EXPENSE-ID>';

  -- Confirm the trigger wrote the audit log for this expense (bypassing RLS):
  SELECT count(*) AS trigger_logs_written
  FROM public.activity_logs
  WHERE aksi = 'approve_expense'
    AND metadata->>'expense_id' = '<PENDING-EXPENSE-ID>';
ROLLBACK;
-- B5b: EXPECTED BASELINE (UN-fixed): the UPDATE succeeds and
--      trigger_logs_written = 1 — the SECURITY DEFINER trigger logged the
--      decision. MUST stay identical after the fix (the new INSERT WITH CHECK
--      does not apply to SECURITY DEFINER writes).
-- B5b: OBSERVED BASELINE (___________________________________________________)

-- B5-read — SELECT visibility must be unchanged (admin/super: all; bendahara:
--      all; warga: own only). Spot-check as a warga:
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<WARGA-UUID>","role":"authenticated"}';
  -- Should only ever return rows where user_id = the warga (no foreign rows):
  SELECT count(*) AS visible_rows,
         count(*) FILTER (WHERE user_id <> '<WARGA-UUID>') AS foreign_rows_should_be_zero
  FROM public.activity_logs;
ROLLBACK;
-- B5-read: EXPECTED BASELINE (UN-fixed): foreign_rows_should_be_zero = 0. MUST
--      stay identical after the fix. (Repeat as admin → sees all; bendahara →
--      sees all.)
-- B5-read: OBSERVED BASELINE (_______________________________________________)


-- =============================================================================
-- B6 — New-bill notification with target_user_id = NULL → sent to ALL warga.
--      This is the ¬C(X) half of Property 10: when a bill is NOT targeted, the
--      broadcast to every warga is CORRECT and must be preserved. (The fix only
--      changes the TARGETED case, admin.tsx TagihanApprovalSection.approve lines
--      1081-1089, to send to [target_user_id] instead of everyone.)
--      Allowed today by policy "Staff kirim notifikasi" (final_schema.sql:
--      455-456). Run as admin.
--      Design: Property 10. Requirement 6.1.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  -- Recipient set the app fans out to for an UNTARGETED bill (target_user_id NULL):
  SELECT
    (SELECT target_user_id FROM public.bills WHERE id = '<UNTARGETED-BILL-ID>') AS bill_target_should_be_null,
    (SELECT count(*) FROM public.user_roles WHERE role = 'warga')               AS recipients_all_warga;

  -- Optional: reproduce the fan-out insert (rolled back), mirroring approve():
  -- WITH ins AS (
  --   INSERT INTO public.notifications (user_id, judul, isi, tipe, link)
  --   SELECT ur.user_id, 'Tagihan Baru Tersedia',
  --          'Baseline: tagihan untuk semua warga.', 'info', '/warga'
  --   FROM public.user_roles ur WHERE ur.role = 'warga'
  --   RETURNING id
  -- )
  -- SELECT count(*) AS notifications_inserted FROM ins;
ROLLBACK;
-- B6: EXPECTED BASELINE (UN-fixed): bill_target_should_be_null IS NULL and
--     recipients_all_warga = N (every warga). For an untargeted bill this fan-out
--     is CORRECT and MUST stay identical after the fix. (Contrast: for a TARGETED
--     bill the fix reduces recipients to exactly 1 — see 00_reproduce_bugs.sql R6.)
-- B6: OBSERVED BASELINE (____________________________________________________)


-- =============================================================================
-- END — for each Bn, confirm the OBSERVED BASELINE on the un-fixed schema, then
-- re-run every block AFTER applying 20260701000000_security_fixes.sql (Task 6)
-- and assert the outcome is UNCHANGED. Identical results = preservation holds
-- (Properties 2, 4, 7, 9, 10). Any difference is a regression to investigate.
-- =============================================================================

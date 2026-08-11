-- =============================================================================
-- WARGACONNECT — FASE 1 VERIFICATION (Task 6): FIX CHECKING + PRESERVATION CHECKING
-- Spec: .kiro/specs/wargaconnect-critical-fixes/  (design.md → "Fix Checking",
--       "Preservation Checking", "Correctness Properties"; requirements
--       1.1-1.5, 2.1-2.5, 3.1-3.5, 4.1-4.5, 5.1-5.4, 6.1-6.5, 7.3)
--
-- PURPOSE (READ FIRST):
--   This is the POST-FIX verification companion to:
--       00_reproduce_bugs.sql        (Task 0.1 — proves bugs EXIST, pre-fix)
--       01_baseline_preservation.sql (Task 0.2 — records legit ¬C(X) baseline)
--   Run this AFTER applying the Fase 1 fix migration
--       supabase/migrations/20260701000000_security_fixes.sql
--   to CONFIRM:
--     (A) FIX CHECKING     — every bug condition C(X) is now REJECTED / surfaced
--                            as an error / correctly targeted.
--     (B) PRESERVATION     — every legitimate ¬C(X) behavior still works (matches
--                            the Task 0.2 baseline in 01_baseline_preservation.sql).
--     (C) IDEMPOTENCY      — re-running the migration file raises no error (Property 11).
--
-- -----------------------------------------------------------------------------
-- HOW TO RUN (NEW — SELF-SEEDING, NO PLACEHOLDERS TO EDIT):
-- -----------------------------------------------------------------------------
--   1. Apply the migration once (Supabase SQL Editor → paste
--      supabase/migrations/20260701000000_security_fixes.sql → Run). For the
--      IDEMPOTENCY check (Section C / Property 11) paste + Run it a SECOND time —
--      it must complete with no error.
--   2. Paste THIS ENTIRE FILE into the Supabase SQL Editor and press Run. That's it.
--      • The top "SELF-SEED" block resolves real ids from your data into session
--        settings (wc.*) automatically — you do NOT replace any <...-UUID> by hand.
--      • The "SEED REPORT" SELECT prints every resolved id so you can see what was
--        picked and which are empty (empty = that scenario has no data → its block
--        is SKIPPED, not failed).
--      • Read the NOTICES pane for the pass/fail of every Rn / Bn block. Each NOTICE
--        states EXPECTED vs GOT.
--   3. Nothing is ever written to real data: every mutating block runs inside its
--      own sub-transaction that is rolled back, and the whole Section A + B run is
--      additionally wrapped in BEGIN … ROLLBACK.
--
-- -----------------------------------------------------------------------------
-- HOW ROLE SIMULATION WORKS (identical mechanism to 00/01, but scripted):
-- -----------------------------------------------------------------------------
--   PostgREST/Supabase evaluates RLS as the `authenticated` Postgres role while
--   auth.uid() reads the JWT claim `sub`. Inside each DO block we reproduce that:
--       PERFORM set_config('role', 'authenticated', true);
--       PERFORM set_config('request.jwt.claims',
--                          json_build_object('sub', v_uid, 'role','authenticated')::text, true);
--   (is_local = true → scoped to the surrounding transaction.) The helpers
--   is_admin_or_super()/is_bendahara_or_super()/is_staff() are SECURITY DEFINER and
--   resolve the effective role from public.user_roles for that `sub`. At the END of
--   every block we reset with:
--       PERFORM set_config('role', 'none', true);              -- = RESET ROLE
--       PERFORM set_config('request.jwt.claims', '', true);    -- auth.uid() → NULL
--   so seeding / read-only queries between blocks never run as `authenticated`.
--
-- -----------------------------------------------------------------------------
-- HOW SELF-SEEDING PERSISTS + HOW BLOCKS ARE SKIPPED:
-- -----------------------------------------------------------------------------
--   The SELF-SEED block runs FIRST, in autocommit, using set_config(name, value,
--   false) (is_local = false) so the wc.* settings survive into the later
--   BEGIN … ROLLBACK transaction. Every lookup is wrapped in COALESCE(…, '') so a
--   missing row stores '' instead of NULL. Each DO block reads its ids with
--   current_setting('wc.xxx', true) (missing_ok = true → NULL, never errors); if a
--   required id is NULL/'' the block RAISES NOTICE 'SKIP …' and RETURNs instead of
--   failing. This keeps the script runnable on partially-seeded databases.
-- =============================================================================


-- #############################################################################
-- SELF-SEED — resolve real ids into session settings (wc.*). AUTOCOMMIT.
--   Run as the SQL Editor default role (service/superuser) so these lookups
--   bypass RLS and see all rows. NULLIF(…, '')::uuid guards ids that feed later
--   lookups so an empty predecessor never raises a uuid cast error.
-- #############################################################################
SELECT set_config('wc.warga_id',
       COALESCE((SELECT user_id::text FROM public.user_roles
                 WHERE role = 'warga' ORDER BY user_id LIMIT 1), ''), false);

SELECT set_config('wc.other_warga_id',
       COALESCE((SELECT user_id::text FROM public.user_roles
                 WHERE role = 'warga' ORDER BY user_id OFFSET 1 LIMIT 1), ''), false);

SELECT set_config('wc.bendahara_id',
       COALESCE((SELECT user_id::text FROM public.user_roles
                 WHERE role = 'bendahara' ORDER BY user_id LIMIT 1), ''), false);

SELECT set_config('wc.admin_id',
       COALESCE((SELECT user_id::text FROM public.user_roles
                 WHERE role IN ('admin','superadmin') ORDER BY user_id LIMIT 1), ''), false);

-- Any editable bill (used by R2-c update + R3 delete tests):
SELECT set_config('wc.bill_id',
       COALESCE((SELECT id::text FROM public.bills
                 ORDER BY created_at DESC LIMIT 1), ''), false);

-- A bill awaiting approval (R2-b admin approve, B4 admin archive):
SELECT set_config('wc.pending_bill_id',
       COALESCE((SELECT id::text FROM public.bills
                 WHERE status = 'pending_approval' ORDER BY created_at LIMIT 1), ''), false);

-- A rejected payment + its owner (R4-a re-submit, R4-b self-lunas):
SELECT set_config('wc.rejected_payment_id',
       COALESCE((SELECT id::text FROM public.payments
                 WHERE status = 'ditolak' ORDER BY id LIMIT 1), ''), false);
SELECT set_config('wc.rejected_payment_owner',
       COALESCE((SELECT user_id::text FROM public.payments
                 WHERE status = 'ditolak' ORDER BY id LIMIT 1), ''), false);

-- A pending payment + its owner (B3 bendahara verify flow):
SELECT set_config('wc.pending_payment_id',
       COALESCE((SELECT id::text FROM public.payments
                 WHERE status = 'pending' ORDER BY id LIMIT 1), ''), false);
SELECT set_config('wc.pending_payment_owner',
       COALESCE((SELECT user_id::text FROM public.payments
                 WHERE status = 'pending' ORDER BY id LIMIT 1), ''), false);

-- A bill with a specific target (R6 targeted) and a broadcast bill (R6/B6):
SELECT set_config('wc.targeted_bill_id',
       COALESCE((SELECT id::text FROM public.bills
                 WHERE target_user_id IS NOT NULL ORDER BY created_at LIMIT 1), ''), false);
SELECT set_config('wc.untargeted_bill_id',
       COALESCE((SELECT id::text FROM public.bills
                 WHERE target_user_id IS NULL ORDER BY created_at LIMIT 1), ''), false);

-- A complaint owned by a DIFFERENT warga (R3-c / R3-d) and one OWNED by wc.warga_id (R3-e):
SELECT set_config('wc.other_complaint_id',
       COALESCE((SELECT id::text FROM public.complaints
                 WHERE user_id <> NULLIF(current_setting('wc.warga_id', true), '')::uuid
                 ORDER BY id LIMIT 1), ''), false);
SELECT set_config('wc.own_complaint_id',
       COALESCE((SELECT id::text FROM public.complaints
                 WHERE user_id = NULLIF(current_setting('wc.warga_id', true), '')::uuid
                 ORDER BY id LIMIT 1), ''), false);

-- A pending-registration profile (R1-b / B2 admin approve-reject):
SELECT set_config('wc.pending_profile_id',
       COALESCE((SELECT id::text FROM public.profiles
                 WHERE status <> 'active' ORDER BY created_at LIMIT 1), ''), false);

-- A pending expense request (B5b SECURITY DEFINER trigger log):
SELECT set_config('wc.pending_expense_id',
       COALESCE((SELECT id::text FROM public.expense_requests
                 WHERE status = 'pending' ORDER BY created_at LIMIT 1), ''), false);


-- #############################################################################
-- SEED REPORT — what got resolved. Empty ('') = that scenario has no data and its
--   block will be SKIPPED (not failed). No <PLACEHOLDER> to fill in anywhere.
-- #############################################################################
SELECT
  current_setting('wc.warga_id', true)             AS warga_id,
  current_setting('wc.other_warga_id', true)       AS other_warga_id,
  current_setting('wc.bendahara_id', true)         AS bendahara_id,
  current_setting('wc.admin_id', true)             AS admin_id,
  current_setting('wc.bill_id', true)              AS bill_id,
  current_setting('wc.pending_bill_id', true)      AS pending_bill_id,
  current_setting('wc.rejected_payment_id', true)  AS rejected_payment_id,
  current_setting('wc.rejected_payment_owner', true) AS rejected_payment_owner,
  current_setting('wc.pending_payment_id', true)   AS pending_payment_id,
  current_setting('wc.pending_payment_owner', true) AS pending_payment_owner,
  current_setting('wc.targeted_bill_id', true)     AS targeted_bill_id,
  current_setting('wc.untargeted_bill_id', true)   AS untargeted_bill_id,
  current_setting('wc.other_complaint_id', true)   AS other_complaint_id,
  current_setting('wc.own_complaint_id', true)     AS own_complaint_id,
  current_setting('wc.pending_profile_id', true)   AS pending_profile_id,
  current_setting('wc.pending_expense_id', true)   AS pending_expense_id;


-- #############################################################################
-- VERIFICATION RUN — everything below is wrapped in BEGIN … ROLLBACK so NOTHING
--   is ever committed. In addition, every mutating block undoes its own effect via
--   an intentional sentinel exception (ERRCODE 'ZZWC1' / message '__WC_UNDO__') so
--   blocks are INDEPENDENT (a delete in one block can't mask a check in another).
-- #############################################################################
BEGIN;


-- #############################################################################
-- SECTION A — FIX CHECKING
--   design.md → "Fix Checking":
--     FOR ALL input WHERE isBugCondition_Rn(input) DO
--       ASSERT operasi_setelah_fix(input) = ditolak / surfaced-as-error / tertarget-benar
-- #############################################################################


-- =============================================================================
-- R1 — profiles: sensitive-column guard (trigger) rejects warga self-approval;
--      admin may still change status. Property 1. Requirements 1.1, 1.3, 1.5.
-- =============================================================================

-- R1-a: warga self-sets status='active' → MUST be REJECTED by BEFORE UPDATE trigger
--       guard_profiles_sensitive_columns (RAISE EXCEPTION). EXPECTED: error raised.
DO $$
DECLARE
  v_uid  text := current_setting('wc.warga_id', true);
  v_rows int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE NOTICE 'SKIP R1-a: prasyarat data tidak ada (wc.warga_id kosong)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.profiles SET status = 'active' WHERE id = v_uid::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R1-a FAIL: EXPECT error(ditolak trigger), tapi UPDATE berhasil rows=% (regresi!)', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R1-a PASS (ditolak): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R1-b: admin sets status='active' (+approved_at/approved_by) → MUST SUCCEED
--       (trigger exempts admin/superadmin). EXPECTED: rows=1, status='active'.
DO $$
DECLARE
  v_admin  text := current_setting('wc.admin_id', true);
  v_pprof  text := current_setting('wc.pending_profile_id', true);
  v_rows   int;
  v_status text;
BEGIN
  IF v_admin IS NULL OR v_admin = '' OR v_pprof IS NULL OR v_pprof = '' THEN
    RAISE NOTICE 'SKIP R1-b: prasyarat data tidak ada (butuh wc.admin_id & wc.pending_profile_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.profiles
       SET status = 'active', approved_at = now(), approved_by = v_admin::uuid
     WHERE id = v_pprof::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R1-b EXPECT rows=1, status=active; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R1-b FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- R2 — bills: segregation of duties. Property 3. Requirements 2.2, 2.5.
-- =============================================================================

-- R2-a: bendahara sets status='approved' → MUST be REJECTED (bendahara WITH CHECK
--       forbids 'approved'; admin policy needs is_admin_or_super). EXPECTED: error.
DO $$
DECLARE
  v_ben  text := current_setting('wc.bendahara_id', true);
  v_bill text := current_setting('wc.bill_id', true);
  v_rows int;
BEGIN
  IF v_ben IS NULL OR v_ben = '' OR v_bill IS NULL OR v_bill = '' THEN
    RAISE NOTICE 'SKIP R2-a: prasyarat data tidak ada (butuh wc.bendahara_id & wc.bill_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_ben, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.bills
       SET status = 'approved', approved_by = v_ben::uuid, approved_at = now()
     WHERE id = v_bill::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R2-a FAIL: EXPECT RLS/WITH CHECK error, tapi UPDATE berhasil rows=% (regresi!)', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R2-a PASS (ditolak): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R2-b: admin sets status='approved' → MUST SUCCEED. EXPECTED: rows=1, status='approved'.
DO $$
DECLARE
  v_admin text := current_setting('wc.admin_id', true);
  v_pbill text := current_setting('wc.pending_bill_id', true);
  v_rows  int;
  v_status text;
BEGIN
  IF v_admin IS NULL OR v_admin = '' OR v_pbill IS NULL OR v_pbill = '' THEN
    RAISE NOTICE 'SKIP R2-b: prasyarat data tidak ada (butuh wc.admin_id & wc.pending_bill_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.bills
       SET status = 'approved', approved_by = v_admin::uuid, approved_at = now()
     WHERE id = v_pbill::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R2-b EXPECT rows=1, status=approved; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R2-b FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R2-c: bendahara sets status='pending_approval' (non-approval edit) → MUST SUCCEED.
--       EXPECTED: rows=1, status='pending_approval'.
DO $$
DECLARE
  v_ben  text := current_setting('wc.bendahara_id', true);
  v_bill text := current_setting('wc.bill_id', true);
  v_rows int;
  v_status text;
BEGIN
  IF v_ben IS NULL OR v_ben = '' OR v_bill IS NULL OR v_bill = '' THEN
    RAISE NOTICE 'SKIP R2-c: prasyarat data tidak ada (butuh wc.bendahara_id & wc.bill_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_ben, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.bills
       SET status = 'pending_approval'
     WHERE id = v_bill::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R2-c EXPECT rows=1, status=pending_approval; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R2-c FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- R3 — bills / complaints DELETE policies. Property 5. Requirements 3.1-3.5.
-- =============================================================================

-- R3-a: bendahara DELETE bill → MUST delete exactly 1 row (new DELETE policy).
DO $$
DECLARE
  v_ben  text := current_setting('wc.bendahara_id', true);
  v_bill text := current_setting('wc.bill_id', true);
  v_rows int;
BEGIN
  IF v_ben IS NULL OR v_ben = '' OR v_bill IS NULL OR v_bill = '' THEN
    RAISE NOTICE 'SKIP R3-a: prasyarat data tidak ada (butuh wc.bendahara_id & wc.bill_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_ben, 'role','authenticated')::text, true);
  BEGIN
    DELETE FROM public.bills WHERE id = v_bill::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R3-a EXPECT rows_deleted=1; GOT rows_deleted=%', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R3-a FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R3-b: warga DELETE bill → MUST delete 0 rows (no DELETE policy for warga; RLS blocks).
DO $$
DECLARE
  v_uid  text := current_setting('wc.warga_id', true);
  v_bill text := current_setting('wc.bill_id', true);
  v_rows int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' OR v_bill IS NULL OR v_bill = '' THEN
    RAISE NOTICE 'SKIP R3-b: prasyarat data tidak ada (butuh wc.warga_id & wc.bill_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  BEGIN
    DELETE FROM public.bills WHERE id = v_bill::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R3-b EXPECT rows_deleted=0 (RLS block); GOT rows_deleted=%', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R3-b note (error): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R3-c: admin DELETE complaint → MUST SUCCEED (1 row) via is_admin_or_super branch.
DO $$
DECLARE
  v_admin text := current_setting('wc.admin_id', true);
  v_comp  text := current_setting('wc.other_complaint_id', true);
  v_rows  int;
BEGIN
  IF v_admin IS NULL OR v_admin = '' OR v_comp IS NULL OR v_comp = '' THEN
    RAISE NOTICE 'SKIP R3-c: prasyarat data tidak ada (butuh wc.admin_id & wc.other_complaint_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  BEGIN
    DELETE FROM public.complaints WHERE id = v_comp::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R3-c EXPECT rows_deleted=1; GOT rows_deleted=%', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R3-c FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R3-d: warga DELETE ANOTHER warga's complaint → MUST delete 0 rows (only own).
DO $$
DECLARE
  v_uid  text := current_setting('wc.warga_id', true);
  v_comp text := current_setting('wc.other_complaint_id', true);
  v_rows int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' OR v_comp IS NULL OR v_comp = '' THEN
    RAISE NOTICE 'SKIP R3-d: prasyarat data tidak ada (butuh wc.warga_id & wc.other_complaint_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  BEGIN
    DELETE FROM public.complaints WHERE id = v_comp::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R3-d EXPECT rows_deleted=0 (keluhan milik orang lain diblokir); GOT rows_deleted=%', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R3-d note (error): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R3-e (positive): warga DELETE their OWN complaint → MUST delete 1 row.
DO $$
DECLARE
  v_uid  text := current_setting('wc.warga_id', true);
  v_comp text := current_setting('wc.own_complaint_id', true);
  v_rows int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' OR v_comp IS NULL OR v_comp = '' THEN
    RAISE NOTICE 'SKIP R3-e: prasyarat data tidak ada (butuh wc.warga_id & wc.own_complaint_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  BEGIN
    DELETE FROM public.complaints WHERE id = v_comp::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R3-e EXPECT rows_deleted=1 (keluhan milik sendiri); GOT rows_deleted=%', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R3-e FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- R4 — payments: warga re-submit. Property 6. Requirements 4.1-4.4.
-- =============================================================================

-- R4-a: warga updates own 'ditolak' payment → 'pending' (re-upload) → MUST SUCCEED.
--       EXPECTED: rows=1, status='pending'.
DO $$
DECLARE
  v_owner text := current_setting('wc.rejected_payment_owner', true);
  v_pid   text := current_setting('wc.rejected_payment_id', true);
  v_rows  int;
  v_status text;
BEGIN
  IF v_owner IS NULL OR v_owner = '' OR v_pid IS NULL OR v_pid = '' THEN
    RAISE NOTICE 'SKIP R4-a: prasyarat data tidak ada (butuh pembayaran status=ditolak → wc.rejected_payment_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_owner, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.payments
       SET status = 'pending', catatan = 'kirim ulang bukti (verify)'
     WHERE id = v_pid::uuid AND user_id = v_owner::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R4-a EXPECT rows=1, status=pending; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R4-a FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R4-b: warga self-sets own payment → 'lunas' → MUST be REJECTED (WITH CHECK status='pending').
DO $$
DECLARE
  v_owner text := current_setting('wc.rejected_payment_owner', true);
  v_pid   text := current_setting('wc.rejected_payment_id', true);
  v_rows  int;
BEGIN
  IF v_owner IS NULL OR v_owner = '' OR v_pid IS NULL OR v_pid = '' THEN
    RAISE NOTICE 'SKIP R4-b: prasyarat data tidak ada (butuh wc.rejected_payment_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_owner, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.payments
       SET status = 'lunas'
     WHERE id = v_pid::uuid AND user_id = v_owner::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R4-b FAIL: EXPECT WITH CHECK/RLS error, tapi UPDATE berhasil rows=% (regresi!)', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R4-b PASS (ditolak): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R4-c: warga updates ANOTHER warga's payment → MUST affect 0 rows (USING user_id=auth.uid()).
DO $$
DECLARE
  v_other text := current_setting('wc.other_warga_id', true);
  v_owner text := current_setting('wc.rejected_payment_owner', true);
  v_pid   text := current_setting('wc.rejected_payment_id', true);
  v_rows  int;
BEGIN
  IF v_other IS NULL OR v_other = '' OR v_pid IS NULL OR v_pid = '' OR v_owner IS NULL OR v_owner = '' THEN
    RAISE NOTICE 'SKIP R4-c: prasyarat data tidak ada (butuh wc.other_warga_id & wc.rejected_payment_id)';
    RETURN;
  END IF;
  IF v_other = v_owner THEN
    RAISE NOTICE 'SKIP R4-c: wc.other_warga_id sama dengan pemilik pembayaran (butuh warga berbeda)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_other, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.payments
       SET status = 'pending', catatan = 'mencoba ubah milik orang lain'
     WHERE id = v_pid::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R4-c EXPECT rows=0 (baris milik orang lain tak terlihat USING); GOT rows=%', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R4-c note (error): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- R5 — activity_logs: anti-forgery of user_id. Property 8. Requirements 5.1, 5.2.
-- =============================================================================

-- R5-a: warga inserts a log with user_id = ADMIN (forgery) → MUST be REJECTED
--       (WITH CHECK user_id = auth.uid()).
DO $$
DECLARE
  v_uid   text := current_setting('wc.warga_id', true);
  v_admin text := current_setting('wc.admin_id', true);
  v_rows  int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' OR v_admin IS NULL OR v_admin = '' THEN
    RAISE NOTICE 'SKIP R5-a: prasyarat data tidak ada (butuh wc.warga_id & wc.admin_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  BEGIN
    INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
    VALUES (v_admin::uuid, 'forged_action', 'profiles',
            '{"note":"spoof attempt (verify)"}'::jsonb);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R5-a FAIL: EXPECT WITH CHECK/RLS error, tapi INSERT berhasil rows=% (regresi!)', v_rows;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R5-a PASS (ditolak): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- R5-b: warga inserts a self-attributed log (user_id = self) → MUST SUCCEED.
DO $$
DECLARE
  v_uid  text := current_setting('wc.warga_id', true);
  v_rows int;
  v_owner uuid;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE NOTICE 'SKIP R5-b: prasyarat data tidak ada (butuh wc.warga_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  BEGIN
    INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
    VALUES (v_uid::uuid, 'self_action', 'profiles',
            '{"note":"self-attributed (verify)"}'::jsonb)
    RETURNING user_id INTO v_owner;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'R5-b EXPECT rows=1, log_owner=self; GOT rows=%, log_owner=%', v_rows, v_owner;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'R5-b FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- R6 — targeted-bill notifications (APP-LEVEL fix in admin.tsx). Property 10.
--      Requirements 6.1-6.5. The migration does NOT change notification behavior;
--      the fixed approve() picks recipients by target_user_id. This block only
--      COUNTS the intended recipient set (read-only; RLS-bypassing counts give the
--      true recipient set) so you can cross-check what the app should send.
-- =============================================================================
DO $$
DECLARE
  v_tbill   text := current_setting('wc.targeted_bill_id', true);
  v_ubill   text := current_setting('wc.untargeted_bill_id', true);
  v_target  uuid;
  v_warga_n int;
BEGIN
  SELECT count(*) INTO v_warga_n FROM public.user_roles WHERE role = 'warga';

  IF v_tbill IS NULL OR v_tbill = '' THEN
    RAISE NOTICE 'SKIP R6 (targeted): tidak ada tagihan dgn target_user_id (wc.targeted_bill_id kosong)';
  ELSE
    SELECT target_user_id INTO v_target FROM public.bills WHERE id = v_tbill::uuid;
    RAISE NOTICE 'R6 targeted: bill_target=%, EXPECT recipients_after_fix=1', v_target;
  END IF;

  IF v_ubill IS NULL OR v_ubill = '' THEN
    RAISE NOTICE 'SKIP R6 (untargeted): tidak ada tagihan broadcast (wc.untargeted_bill_id kosong)';
  ELSE
    SELECT target_user_id INTO v_target FROM public.bills WHERE id = v_ubill::uuid;
    RAISE NOTICE 'R6 untargeted: bill_target=% (harus NULL), EXPECT recipients_after_fix=N=% (semua warga)',
                 v_target, v_warga_n;
  END IF;
END $$;
-- R6 EXPECTED: targeted → app inserts exactly 1 notifications row (target_user_id);
--   untargeted → N rows (all warga). Optional live cross-check after approving via UI:
--     SELECT count(*) FROM public.notifications
--     WHERE judul = 'Tagihan Baru Tersedia' AND isi LIKE '%<judul-tagihan>%';
--   (targeted → 1 ; untargeted → N). NB: '<judul-tagihan>' is only an illustrative
--   comment for the optional manual query — nothing to edit for the automated run.


-- #############################################################################
-- SECTION B — PRESERVATION CHECKING
--   design.md → "Preservation Checking":
--     FOR ALL input WHERE NOT isBugCondition_Rn(input) DO
--       ASSERT perilaku_setelah_fix(input) = perilaku_sebelum_fix(input)
--   Each block MUST match the OBSERVED BASELINE recorded in
--   01_baseline_preservation.sql (Task 0.2). (Bn labels map 1:1 to that file.)
-- #############################################################################


-- =============================================================================
-- B1 — Warga updates NON-sensitive profile columns → still SUCCEEDS.
--      Property 2. Requirements 1.2, 1.4. (Trigger only guards sensitive cols.)
-- =============================================================================
DO $$
DECLARE
  v_uid    text := current_setting('wc.warga_id', true);
  v_rows   int;
  v_status text;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE NOTICE 'SKIP B1: prasyarat data tidak ada (butuh wc.warga_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.profiles
       SET nama = 'Uji Verifikasi',
           no_hp = '081200000001',
           alamat_lengkap = 'Jl. Verifikasi No. 1',
           avatar_url = 'https://example.test/avatar2.png',
           ktp_url = 'https://example.test/ktp2.png',
           profile_completed = true
     WHERE id = v_uid::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'B1 EXPECT rows=1, status UNCHANGED; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'B1 FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- B2 — Admin approves / rejects a registration (profiles.status) → SUCCEEDS.
--      Property 2. Requirements 1.2, 1.4.
-- =============================================================================
DO $$
DECLARE
  v_admin  text := current_setting('wc.admin_id', true);
  v_pprof  text := current_setting('wc.pending_profile_id', true);
  v_rows   int;
  v_status text;
BEGIN
  IF v_admin IS NULL OR v_admin = '' OR v_pprof IS NULL OR v_pprof = '' THEN
    RAISE NOTICE 'SKIP B2: prasyarat data tidak ada (butuh wc.admin_id & wc.pending_profile_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  -- approve
  BEGIN
    UPDATE public.profiles
       SET status = 'active', approved_at = now(), approved_by = v_admin::uuid
     WHERE id = v_pprof::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'B2-approve EXPECT rows=1, status=active; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'B2-approve FAIL (error tak terduga): %', SQLERRM;
  END;
  -- reject (independent: previous change was undone by the sentinel)
  BEGIN
    UPDATE public.profiles
       SET status = 'rejected', rejected_reason = 'Verify reject test'
     WHERE id = v_pprof::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'B2-reject EXPECT rows=1, status=rejected; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'B2-reject FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- B3 — Bendahara verifies a payment (full flow) → SUCCEEDS.
--      Property 7. Requirement 4.5. (R4 policy must NOT block bendahara verify.)
-- =============================================================================
DO $$
DECLARE
  v_ben   text := current_setting('wc.bendahara_id', true);
  v_pid   text := current_setting('wc.pending_payment_id', true);
  v_payer text := current_setting('wc.pending_payment_owner', true);
  v_rows  int;
  v_status text;
  v_tx    int;
  v_notif int;
BEGIN
  IF v_ben IS NULL OR v_ben = '' OR v_pid IS NULL OR v_pid = '' OR v_payer IS NULL OR v_payer = '' THEN
    RAISE NOTICE 'SKIP B3: prasyarat data tidak ada (butuh wc.bendahara_id, wc.pending_payment_id, wc.pending_payment_owner)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_ben, 'role','authenticated')::text, true);
  BEGIN
    -- Step 1: verify (accept)
    UPDATE public.payments
       SET status = 'lunas', verified_by = v_ben::uuid, verified_at = now()
     WHERE id = v_pid::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;

    -- Step 2: record finance transaction
    INSERT INTO public.finance_transactions (tipe, kategori, nominal, deskripsi, payment_id, created_by)
    VALUES ('masuk', 'Iuran Warga', 1000,
            'Verify: pembayaran diverifikasi', v_pid::uuid, v_ben::uuid);
    GET DIAGNOSTICS v_tx = ROW_COUNT;

    -- Step 3: notify the payer
    INSERT INTO public.notifications (user_id, judul, isi, tipe, link)
    VALUES (v_payer::uuid, 'Pembayaran Diverifikasi',
            'Verify: pembayaran telah diverifikasi bendahara.', 'payment', '/warga');
    GET DIAGNOSTICS v_notif = ROW_COUNT;

    RAISE NOTICE 'B3 EXPECT payment rows=1 (status=lunas), finance_tx=1, notif=1; GOT rows=% (status=%), finance_tx=%, notif=%',
                 v_rows, v_status, v_tx, v_notif;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'B3 FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- B4 — Admin approves / rejects a bill → SUCCEEDS. Property 4. Req 2.1, 2.3, 2.4.
--      (Approve path validated in R2-b → 'approved'; here the archive/reject path.)
-- =============================================================================
DO $$
DECLARE
  v_admin text := current_setting('wc.admin_id', true);
  v_pbill text := current_setting('wc.pending_bill_id', true);
  v_rows  int;
  v_status text;
BEGIN
  IF v_admin IS NULL OR v_admin = '' OR v_pbill IS NULL OR v_pbill = '' THEN
    RAISE NOTICE 'SKIP B4: prasyarat data tidak ada (butuh wc.admin_id & wc.pending_bill_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.bills
       SET status = 'archived', rejection_reason = 'Verify reject test'
     WHERE id = v_pbill::uuid
    RETURNING status INTO v_status;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'B4 EXPECT rows=1, status=archived; GOT rows=%, status=%', v_rows, v_status;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'B4 FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- B5 — activity_logs writes / reads that MUST keep working.
--      Property 9. Requirements 5.1, 5.3, 5.4.
-- =============================================================================

-- B5a — self-attributed client insert (admin) → SUCCEEDS.
DO $$
DECLARE
  v_admin text := current_setting('wc.admin_id', true);
  v_rows  int;
  v_owner uuid;
BEGIN
  IF v_admin IS NULL OR v_admin = '' THEN
    RAISE NOTICE 'SKIP B5a: prasyarat data tidak ada (butuh wc.admin_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  BEGIN
    INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
    VALUES (v_admin::uuid, 'verify_self_log', 'profiles',
            '{"note":"self-attributed (verify)"}'::jsonb)
    RETURNING user_id INTO v_owner;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE 'B5a EXPECT rows=1, log_owner=admin; GOT rows=%, log_owner=%', v_rows, v_owner;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'B5a FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- B5b — SECURITY DEFINER trigger log (expense approval) → SUCCEEDS, bypasses the
--       tightened INSERT WITH CHECK. EXPECTED: update ok AND trigger_logs_written=1.
DO $$
DECLARE
  v_admin text := current_setting('wc.admin_id', true);
  v_exp   text := current_setting('wc.pending_expense_id', true);
  v_rows  int;
  v_logs  int;
BEGIN
  IF v_admin IS NULL OR v_admin = '' OR v_exp IS NULL OR v_exp = '' THEN
    RAISE NOTICE 'SKIP B5b: prasyarat data tidak ada (butuh wc.admin_id & wc.pending_expense_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  BEGIN
    UPDATE public.expense_requests
       SET status = 'approved', approved_by = v_admin::uuid
     WHERE id = v_exp::uuid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;

    SELECT count(*) INTO v_logs
    FROM public.activity_logs
    WHERE aksi = 'approve_expense'
      AND metadata->>'expense_id' = v_exp;

    RAISE NOTICE 'B5b EXPECT update rows=1 AND trigger_logs_written=1; GOT rows=%, trigger_logs_written=%',
                 v_rows, v_logs;
    RAISE EXCEPTION USING ERRCODE = 'ZZWC1', MESSAGE = '__WC_UNDO__';
  EXCEPTION
    WHEN SQLSTATE 'ZZWC1' THEN NULL;
    WHEN others THEN RAISE NOTICE 'B5b FAIL (error tak terduga): %', SQLERRM;
  END;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- B5-read — SELECT visibility unchanged (warga sees only own rows).
DO $$
DECLARE
  v_uid     text := current_setting('wc.warga_id', true);
  v_visible int;
  v_foreign int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE NOTICE 'SKIP B5-read: prasyarat data tidak ada (butuh wc.warga_id)';
    RETURN;
  END IF;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
                     json_build_object('sub', v_uid, 'role','authenticated')::text, true);
  SELECT count(*), count(*) FILTER (WHERE user_id <> v_uid::uuid)
    INTO v_visible, v_foreign
  FROM public.activity_logs;
  RAISE NOTICE 'B5-read EXPECT foreign_rows=0 (warga hanya lihat miliknya); GOT visible=%, foreign_rows=%',
               v_visible, v_foreign;
  PERFORM set_config('role', 'none', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;


-- =============================================================================
-- B6 — New-bill notification with target_user_id = NULL → broadcast to ALL warga.
--      Property 10. Requirement 6.1. (¬C(X) half — fix only changes targeted.)
-- =============================================================================
DO $$
DECLARE
  v_ubill   text := current_setting('wc.untargeted_bill_id', true);
  v_target  uuid;
  v_warga_n int;
BEGIN
  IF v_ubill IS NULL OR v_ubill = '' THEN
    RAISE NOTICE 'SKIP B6: prasyarat data tidak ada (butuh wc.untargeted_bill_id)';
    RETURN;
  END IF;
  SELECT target_user_id INTO v_target FROM public.bills WHERE id = v_ubill::uuid;
  SELECT count(*) INTO v_warga_n FROM public.user_roles WHERE role = 'warga';
  RAISE NOTICE 'B6 EXPECT bill_target IS NULL AND recipients=N; GOT bill_target=%, recipients_all_warga=%',
               v_target, v_warga_n;
END $$;


-- #############################################################################
-- END OF VERIFICATION RUN — discard everything (nothing is committed).
-- #############################################################################
ROLLBACK;


-- #############################################################################
-- SECTION C — IDEMPOTENCY (Property 11 / Requirement 7.3)
-- #############################################################################
--
--   The Fase 1 migration is written to be idempotent
--   (DROP ... IF EXISTS / CREATE OR REPLACE / CREATE INDEX IF NOT EXISTS /
--    DROP TRIGGER IF EXISTS before CREATE TRIGGER). To verify:
--
--     1. Apply supabase/migrations/20260701000000_security_fixes.sql once.
--     2. Apply the SAME file a SECOND time.
--
--   EXPECTED: the second run completes with NO error and NO duplicate objects.
--   (There is no SQL to paste here — it is a re-run of the migration file itself.
--    Record PASS when the second execution finishes cleanly.)
--
--   Optional spot-checks after the (re-)run confirm the fixed objects exist:
--     -- Trigger present exactly once:
--     SELECT tgname FROM pg_trigger
--     WHERE tgrelid = 'public.profiles'::regclass
--       AND tgname = 'trg_profiles_guard_sensitive';
--     -- Policies present with the expected commands:
--     SELECT polname, polcmd FROM pg_policy
--     WHERE polrelid IN ('public.bills'::regclass, 'public.complaints'::regclass,
--                        'public.payments'::regclass, 'public.activity_logs'::regclass,
--                        'public.profiles'::regclass)
--     ORDER BY polrelid::regclass::text, polname;
--     -- Indexes present:
--     SELECT indexname FROM pg_indexes
--     WHERE schemaname = 'public' AND indexname LIKE 'idx_%'
--     ORDER BY indexname;


-- #############################################################################
-- MANUAL RUN CHECKLIST (tick each box)
-- #############################################################################
--
-- PRECONDITION: Task 0.1 (00_reproduce_bugs.sql) and Task 0.2
-- (01_baseline_preservation.sql) already run on the UN-FIXED schema and their
-- results recorded. This file is now SELF-SEEDING — there is NOTHING to fill in.
--
-- [ ] Step 1 — Apply the migration ONCE:
--        Supabase SQL Editor → paste supabase/migrations/20260701000000_security_fixes.sql → Run.
--
-- [ ] Step 2 — IDEMPOTENCY (Section C): paste + Run the SAME migration file a
--        SECOND time → completes with NO error. (Property 11 / Req 7.3)
--
-- [ ] Step 3 — Run THIS file (paste whole → Run). Read the SEED REPORT row, then
--        read the NOTICES pane. Each NOTICE prints EXPECT vs GOT (empty seed value
--        ⇒ that block prints SKIP, which is not a failure — it just means your DB
--        has no data for that scenario).
--
--        FIX CHECKING (Section A):
--        [ ] R1-a warga status='active'        → PASS (ditolak, trigger error)
--        [ ] R1-b admin  status='active'        → rows=1, status=active
--        [ ] R2-a bendahara status='approved'   → PASS (ditolak, WITH CHECK)
--        [ ] R2-b admin status='approved'       → rows=1, status=approved
--        [ ] R2-c bendahara 'pending_approval'  → rows=1, status=pending_approval
--        [ ] R3-a bendahara DELETE bill         → rows_deleted=1
--        [ ] R3-b warga DELETE bill             → rows_deleted=0
--        [ ] R3-c admin DELETE complaint        → rows_deleted=1
--        [ ] R3-d warga DELETE foreign complaint→ rows_deleted=0
--        [ ] R3-e warga DELETE own complaint    → rows_deleted=1
--        [ ] R4-a warga ditolak→pending         → rows=1, status=pending
--        [ ] R4-b warga →lunas                  → PASS (ditolak, WITH CHECK)
--        [ ] R4-c warga updates foreign payment → rows=0
--        [ ] R5-a warga forges user_id=admin    → PASS (ditolak, WITH CHECK)
--        [ ] R5-b warga self-attributed log     → rows=1, log_owner=self
--        [ ] R6   targeted → 1 recipient; NULL → N recipients
--
--        PRESERVATION (Section B), each must EQUAL the Task 0.2 baseline:
--        [ ] B1 warga non-sensitive profile update → rows=1, status unchanged
--        [ ] B2 admin approve/reject profile       → each rows=1 (active / rejected)
--        [ ] B3 bendahara verify payment (3 steps) → 1 / 1 / 1
--        [ ] B4 admin approve/reject bill          → rows=1 (archived)
--        [ ] B5a self-attributed log               → rows=1
--        [ ] B5b SECURITY DEFINER trigger log      → trigger_logs_written=1
--        [ ] B5-read warga visibility              → foreign_rows=0
--        [ ] B6 untargeted broadcast               → target NULL, recipients=N
--
-- RESULT: all Section A blocks behave as [reject]/[allow]/[block]/[target] AND
--         all Section B blocks equal the baseline  ⇒  Fase 1 verified
--         (Properties 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11).
-- =============================================================================


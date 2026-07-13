-- =============================================================================
-- WARGACONNECT — EXPLORATORY BUG CONDITION REPRODUCTION (Task 0.1)
-- Spec: .kiro/specs/wargaconnect-critical-fixes/  (design.md → "Exploratory Bug
--       Condition Checking", "Bug Details"; requirements 1.1,1.3,2.2,3.2,3.3,
--       4.4,5.2,6.2)
--
-- PURPOSE (READ FIRST):
--   These scripts REPRODUCE the security/silent-failure bugs on the CURRENTLY
--   UN-FIXED schema (supabase/migrations/20260628000000_final_schema.sql).
--   The goal is to CONFIRM each bug EXISTS — NOT to fix it. Do NOT apply the
--   Task-1 fix migration (20260701000000_security_fixes.sql) before running these,
--   otherwise the "expected counterexamples" below will no longer appear.
--
-- HOW TO RUN (MANUAL — there is no automated DB executor):
--   1. Open the Supabase SQL Editor (or psql) against your project.
--   2. For each scenario, replace the <PLACEHOLDER-UUID> tokens with real ids
--      from your own data (see the "SEED / LOOKUP" helper block below).
--   3. Run one scenario block at a time and compare the observed result with the
--      "-- Rn: EXPECTED COUNTEREXAMPLE" comment. A match confirms the bug.
--
-- HOW ROLE SIMULATION WORKS:
--   PostgREST/Supabase evaluates RLS as the `authenticated` Postgres role while
--   `auth.uid()` reads the JWT claim `sub`. We reproduce that here with:
--       SET LOCAL role authenticated;
--       SET LOCAL request.jwt.claims = '{"sub":"<uuid>","role":"authenticated"}';
--   The helper functions is_admin_or_super()/is_bendahara_or_super()/is_staff()
--   are SECURITY DEFINER and resolve the *effective* role by looking up
--   public.user_roles for that `sub`. So the actor's ROLE is determined by the
--   rows in user_roles for the sub you inject — pick a sub whose user_roles row
--   is warga / bendahara / admin as required by each scenario.
--
--   IMPORTANT: run each scenario inside its own transaction and ROLLBACK so the
--   exploration never mutates real data. RESET everything between blocks.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- SEED / LOOKUP — collect the ids you'll paste into the scenarios below.
-- Run these as a superuser / service role (bypasses RLS) to find real ids.
-- -----------------------------------------------------------------------------
-- A warga (self-approval victim):
--   SELECT ur.user_id AS warga_id
--   FROM public.user_roles ur WHERE ur.role = 'warga' LIMIT 1;
-- A second, different warga (cross-user negative test):
--   SELECT ur.user_id AS other_warga_id
--   FROM public.user_roles ur WHERE ur.role = 'warga' OFFSET 1 LIMIT 1;
-- A bendahara:
--   SELECT ur.user_id AS bendahara_id
--   FROM public.user_roles ur WHERE ur.role = 'bendahara' LIMIT 1;
-- An admin (or superadmin):
--   SELECT ur.user_id AS admin_id
--   FROM public.user_roles ur WHERE ur.role IN ('admin','superadmin') LIMIT 1;
-- A bill owned/created by the bendahara above (R2), and its id (R3):
--   SELECT id AS bill_id, status, target_user_id, created_by
--   FROM public.bills ORDER BY created_at DESC LIMIT 5;
-- A payment belonging to the warga above that is 'ditolak' (R4):
--   SELECT id AS payment_id, user_id, status FROM public.payments
--   WHERE user_id = '<WARGA-UUID>' AND status = 'ditolak' LIMIT 1;
-- A bill with a SPECIFIC target_user_id for the notification test (R6):
--   SELECT id AS targeted_bill_id, target_user_id FROM public.bills
--   WHERE target_user_id IS NOT NULL LIMIT 1;

-- Paste your looked-up values here for convenience (used as reference only):
--   WARGA-UUID          = <PLACEHOLDER>
--   OTHER-WARGA-UUID    = <PLACEHOLDER>
--   BENDAHARA-UUID      = <PLACEHOLDER>
--   ADMIN-UUID          = <PLACEHOLDER>
--   BILL-BY-BENDAHARA   = <PLACEHOLDER>
--   REJECTED-PAYMENT-ID = <PLACEHOLDER>
--   TARGETED-BILL-ID    = <PLACEHOLDER>  (has non-null target_user_id)


-- =============================================================================
-- R1 — profiles UPDATE has no WITH CHECK on sensitive columns.
--      Policy "User dapat update profil sendiri" (final_schema.sql:387-388) is
--      USING (id = auth.uid()) with NO WITH CHECK. A warga can self-activate.
--      Design: isBugCondition_R1. Requirement 1.1, 1.3.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<WARGA-UUID>","role":"authenticated"}';

  -- Warga tries to self-approve their own account:
  UPDATE public.profiles
     SET status = 'active'
   WHERE id = '<WARGA-UUID>';

  -- Inspect the row (still inside the txn):
  SELECT id, status FROM public.profiles WHERE id = '<WARGA-UUID>';
ROLLBACK;
-- R1: EXPECTED COUNTEREXAMPLE (UN-fixed): the UPDATE SUCCEEDS and the SELECT
--     shows status = 'active' — a warga activated their own account with no
--     admin approval. (After Task-1 fix: the UPDATE is REJECTED by the
--     BEFORE UPDATE trigger guard_profiles_sensitive_columns.)
-- R1 (positive/preservation sanity): repeating with a non-sensitive column,
--     e.g. SET nama = 'Uji', still succeeds both before AND after the fix.


-- =============================================================================
-- R2 — bills UPDATE has no WITH CHECK → no segregation of duties.
--      Policy "Bendahara update tagihan" (final_schema.sql:427-429) is
--      USING (is_bendahara_or_super(auth.uid())) with NO WITH CHECK, so a
--      bendahara can self-approve their own bill.
--      Design: isBugCondition_R2. Requirement 2.2.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<BENDAHARA-UUID>","role":"authenticated"}';

  -- Bendahara tries to approve a bill (should be admin-only):
  UPDATE public.bills
     SET status = 'approved',
         approved_by = '<BENDAHARA-UUID>',
         approved_at = now()
   WHERE id = '<BILL-BY-BENDAHARA>';

  SELECT id, status, approved_by FROM public.bills WHERE id = '<BILL-BY-BENDAHARA>';
ROLLBACK;
-- R2: EXPECTED COUNTEREXAMPLE (UN-fixed): the UPDATE SUCCEEDS and status =
--     'approved' — the bendahara approved a bill without admin sign-off,
--     breaking segregation of duties. (After fix: the bendahara policy's
--     WITH CHECK status <> 'approved' rejects it; only admin can approve.)


-- =============================================================================
-- R3 — bills / complaints have NO DELETE policy → RLS silently blocks DELETE.
--      There is no "FOR DELETE" policy for bills or complaints in
--      final_schema.sql (only SELECT/INSERT/UPDATE exist). RLS denies the
--      delete, so 0 rows are removed and NO error is raised.
--      Design: isBugCondition_R3. Requirement 3.2, 3.3.
--
--      UI code path (silent-failure half of the bug):
--        src/routes/bendahara.tsx  TagihanSection.remove()  (lines 582-588):
--          const { error } = await supabase.from("bills").delete().eq("id", b.id);
--          if (error) { toast.error(error.message); return; }
--          toast.success("Tagihan dihapus");   <-- shown even when 0 rows deleted
--        The handler only checks `error`; it never checks how many rows were
--        deleted, so a 0-row DELETE is reported to the user as success.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<BENDAHARA-UUID>","role":"authenticated"}';

  -- Attempt to delete a bill as bendahara, then report affected row count:
  WITH del AS (
    DELETE FROM public.bills WHERE id = '<BILL-BY-BENDAHARA>' RETURNING id
  )
  SELECT count(*) AS rows_deleted FROM del;
ROLLBACK;
-- R3: EXPECTED COUNTEREXAMPLE (UN-fixed): rows_deleted = 0 and NO error is
--     raised. Combined with the UI above, the user sees "Tagihan dihapus"
--     while the row still exists — a silent failure. (After fix: the new
--     DELETE policy allows bendahara/super to delete → rows_deleted = 1, and
--     the UI is updated to treat 0 rows as an error.)
--
-- R3 (complaints variant): as a warga, DELETE a complaint owned by ANOTHER
--     warga → also 0 rows (blocked). As admin/super after fix → deletes.
--   Example:
--   BEGIN;
--     SET LOCAL role authenticated;
--     SET LOCAL request.jwt.claims = '{"sub":"<WARGA-UUID>","role":"authenticated"}';
--     WITH del AS (DELETE FROM public.complaints WHERE user_id <> '<WARGA-UUID>' RETURNING id)
--     SELECT count(*) AS rows_deleted FROM del;
--   ROLLBACK;


-- =============================================================================
-- R4 — payments has NO UPDATE policy for warga → re-submit is silently blocked.
--      final_schema.sql payments policies: INSERT for warga (line 437-438) and
--      UPDATE only for bendahara (line 439-440). A warga UPDATE to re-upload a
--      rejected proof matches NO policy → 0 rows, no error.
--      Design: isBugCondition_R4. Requirement 4.4.
--
--      UI code path (silent-failure half of the bug):
--        src/routes/warga.tsx  UploadBuktiDialog.submit()  (lines 388-392):
--          if (existing) {
--            const { error } = await supabase.from("payments").update({
--              nominal, bukti_url, catatan, status: "pending",
--            }).eq("id", existing.id);
--            if (error) throw error;   <-- error is null on a 0-row update
--          }
--        Then toast.success("Bukti dikirim"). Because only `error` is checked
--        (never the affected row count), the 0-row update is reported as success.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<WARGA-UUID>","role":"authenticated"}';

  -- Warga tries to re-submit a previously rejected payment (their own row):
  WITH upd AS (
    UPDATE public.payments
       SET status = 'pending', catatan = 'kirim ulang bukti'
     WHERE id = '<REJECTED-PAYMENT-ID>'
       AND user_id = '<WARGA-UUID>'
    RETURNING id
  )
  SELECT count(*) AS rows_updated FROM upd;
ROLLBACK;
-- R4: EXPECTED COUNTEREXAMPLE (UN-fixed): rows_updated = 0 and NO error. The
--     payment stays 'ditolak', yet the UI shows "Bukti dikirim" — silent
--     failure; the warga can never re-submit. (After fix: the new
--     "Warga kirim ulang pembayaran" UPDATE policy allows own ditolak/pending
--     rows → 'pending' → rows_updated = 1, and the UI treats 0 rows as error.)
-- R4 (negative, must stay rejected even after fix): warga self-set 'lunas'
--     WHERE user_id = self → must be blocked (WITH CHECK status='pending').


-- =============================================================================
-- R5 — activity_logs INSERT uses WITH CHECK (true) → user_id can be forged.
--      Policy "Insert log oleh authenticated" (final_schema.sql:517-518) is
--      WITH CHECK (true), so any authenticated user may insert a log row whose
--      user_id belongs to someone else → audit trail can be spoofed.
--      Design: isBugCondition_R5. Requirement 5.2.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<WARGA-UUID>","role":"authenticated"}';

  -- Warga forges a log entry attributed to the ADMIN:
  WITH ins AS (
    INSERT INTO public.activity_logs (user_id, aksi, entitas, metadata)
    VALUES ('<ADMIN-UUID>', 'forged_action', 'profiles',
            '{"note":"spoofed by warga"}'::jsonb)
    RETURNING id, user_id
  )
  SELECT * FROM ins;
ROLLBACK;
-- R5: EXPECTED COUNTEREXAMPLE (UN-fixed): the INSERT SUCCEEDS and returns a row
--     whose user_id = <ADMIN-UUID> although the actor is a warga — the audit
--     trail is forgeable. (After fix: WITH CHECK (user_id = auth.uid()) rejects
--     any insert where user_id <> the caller's sub. Inserts with
--     user_id = auth.uid() still succeed, and SECURITY DEFINER triggers still
--     write logs because they bypass RLS.)


-- =============================================================================
-- R6 — new-bill notifications are broadcast to ALL warga, ignoring target_user_id.
--      This bug lives in the APPLICATION (not RLS). RLS "Staff kirim notifikasi"
--      permits staff to insert notifications for anyone, so the broadcast is
--      allowed; the defect is that the code fans out to every warga.
--      Requirement 6.2.
--
--      UI code path:
--        src/routes/admin.tsx  TagihanApprovalSection.approve()  (lines 1074-1090):
--          // after UPDATE bills SET status='approved'...
--          const { data: wargaRoles } = await supabase
--            .from("user_roles").select("user_id").eq("role", "warga");
--          if (wargaRoles?.length) {
--            await supabase.from("notifications").insert(
--              wargaRoles.map(w => ({ user_id: w.user_id, judul: "Tagihan Baru Tersedia", ... }))
--            );
--          }
--        The insert targets EVERY warga and never reads b.target_user_id, so a
--        bill aimed at a single warga still notifies the whole neighbourhood.
--
--      SQL reproduction of the fan-out the app performs on approval of a
--      TARGETED bill (target_user_id IS NOT NULL). Run as an admin.
-- =============================================================================
BEGIN;
  SET LOCAL role authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"<ADMIN-UUID>","role":"authenticated"}';

  -- How many recipients the CURRENT (buggy) code would notify for a targeted bill:
  --   it selects ALL warga regardless of the bill's target_user_id.
  SELECT
    (SELECT target_user_id FROM public.bills WHERE id = '<TARGETED-BILL-ID>') AS bill_target,
    (SELECT count(*) FROM public.user_roles WHERE role = 'warga')             AS recipients_current_code,
    1                                                                          AS recipients_expected_after_fix;

  -- Optional: actually reproduce the fan-out insert (rolled back), mirroring the app:
  -- INSERT INTO public.notifications (user_id, judul, isi, tipe, link)
  -- SELECT ur.user_id, 'Tagihan Baru Tersedia', 'contoh isi', 'info', '/warga'
  -- FROM public.user_roles ur WHERE ur.role = 'warga';
  -- SELECT count(*) AS notifications_inserted FROM public.notifications
  --   WHERE judul = 'Tagihan Baru Tersedia';
ROLLBACK;
-- R6: EXPECTED COUNTEREXAMPLE (UN-fixed): for a bill whose bill_target is a
--     specific (non-null) warga, recipients_current_code = N (every warga),
--     whereas recipients_expected_after_fix = 1. This proves the broadcast
--     ignores target_user_id. (After fix: approve() sends to [b.target_user_id]
--     when set, and to all warga only when target_user_id IS NULL.)

-- =============================================================================
-- END — record, for each Rn, whether the observed result matched the expected
-- counterexample above. All six matching = bugs confirmed on un-fixed code.
-- =============================================================================

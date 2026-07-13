# Implementation Plan — WargaConnect Critical Fixes

Rencana ini mengeksekusi perbaikan dalam tiga fase berurutan. **Fase 1 harus selesai dan
terverifikasi sebelum Fase 2, dan Fase 2 sebelum Fase 3.** Tugas bertanda **[MANUAL SQL]** tidak
dapat dieksekusi otomatis oleh executor — executor hanya membuat/menyunting file SQL lalu
menyerahkan checklist eksekusi manual ke pengguna untuk dijalankan di Supabase SQL Editor.

Referensi:
- Design: `.kiro/specs/wargaconnect-critical-fixes/design.md` (Correctness Properties + Fix Implementation)
- Requirements: `.kiro/specs/wargaconnect-critical-fixes/requirements.md`

---

## Eksplorasi & Baseline (jalankan sebelum menerapkan perbaikan)

- [x] 0.1 **[MANUAL SQL]** Reproduksi bug keamanan pada kode BELUM-diperbaiki (surface counterexamples)
  - **Property 1: Bug Condition** - Reproduksi celah RLS/skema & silent failure
  - **PENTING**: Jalankan pada kondisi belum-diperbaiki — tujuan adalah mengonfirmasi bug ADA, bukan memperbaikinya
  - Jalankan skenario dari design "Exploratory Bug Condition Checking":
    - R1: sebagai warga, `supabase.from("profiles").update({status:'active'}).eq("id", self)` → saat ini BERHASIL (bug)
    - R2: sebagai bendahara, `update({status:'approved'}).eq("id", billMilikSendiri)` pada `bills` → BERHASIL (bug)
    - R3: sebagai bendahara, klik "Hapus Tagihan" di `bendahara.tsx` `TagihanSection.remove` → toast sukses tapi baris tetap ada (silent fail)
    - R4: sebagai warga, kirim ulang bukti pembayaran `ditolak` via `warga.tsx` `UploadBuktiDialog.submit` → toast sukses tapi status tak berubah (0 baris)
    - R5: sebagai warga, insert `activity_logs` dengan `user_id` admin → BERHASIL (bug)
    - R6: admin setujui tagihan `target_user_id` spesifik via `admin.tsx` `TagihanApprovalSection.approve` → SEMUA warga menerima notifikasi (bug)
  - **EXPECTED OUTCOME**: Operasi terlarang berhasil / operasi gagal dilaporkan sukses (mengonfirmasi root cause)
  - Dokumentasikan counterexample tiap skenario (mis. "warga berhasil self-approve status='active'")
  - _Requirements: 1.1, 1.3, 2.2, 3.2, 3.3, 4.4, 5.2, 6.2_
  - _Validates Property 1, 3, 5, 6, 8, 10_

- [x] 0.2 **[MANUAL SQL]** Catat baseline perilaku non-bug yang harus dipertahankan (observation-first)
  - **Property 2: Preservation** - Baseline perilaku sah (¬C(X))
  - **PENTING**: Amati & catat output pada kode belum-diperbaiki untuk input yang TIDAK memenuhi bug condition
  - Amati & catat:
    - Warga update kolom non-sensitif (`nama`, `no_hp`, `alamat_lengkap`, `avatar_url`, `ktp_url`, `profile_completed`) → BERHASIL
    - Admin update `profiles.status` (approve/reject) via `PersetujuanSection` → BERHASIL
    - Bendahara verifikasi pembayaran (`VerifikasiSection.verify`: status→lunas/ditolak, `verified_by`, `verified_at`, insert `finance_transactions`, notifikasi) → BERHASIL
    - Admin approve/reject tagihan (`TagihanApprovalSection`) → BERHASIL
    - Insert `activity_logs` dengan `user_id = auth.uid()` → BERHASIL; log via trigger `SECURITY DEFINER` → BERHASIL
    - Notifikasi tagihan `target_user_id = NULL` → dikirim ke semua warga
  - **EXPECTED OUTCOME**: Semua skenario di atas berhasil (ini baseline yang harus tetap identik pasca-fix)
  - _Requirements: 1.2, 1.4, 2.1, 2.3, 2.4, 4.5, 5.1, 5.3, 5.4, 6.1_
  - _Validates Property 2, 4, 7, 9_

---

## Fase 1 — Perbaikan Keamanan & Bug Kritis (WAJIB)

- [x] 1. **[MANUAL SQL]** Buat file migrasi baru `supabase/migrations/20260701000000_security_fixes.sql`
  - File BARU & idempotent; **jangan edit** `supabase/migrations/20260628000000_final_schema.sql`
  - Tambahkan blok berkomentar `-- Rn:` sesuai design "Fix Implementation → Fase 1":
    - **R1**: `CREATE OR REPLACE FUNCTION public.guard_profiles_sensitive_columns()` (SECURITY DEFINER) + `DROP TRIGGER IF EXISTS trg_profiles_guard_sensitive` lalu `CREATE TRIGGER ... BEFORE UPDATE ON public.profiles`; serta `DROP POLICY IF EXISTS "User dapat update profil sendiri"` + `CREATE POLICY` dengan `USING (id = auth.uid())` dan `WITH CHECK (id = auth.uid())`
    - **R2**: `DROP POLICY IF EXISTS "Bendahara update tagihan"` + `CREATE POLICY` dengan `WITH CHECK (is_bendahara_or_super(auth.uid()) AND status <> 'approved')`; dan `DROP POLICY IF EXISTS "Admin approve tagihan"` + `CREATE POLICY` dengan `WITH CHECK (is_admin_or_super(auth.uid()))`
    - **R3**: `CREATE POLICY "Bendahara/super hapus tagihan" ... FOR DELETE` pada `bills`; `CREATE POLICY "Staff hapus keluhan / warga hapus miliknya" ... FOR DELETE` pada `complaints` (`is_admin_or_super(auth.uid()) OR user_id = auth.uid()`)
    - **R4**: `CREATE POLICY "Warga kirim ulang pembayaran" ... FOR UPDATE` pada `payments` dengan `USING (user_id = auth.uid() AND status IN ('ditolak','pending'))` dan `WITH CHECK (user_id = auth.uid() AND status = 'pending')`
    - **R5**: `DROP POLICY IF EXISTS "Insert log oleh authenticated"` + `CREATE POLICY ... FOR INSERT WITH CHECK (user_id = auth.uid())`
    - **R8 (blok index awal)**: seluruh `CREATE INDEX IF NOT EXISTS` sesuai daftar design (payments/bills/complaints/notifications/finance_transactions/activity_logs/user_roles/complaint_replies/expense_requests)
  - Gunakan `DROP ... IF EXISTS` / `CREATE OR REPLACE` / `CREATE INDEX IF NOT EXISTS` agar aman dijalankan ulang
  - Tandai bahwa file ini dijalankan MANUAL oleh pengguna (tidak ada eksekusi DB otomatis)
  - _Requirements: 1.1, 1.4, 2.2, 2.3, 2.4, 3.1, 3.4, 3.5, 4.1, 4.2, 4.3, 5.1, 5.3, 7.1, 7.2, 7.3, 7.4, 8.1, 8.2_
  - _Validates Property 1, 3, 5, 6, 8, 11_

- [x] 2. Surfacing kegagalan hapus tagihan di `src/routes/bendahara.tsx` (`TagihanSection.remove`)
  - Ubah query DELETE menjadi `.delete().eq("id", b.id).select("id")` agar tahu jumlah baris terhapus
  - Jika `error` → `toast.error(error.message)` dan return
  - Jika `!data || data.length === 0` → `toast.error("Gagal menghapus tagihan", {...})` dan return (jangan tampilkan sukses)
  - Hanya bila ada baris terhapus → `toast.success`, tutup dialog, `reload()`
  - _Requirements: 3.2, 3.3_
  - _Validates Property 5_

- [x] 3. Surfacing kegagalan kirim ulang bukti di `src/routes/warga.tsx` (`UploadBuktiDialog.submit`)
  - Pada cabang `existing`, ubah UPDATE `payments` menjadi `.update({ nominal, bukti_url, catatan, status: "pending" }).eq("id", existing.id).select("id")`
  - Jika `error` → `throw error`
  - Jika `!data || data.length === 0` → `throw new Error("Tidak ada pembayaran yang diperbarui. Kirim ulang hanya untuk pembayaran milik Anda yang belum lunas.")`
  - Cabang INSERT (pembayaran baru) tetap seperti semula
  - _Requirements: 4.4_
  - _Validates Property 6_

- [x] 4. Notifikasi tagihan tertarget di `src/routes/admin.tsx` (`TagihanApprovalSection.approve`)
  - Ganti blok "Notifikasi ke semua warga" dengan logika bersyarat `target_user_id`:
    - Jika `b.target_user_id` truthy → `recipientIds = [b.target_user_id]`
    - Jika NULL → query `user_roles.select("user_id").eq("role","warga")` lalu map `user_id`
  - Insert `notifications` hanya untuk `recipientIds` (skip bila kosong)
  - Pertahankan isi notifikasi: judul, nominal (`rupiah`), jatuh tempo (`tanggalSingkat`), `tipe:"info"`, `link:"/warga"`
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
  - _Validates Property 10_

- [x] 5. Verifikasi klien Fase 1
  - Jalankan `npm run build` — harus sukses
  - Jalankan `npm run lint` — harus bersih
  - _Requirements: 3.2, 4.4, 6.2_

- [x] 6. **[MANUAL SQL]** Checklist verifikasi SQL manual Fase 1 (Fix Checking + Preservation Checking)
  - **Property 1: Expected Behavior** - Konfirmasi bug tertutup & baseline dipertahankan
  - **PENTING**: Jalankan SETELAH pengguna menerapkan `20260701000000_security_fixes.sql`. Gunakan `SET request.jwt.claims` untuk mensimulasikan warga/bendahara/admin
  - Fix Checking (harus DITOLAK/ter-surface sebagai error/tertarget benar):
    - R1: UPDATE `profiles.status` sebagai warga → ERROR; sebagai admin → sukses
    - R2: `bills SET status='approved'` sebagai bendahara → ditolak; sebagai admin → sukses; `status='pending_approval'` bendahara → sukses
    - R3: DELETE `bills` bendahara/super → 1 baris; warga → 0 baris/ditolak. DELETE `complaints` admin/super → sukses; warga hanya `user_id=self`
    - R4: UPDATE `payments` sendiri `ditolak→pending` warga → sukses; `→lunas` → ditolak; milik warga lain → ditolak
    - R5: INSERT `activity_logs` `user_id<>auth.uid()` → ditolak; `=auth.uid()` → sukses
    - R6: setujui tagihan `target_user_id` spesifik → hanya 1 baris `notifications`; `NULL` → N baris
  - Preservation Checking (harus tetap seperti baseline task 0.2):
    - Verifikasi bendahara, approval admin, update profil non-sensitif, log via trigger `SECURITY DEFINER` + SELECT, notifikasi `target_user_id=NULL`
  - Idempotensi: jalankan ulang file migrasi → tanpa error (Property 11)
  - **EXPECTED OUTCOME**: semua Fix Checking lolos & Preservation identik dengan baseline
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4, 6.5, 7.3_
  - _Validates Property 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11_

- [x] 7. **Checkpoint Fase 1** — pastikan semua perbaikan keamanan terverifikasi
  - Konfirmasi task 1–6 selesai; migrasi diterapkan pengguna; checklist manual lolos
  - Jangan lanjut ke Fase 2 sebelum checkpoint ini terpenuhi. Tanyakan pengguna bila ada keraguan

---

## Fase 2 — Performa

- [x] 8. Terapkan pagination `.range()` + agregat hitungan terpisah
  - Terapkan pola PAGE/`page`/`total` pada daftar berpotensi besar:
    - `src/routes/bendahara.tsx` — `VerifikasiSection`
    - `src/routes/admin.tsx` — `TransaksiSection`, `TagihanApprovalSection`, `KeluhanSection`
  - Hitungan/badge penuh via query terpisah `select("id", { count: "exact", head: true })` (akurat terhadap seluruh dataset, bukan halaman terlihat)
  - Data halaman via `.order(...).range(from, to)` dengan **replace state** (bukan append)
  - Sembunyikan kontrol halaman bila `total <= PAGE`
  - Handler realtime tetap memanggil `reload()` (refetch halaman aktif) → tanpa duplikasi
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  - _Validates Property 12_

- [x] 9. Query selektif `.in()`/`.eq()` + kolom eksplisit (ganti fetch-all & `select("*")`)
  - `VerifikasiSection.reload` / `KeluhanSection.reload`: setelah ambil halaman `payments`/`complaints`, kumpulkan `userIds`/`billIds` unik lalu `profiles.select("id,nama,blok_rumah").in("id", userIds)` dan `bills.select("id,judul").in("id", billIds)`
  - `TagihanSection.reload` (`bendahara.tsx`): pertahankan pola pisah-query (hindari kegagalan join RLS), kolom eksplisit
  - Ganti seluruh `select("*")` yang tak perlu dengan daftar kolom eksplisit
  - Pastikan data & urutan yang tampil identik dengan sebelumnya
  - _Requirements: 10.1, 10.2, 10.3, 10.4_
  - _Validates Property 12_

- [x] 10. Verifikasi Fase 2
  - `npm run build` dan `npm run lint` — harus sukses
  - Bandingkan isi/urutan daftar & agregat sebelum-sesudah (harus identik); pastikan realtime tak menduplikasi
  - _Requirements: 8.3, 8.4, 9.3, 9.5, 10.3_
  - _Validates Property 12_

- [x] 11. **Checkpoint Fase 2** — konfirmasi optimasi tidak mengubah hasil sebelum lanjut Fase 3

---

## Fase 3 — Cleanup, UX & Testing

- [x] 12. Hapus dead code aplikasi (R11)
  - Hapus file `src/lib/mock-auth.ts` dan `src/lib/mock-data.ts`
  - Di `src/routes/admin.tsx`, hapus `PembayaranSection`, `PaymentRow`, `KeuanganSection`, dan `NewTxDialog` (versi admin)
  - Bersihkan import yang jadi tak terpakai (mis. `TrendingUp`/`TrendingDown` bila hanya dipakai `KeuanganSection` — verifikasi via lint)
  - Pastikan verifikasi pembayaran aktif tetap di `bendahara.tsx` `VerifikasiSection`
  - Verifikasi: `npm run build` & `npm run lint` lolos tanpa referensi menggantung
  - _Requirements: 11.1, 11.2, 11.3, 11.4_

- [x] 13. Dokumentasikan keputusan elemen skema tak terpakai (R12)
  - Konfirmasi keputusan "dipertahankan sebagai scaffolding berdokumentasi" untuk kolom `archived` dan tabel `announcement_comments` sudah tercatat di `design.md` (bagian Fase 3 → R12)
  - Pastikan TIDAK ada `DROP COLUMN`/`DROP TABLE` di migrasi mana pun (non-destruktif)
  - Konfirmasi policy SELECT yang bergantung pada `archived = false` (`announcements`, `finance_transactions`) tidak berubah
  - _Requirements: 12.1, 12.2, 12.3, 12.4_

- [x] 14. Ekstrak fungsi murni `billStatus` & `myBills` ke `src/lib/bills.ts` (R13/R14)
  - Buat `src/lib/bills.ts` dengan tipe `BillLike`/`PaymentLike` dan fungsi `billStatus(billId, payments)` serta `myBills(bills, userId)` sesuai design
  - Pindahkan implementasi dari `src/routes/warga.tsx` dan impor kembali dari modul baru (perilaku tak berubah)
  - Verifikasi `npm run build` & `npm run lint`
  - _Requirements: 13.1, 14.2_
  - _Validates Property 13_

- [x] 15. Ekstrak logika verifikasi pembayaran ke `src/lib/payments.ts` (R13)
  - Buat `verifyPayment({ payment, accept, actorId })` yang: update `status`/`verified_by`/`verified_at` → bila `accept` insert `finance_transactions` → insert `notifications`
  - Pakai di `src/routes/bendahara.tsx` `VerifikasiSection.verify`; isi notifikasi & alur harus identik
  - Verifikasi `npm run build` & `npm run lint`
  - _Requirements: 13.2, 13.3, 13.4_
  - _Validates Property 13_

- [x] 16. Ekstrak hook thread keluhan bersama `src/hooks/use-complaint-thread.ts` (R13)
  - Buat `useComplaintThread(complaintId, { open, notifyTargets, ownerId, complaintTitle })`: load `complaint_replies` + map nama via `profiles.in("id", ids)` + kirim balasan + insert notifikasi
  - Pakai di `ComplaintThread` (`admin.tsx`) dan `KeluhanThreadDialog` (`warga.tsx`); perbedaan hanya `notifyTargets` ("staff" vs "owner")
  - Perilaku tampak pengguna (isi notifikasi, tampilan percakapan) harus identik
  - Verifikasi `npm run build` & `npm run lint`
  - _Requirements: 13.1, 13.3, 13.4_
  - _Validates Property 13_

- [x] 17. Setup Vitest (R14)
  - Tambah devDependencies `vitest` (opsional `@vitest/coverage-v8`)
  - Tambah script `"test": "vitest run"` di `package.json` (sekali jalan, tanpa watch)
  - Tambah konfigurasi test di `vite.config.ts`: `test: { environment: "node", include: ["src/**/*.test.ts"] }`
  - _Requirements: 14.1, 14.4, 14.5_

- [x] 18. Tulis unit test logika murni (R14)
  - **Property 13: Preservation** - Logika bisnis murni konsisten pasca-refactor
  - `src/lib/bills.test.ts` — `billStatus` (prioritas lunas > pending > ditolak > belum; kasus kosong = `belum`) & `myBills` (filter `approved` + `target_user_id` NULL/self; abaikan draft/pending_approval)
  - `src/lib/format.test.ts` — `rupiah`, `tanggalSingkat`, `exportCsv` (escaping) dari `src/lib/format.ts`
  - `src/lib/payments.test.ts` — cabang `verifyPayment` (accept → insert transaksi + notifikasi; reject → hanya notifikasi) dengan Supabase client di-mock via `vi.mock`
  - (Opsional, direkomendasikan) property-based test: array acak `bills`+`payments` → invarian `billStatus`; `bills` dengan `target_user_id` acak → `myBills` hanya memuat tagihan relevan
  - Verifikasi: `npm run test` lolos; `npm run build` & `npm run lint` tetap lolos
  - _Requirements: 14.2, 14.3, 14.4, 14.5_
  - _Validates Property 13_

- [x] 19. **Checkpoint akhir** — pastikan semua test lulus & build/lint bersih
  - Jalankan `npm run test`, `npm run build`, `npm run lint`
  - Konfirmasi checklist SQL manual R1–R6 telah dijalankan pengguna dan lolos
  - Ajukan pertanyaan ke pengguna bila ada yang tidak pasti

# WargaConnect Critical Fixes — Bugfix Design

## Overview

Dokumen desain ini memformalkan perbaikan atas 14 temuan audit WargaConnect
(TanStack Start + React 19 + Supabase) yang telah diverifikasi terhadap kode nyata dan skema
`supabase/migrations/20260628000000_final_schema.sql`.

Perbaikan dikelompokkan dalam tiga fase berurutan:

- **Fase 1 — Keamanan & Bug Kritis (WAJIB).** Menutup celah RLS/skema yang memungkinkan
  bypass otorisasi (R1, R2, R5, R6) dan memperbaiki bug yang menyebabkan aksi gagal
  secara diam-diam (R3, R4). Semua perbaikan basis data dikirim sebagai **satu file migrasi
  baru** `supabase/migrations/20260701000000_security_fixes.sql` (R7); `final_schema.sql`
  tidak pernah diedit.
- **Fase 2 — Performa.** Menambah index (R8), pagination berbasis `.range()` (R9), dan query
  selektif `.in()`/`.eq()` dengan kolom eksplisit (R10) — tanpa mengubah hasil yang tampak.
- **Fase 3 — Cleanup, UX & Testing.** Menghapus dead code aplikasi (R11), mengambil keputusan
  eksplisit atas elemen skema tak terpakai tanpa perubahan destruktif (R12), menyatukan logika
  duplikat (R13), dan memasang dasar pengujian Vitest (R14).

Strategi inti Fase 1 mengikuti metodologi *bug condition*: untuk setiap celah kita definisikan
kondisi input yang memicu bug `C(X)`, perilaku benar yang diharapkan `P(result)`, dan perilaku
non-bug `¬C(X)` yang harus dipertahankan (mouse click, verifikasi bendahara, penulisan log oleh
trigger sistem, dsb).

Batasan penting yang dihormati desain ini:

- Tidak ada tool eksekusi DB langsung; pengguna menjalankan SQL manual di Supabase SQL Editor.
  Karena itu migrasi **idempotent**: `DROP POLICY IF EXISTS` sebelum `CREATE POLICY`,
  `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `DROP TRIGGER IF EXISTS` sebelum
  `CREATE TRIGGER`.
- Cleanup terbatas pada dead code aplikasi + setup testing. Folder non-aplikasi
  (`ponytail-main`, `baoyu-design-main`, `venv`, `penulisan`, file `.docx`/`.pdf`) tidak disentuh.
- Tidak ada perubahan destruktif (`DROP COLUMN`/`DROP TABLE`) tanpa konfirmasi eksplisit pengguna.

## Glossary

- **Bug_Condition (C)**: Kondisi input yang memicu bug (mis. warga meng-UPDATE `profiles.status`
  miliknya lewat API langsung, atau bendahara men-set `bills.status='approved'`).
- **Property (P)**: Perilaku benar yang diharapkan untuk input yang memenuhi C (mis. perubahan
  kolom sensitif ditolak; DELETE 0-baris disurfacing sebagai error).
- **Preservation (¬C)**: Perilaku yang tidak boleh berubah oleh perbaikan (verifikasi pembayaran
  oleh bendahara, penulisan log oleh trigger `SECURITY DEFINER`, hasil query setelah index).
- **RLS**: Row Level Security PostgreSQL. Policy `permissive` untuk perintah yang sama
  digabung dengan **OR**. Untuk `UPDATE`: klausa `USING` menentukan baris lama yang boleh
  diubah; klausa `WITH CHECK` menentukan baris baru yang boleh dihasilkan. Bila sebuah policy
  tidak punya `WITH CHECK`, `USING`-nya dipakai sebagai `WITH CHECK`.
- **Keterbatasan WITH CHECK**: `WITH CHECK` hanya melihat baris **baru (NEW)**, tidak melihat
  baris **lama (OLD)**. Karena itu penjagaan "kolom X tidak boleh berubah" (perbandingan NEW vs
  OLD) **tidak dapat** dilakukan murni dengan `WITH CHECK` dan memerlukan **BEFORE UPDATE trigger**
  (lihat R1). Sebaliknya, penjagaan berbasis nilai absolut baris baru (mis. `status <> 'approved'`)
  **cukup** dengan `WITH CHECK` (lihat R2, R4).
- **SECURITY DEFINER & RLS**: Fungsi `SECURITY DEFINER` yang dimiliki role pemilik tabel
  (superuser Supabase) **mem-bypass RLS** saat menulis. Jadi mengetatkan `WITH CHECK` pada
  `activity_logs` tidak memblokir `handle_expense_request_decision` /
  `notify_admins_new_expense_request` (R5.3).
- **`is_admin_or_super`, `is_bendahara_or_super`, `is_staff`, `has_role`**: Fungsi helper
  `SECURITY DEFINER` yang sudah ada di `final_schema.sql` untuk cek peran.
- **`handleKeyPress`-equivalent di sini**: fungsi UI berdampak keamanan yang diperbaiki, yaitu
  `TagihanApprovalSection.approve` (`admin.tsx`), `TagihanSection.remove` (`bendahara.tsx`),
  `UploadBuktiDialog.submit` (`warga.tsx`).

---

# FASE 1 — KEAMANAN & BUG KRITIS

## Bug Details

### R1 — Bug Condition: `profiles` UPDATE tanpa penjagaan kolom sensitif

Warga dapat memanggil UPDATE pada baris `profiles` miliknya melalui Supabase API dan menyetel
`status`, `approved_at`, `approved_by`, atau `rejected_reason` sendiri, melewati alur persetujuan
admin (`PersetujuanSection` di `admin.tsx`). Policy `"User dapat update profil sendiri"` hanya
punya `USING (id = auth.uid())` tanpa penjagaan kolom.

**Spesifikasi Formal:**
```
FUNCTION isBugCondition_R1(input)
  INPUT: input = { actor, row_before, row_after } pada tabel profiles
  OUTPUT: boolean
  RETURN NOT is_admin_or_super(input.actor)
         AND input.row_before.id = input.actor            -- baris miliknya
         AND ( input.row_after.status        <> input.row_before.status
            OR input.row_after.approved_at    <> input.row_before.approved_at
            OR input.row_after.approved_by    <> input.row_before.approved_by
            OR input.row_after.rejected_reason<> input.row_before.rejected_reason )
END FUNCTION
```

**Examples:**
- Warga memanggil `update({status:'active'}).eq('id', self)` → seharusnya DITOLAK; saat ini lolos.
- Warga mengubah `nama`/`no_hp`/`alamat_lengkap`/`avatar_url`/`ktp_url`/`profile_completed` →
  seharusnya DIIZINKAN (tetap diizinkan).
- Admin `update({status:'active', approved_by, approved_at})` → seharusnya DIIZINKAN.
- Warga mengubah `profiles` warga lain → DITOLAK (sudah ditolak oleh `USING id=auth.uid()`).

### R2 — Bug Condition: `bills` UPDATE tanpa segregation of duties

Bendahara dapat men-set `status='approved'` pada tagihan buatannya sendiri via API langsung,
melewati persetujuan admin (`TagihanApprovalSection` di `admin.tsx`). Policy
`"Bendahara update tagihan"` dan `"Admin approve tagihan"` hanya punya `USING`.

**Spesifikasi Formal:**
```
FUNCTION isBugCondition_R2(input)
  INPUT: input = { actor, row_after } pada tabel bills
  OUTPUT: boolean
  RETURN is_bendahara_or_super(input.actor)
         AND NOT is_admin_or_super(input.actor)   -- bendahara murni, bukan admin/super
         AND input.row_after.status = 'approved'  -- mencoba menyetujui
END FUNCTION
```

**Examples:**
- Bendahara `update({status:'approved', approved_by:self})` → DITOLAK.
- Bendahara mengoreksi `judul`/`nominal`/`due_date` atau `status='pending_approval'` → DIIZINKAN.
- Admin `update({status:'approved', approved_by, approved_at})` → DIIZINKAN.
- Admin menolak: `update({status:'archived', rejection_reason})` → DIIZINKAN.
- Warga UPDATE `bills` apa pun → DITOLAK.

### R3 — Bug Condition: `bills`/`complaints` tanpa DELETE policy → silent failure

Tidak ada policy DELETE untuk `bills` maupun `complaints`. Tombol "Hapus Tagihan"
(`TagihanSection.remove` di `bendahara.tsx`) memanggil `.delete().eq("id", b.id)`, RLS memblokir
sehingga 0 baris terhapus, namun kode hanya memeriksa `error` (yang null) dan menampilkan toast
sukses — kegagalan diam-diam.

**Spesifikasi Formal:**
```
FUNCTION isBugCondition_R3(input)
  INPUT: input = { actor, op = DELETE, table in {bills, complaints}, matched_rows }
  OUTPUT: boolean
  -- Bug muncul saat (a) tidak ada policy sehingga DELETE menghapus 0 baris, ATAU
  -- (b) UI melaporkan sukses walau rows_deleted = 0
  RETURN (input.op = DELETE)
         AND input.rows_deleted = 0
         AND UI_reports_success = true
END FUNCTION
```

**Examples:**
- Bendahara klik "Hapus" tagihan → 0 baris terhapus, toast "Tagihan dihapus" muncul (bug).
- Setelah perbaikan: bendahara/superadmin DELETE `bills` → baris benar-benar terhapus.
- DELETE ditolak/0-baris → UI menampilkan error, bukan sukses.
- Admin/superadmin DELETE `complaints` → terhapus; warga hanya bisa DELETE keluhan `user_id=self`.

### R4 — Bug Condition: warga tidak bisa kirim ulang bukti pembayaran

`payments` hanya punya INSERT untuk warga dan UPDATE untuk bendahara — tidak ada UPDATE untuk
warga. `UploadBuktiDialog.submit` (`warga.tsx`) memanggil `.update({... status:'pending'}).eq("id",
existing.id)` saat kirim ulang setelah `ditolak`; RLS memblokir → 0 baris, gagal diam-diam
(kode hanya `throw` jika `error`, padahal error null).

**Spesifikasi Formal:**
```
FUNCTION isBugCondition_R4(input)
  INPUT: input = { actor, row_before, row_after } pada tabel payments
  OUTPUT: boolean
  RETURN input.row_before.user_id = input.actor
         AND input.row_before.status IN ('ditolak','pending')   -- miliknya, belum lunas
         AND input.op = UPDATE
         -- Saat ini seluruh UPDATE oleh warga diblokir RLS (0 baris)
END FUNCTION
```

**Examples:**
- Warga kirim ulang bukti pembayaran `ditolak` (`bukti_url`, `nominal`, `catatan`, `status='pending'`)
  → DIIZINKAN.
- Warga `update({status:'lunas'})` pada pembayaran sendiri → DITOLAK.
- Warga UPDATE pembayaran warga lain → DITOLAK.
- Kirim ulang tidak mengubah baris (0 rows) → UI menampilkan error, bukan sukses.
- Bendahara verifikasi (`status→lunas/ditolak`, `verified_by`, `verified_at`) → tetap DIIZINKAN.

### R5 — Bug Condition: `activity_logs` INSERT `WITH CHECK (true)` (pemalsuan `user_id`)

Policy `"Insert log oleh authenticated"` memakai `WITH CHECK (true)`, sehingga pengguna mana pun
bisa menyisipkan log dengan `user_id` orang lain (audit trail dapat dipalsukan).

**Spesifikasi Formal:**
```
FUNCTION isBugCondition_R5(input)
  INPUT: input = { actor, row_after } pada tabel activity_logs, via klien (RLS aktif)
  OUTPUT: boolean
  RETURN input.row_after.user_id <> input.actor      -- user_id bukan milik pemanggil
END FUNCTION
```

**Examples:**
- Warga insert `activity_logs` dengan `user_id` admin → DITOLAK.
- Pengguna insert dengan `user_id = auth.uid()` → DIIZINKAN.
- Trigger `handle_expense_request_decision`/`notify_admins_new_expense_request` (SECURITY DEFINER,
  bypass RLS) menulis log → tetap BERHASIL.
- Kemampuan baca log (admin/super semua, bendahara semua, warga miliknya) → tidak berubah.

### R6 — Bug Condition: notifikasi tagihan dikirim ke semua warga

`TagihanApprovalSection.approve` (`admin.tsx`) mengirim notifikasi "Tagihan Baru Tersedia" ke
SEMUA warga (`user_roles.eq("role","warga")`) tanpa memperhatikan `bills.target_user_id`.

**Spesifikasi Formal:**
```
FUNCTION isBugCondition_R6(input)
  INPUT: input = { bill } yang baru disetujui admin
  OUTPUT: boolean
  RETURN input.bill.target_user_id IS NOT NULL     -- tagihan tertarget satu warga
         AND notifikasi dikirim ke > 1 warga        -- namun broadcast ke semua
END FUNCTION
```

**Examples:**
- `target_user_id = NULL` → notifikasi ke semua warga (dipertahankan).
- `target_user_id = <warga X>` → notifikasi hanya ke warga X.
- Tagihan per blok (beberapa baris `bills`, masing-masing `target_user_id`) → tiap persetujuan
  hanya menotifikasi warga target tagihan itu.
- Isi notifikasi tetap memuat judul, nominal, jatuh tempo (dipertahankan).

## Expected Behavior

### Preservation Requirements (Fase 1)

**Perilaku yang harus tetap sama:**
- **Verifikasi pembayaran oleh bendahara/superadmin** (`VerifikasiSection.verify` di `bendahara.tsx`,
  update `status`, `verified_by`, `verified_at`, insert `finance_transactions`, kirim notifikasi).
- **Persetujuan/penolakan tagihan oleh admin** (`TagihanApprovalSection.approve`/`reject`).
- **Persetujuan pendaftaran oleh admin** (`PersetujuanSection.approve`/`reject` mengubah
  `profiles.status`).
- **Pembuatan profil & role warga saat signup** (`handle_new_user`, dilakukan via INSERT — tidak
  disentuh trigger UPDATE guard R1).
- **Update profil non-sensitif oleh warga** (`nama`, `no_hp`, `alamat_lengkap`, `avatar_url`,
  `ktp_url`, `profile_completed`).
- **Penulisan `activity_logs` & `notifications` oleh trigger `SECURITY DEFINER`** (approve/reject
  expense, notify admins) — bypass RLS, tetap berhasil.
- **Kemampuan baca (SELECT)** pada semua tabel yang policy-nya tidak diubah.
- **Pola "split query lalu merge di client"** (komentar `// ponytail:` di `admin.tsx`/`bendahara.tsx`)
  tetap valid.

**Scope:** Seluruh input yang TIDAK memenuhi C(X) di atas — mouse click biasa, verifikasi bendahara,
approval admin, insert log dengan `user_id=self`, notifikasi untuk tagihan `target_user_id=NULL` —
harus berperilaku persis seperti sebelum perbaikan.

## Hypothesized Root Cause (Fase 1)

1. **Policy UPDATE tanpa `WITH CHECK`** — `profiles` dan `bills` hanya membatasi baris lama
   (`USING`) tetapi tidak membatasi bentuk baris baru, sehingga kolom sensitif/status bebas diubah.
2. **`WITH CHECK (true)`** pada `activity_logs` — praktis menonaktifkan validasi INSERT.
3. **Tidak ada policy DELETE** untuk `bills`/`complaints` — DELETE default ditolak RLS, menghasilkan
   0 baris terhapus tanpa error.
4. **Tidak ada policy UPDATE untuk warga** pada `payments` — kirim ulang bukti terblokir.
5. **Pengecekan hasil operasi tidak lengkap di klien** — kode hanya memeriksa `error`, tidak
   memeriksa jumlah baris terpengaruh, sehingga 0-baris tampak sukses (silent failure).
6. **Logika notifikasi mengabaikan `target_user_id`** — broadcast tak bersyarat ke semua warga.
7. **Keterbatasan RLS**: penjagaan "kolom tidak berubah" (R1) butuh perbandingan NEW vs OLD yang
   tidak tersedia di `WITH CHECK`, sehingga diperlukan BEFORE UPDATE trigger.

---

# FASE 2 — PERFORMA

## Bug Details

### R8 — Tidak ada index selain PK/UNIQUE
Seluruh migrasi tidak memiliki `CREATE INDEX`. Setiap `.eq()`/`.order()` pada kolom FK/filter
menjadi sequential scan (mis. hitung `payments` status `pending`, filter `bills.status`,
`complaints.user_id`, `finance_transactions.tanggal`, `notifications.user_id`).

### R9 — Tidak ada pagination
Tidak ada penggunaan `.range()`. Daftar utama (`bills`, `payments`, `finance_transactions`,
`complaints`) mengambil seluruh baris tabel, membebani transfer & memori seiring pertumbuhan data.

### R10 — Fetch seluruh `profiles`/`user_roles`
Beberapa alur mengambil seluruh tabel untuk operasi sederhana:
- `VerifikasiSection.reload` (`bendahara.tsx`) → `profiles.select("id,nama,blok_rumah")` semua baris.
- `KeluhanSection.reload`/`PembayaranSection.reload` (`admin.tsx`) → `profiles` semua baris.
- `TagihanSection.reload` (`bendahara.tsx`) → `user_roles.select("user_id,role")` semua baris.

**Catatan korektheid:** R8–R10 murni optimasi. Hasil dan urutan data yang dikembalikan tiap query
HARUS identik dengan perilaku sebelumnya (bug condition performa ≠ bug condition korektheid).

## Expected Behavior (Fase 2)

- Query mengembalikan data yang sama (isi & urutan), hanya lebih cepat/hemat.
- Agregat/hitungan (mis. jumlah `pending`) tetap akurat terhadap keseluruhan dataset (bukan hanya
  halaman terlihat) — dihitung via query `count: "exact", head: true` terpisah.
- Realtime channel Supabase yang ada tetap berfungsi tanpa memunculkan data duplikat: handler
  realtime memicu refetch halaman aktif (replace state, bukan append).

## Hypothesized Root Cause (Fase 2)
- Skema dibuat tanpa index sekunder; UI dibangun dengan asumsi dataset kecil (fetch-all).
- Pemetaan nama profil dilakukan dengan mengambil seluruh tabel lalu `Map` di klien, alih-alih
  memfilter `.in('id', userIds)`.

---

# FASE 3 — CLEANUP, UX & TESTING

## Bug Details

### R11 — Dead code (terkonfirmasi)
- `src/lib/mock-auth.ts` dan `src/lib/mock-data.ts` — tidak diimpor di mana pun (grep bersih).
- `PembayaranSection` (admin.tsx) dan helper `PaymentRow` — didefinisikan tetapi tidak ada di tipe
  `Section` maupun switch render `AdminApp` (verifikasi pembayaran yang aktif ada di
  `bendahara.tsx` `VerifikasiSection`).
- `KeuanganSection` (admin.tsx) dan `NewTxDialog` versi admin — juga tidak dirender.

### R12 — Elemen skema tak terpakai (terkonfirmasi)
- Kolom `archived` (boolean) ada di `announcements`, `bills`, `payments`, `finance_transactions`,
  `complaints`, `expense_requests` namun tidak pernah di-set/dibaca kode aplikasi. (Kata "archived"
  di `admin.tsx` adalah nilai enum `bill_status`, bukan kolom boolean.)
- Tabel `announcement_comments` memiliki policy RLS tetapi tidak punya UI.

### R13 — Duplikasi logika (terkonfirmasi)
- **Thread keluhan**: `ComplaintThread` (`admin.tsx`) dan `KeluhanThreadDialog` (`warga.tsx`) —
  keduanya memuat `complaint_replies`, memetakan nama via `profiles.in('id', ids)`, insert balasan,
  dan kirim notifikasi.
- **Verifikasi pembayaran**: `VerifikasiSection.verify` (`bendahara.tsx`) dan `PembayaranSection.verify`
  (`admin.tsx`) — update status + insert `finance_transactions` + notifikasi (identik). Catatan:
  `PembayaranSection` sendiri dead code (R11), tetapi logika verifikasi tetap perlu disatukan agar
  dipakai `bendahara.tsx` dan siap dipakai ulang.

### R14 — Nol coverage test (terkonfirmasi)
Tidak ada framework test di `package.json`. Proyek memakai Vite 7 → Vitest natural.

## Expected Behavior (Fase 3)
- Setelah cleanup, `npm run build` dan `npm run lint` berhasil tanpa referensi menggantung, dan
  fungsi yang masih dipakai tetap bekerja.
- Keputusan atas `archived` & `announcement_comments` didokumentasikan; tidak ada `DROP`.
- Logika tergabung menghasilkan perilaku identik (isi notifikasi, alur verifikasi, tampilan thread).
- `npm run test` (`vitest run`, sekali jalan) lulus pada baseline.

---

## Correctness Properties

Bagian ini adalah **satu-satunya sumber kebenaran** untuk properti korektheid dan basis
traceability PBT/pengujian.

Property 1: Bug Condition — Penjagaan kolom sensitif `profiles`

_For any_ UPDATE pada `profiles` oleh aktor non-admin di mana `isBugCondition_R1` bernilai true
(salah satu dari `status`, `approved_at`, `approved_by`, `rejected_reason` berubah), sistem SHALL
menolak operasi (atau membiarkan kolom sensitif tidak berubah), sehingga akun warga tetap tidak
aktif hingga disetujui admin.

**Validates: Requirements 1.1, 1.3, 1.5**

Property 2: Preservation — Update profil non-sensitif & update admin

_For any_ UPDATE pada `profiles` di mana `isBugCondition_R1` bernilai false — yaitu aktor adalah
admin/superadmin, ATAU warga hanya mengubah kolom non-sensitif miliknya — sistem SHALL mengizinkan
perubahan tersebut, sama seperti perilaku sebelumnya.

**Validates: Requirements 1.2, 1.4**

Property 3: Bug Condition — Segregation of duties `bills`

_For any_ UPDATE pada `bills` di mana `isBugCondition_R2` bernilai true (bendahara murni mencoba
`status='approved'`), sistem SHALL menolak operasi.

**Validates: Requirements 2.2, 2.5**

Property 4: Preservation — Edit & approval `bills` yang sah

_For any_ UPDATE pada `bills` di mana `isBugCondition_R2` bernilai false — bendahara mengubah
field non-status atau menyetel `status='pending_approval'`, ATAU admin/superadmin menyetel
`status='approved'` (dengan `approved_by`, `approved_at`) atau `status='archived'`
(dengan `rejection_reason`) — sistem SHALL mengizinkan perubahan tersebut.

**Validates: Requirements 2.1, 2.3, 2.4**

Property 5: Bug Condition — DELETE `bills`/`complaints` & surfacing kegagalan

_For any_ operasi DELETE pada `bills`/`complaints` oleh aktor berwenang, sistem SHALL menghapus
baris yang cocok; dan _for any_ operasi DELETE yang menghapus 0 baris (diblokir/ tidak cocok),
UI SHALL memperlakukannya sebagai kegagalan dan menampilkan error, bukan toast sukses.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

Property 6: Bug Condition — Kirim ulang bukti pembayaran oleh warga

_For any_ UPDATE pada `payments` di mana warga memperbarui baris miliknya
(`user_id=auth.uid()`, status lama `ditolak`/`pending`) dengan `bukti_url`/`nominal`/`catatan`
baru dan `status='pending'`, sistem SHALL mengizinkannya; dan bila operasi tidak mengubah baris
apa pun, UI SHALL menampilkan error alih-alih sukses. _For any_ upaya warga menyetel
`status='lunas'` atau mengubah baris milik warga lain, sistem SHALL menolak.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4**

Property 7: Preservation — Verifikasi pembayaran oleh bendahara

_For any_ UPDATE pada `payments` oleh bendahara/superadmin yang memverifikasi
(`status→lunas/ditolak`, `verified_by`, `verified_at`), sistem SHALL tetap mengizinkannya beserta
insert `finance_transactions` dan notifikasi seperti sebelumnya.

**Validates: Requirements 4.5**

Property 8: Bug Condition — Anti-pemalsuan `user_id` pada `activity_logs`

_For any_ INSERT `activity_logs` via klien (RLS aktif) di mana `user_id <> auth.uid()`, sistem
SHALL menolak; dan bila `user_id = auth.uid()`, sistem SHALL mengizinkan.

**Validates: Requirements 5.1, 5.2**

Property 9: Preservation — Log oleh trigger sistem & kemampuan baca

_For any_ penulisan `activity_logs` oleh fungsi `SECURITY DEFINER`
(`handle_expense_request_decision`, `notify_admins_new_expense_request`), penulisan SHALL tetap
berhasil (bypass RLS); dan _for any_ pembacaan `activity_logs`, aturan visibilitas lama
(admin/super semua, bendahara semua, warga miliknya) SHALL tidak berubah.

**Validates: Requirements 5.3, 5.4**

Property 10: Bug Condition — Notifikasi tagihan tertarget

_For any_ persetujuan tagihan dengan `target_user_id` bernilai spesifik, sistem SHALL mengirim
notifikasi hanya ke warga tersebut; dan _for any_ persetujuan dengan `target_user_id = NULL`,
sistem SHALL mengirim ke semua warga. Isi notifikasi SHALL tetap memuat judul, nominal, dan
jatuh tempo.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

Property 11: Preservation — Migrasi terpisah yang aman & idempotent

_For any_ eksekusi ulang file migrasi baru di atas skema `final_schema.sql`, eksekusi SHALL
berhasil tanpa error (idempotent) dan `final_schema.sql` SHALL tidak berubah.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4**

Property 12: Preservation — Optimasi performa tidak mengubah hasil

_For any_ query daftar/hitungan yang diberi index, pagination, atau filter selektif, data yang
ditampilkan di UI (isi, urutan, dan agregat) SHALL identik dengan perilaku sebelumnya; dan
pembaruan realtime SHALL tidak menghasilkan data duplikat.

**Validates: Requirements 8.3, 8.4, 9.3, 9.5, 10.3, 10.4**

Property 13: Preservation — Logika bisnis murni tetap konsisten pasca-refactor

_For any_ himpunan `bills`+`payments`, fungsi murni `billStatus` SHALL mengembalikan
`lunas`/`pending`/`ditolak`/`belum` sesuai prioritas yang sama, dan `myBills` SHALL memfilter
tagihan `approved` yang `target_user_id` NULL atau sama dengan `userId`; perilaku tampak pengguna
(isi notifikasi, alur verifikasi, tampilan thread) SHALL tetap sama setelah ekstraksi modul
bersama.

**Validates: Requirements 13.3, 14.2**

---

## Fix Implementation

### Fase 1 — File migrasi baru (satu file, idempotent)

**File**: `supabase/migrations/20260701000000_security_fixes.sql` (BARU — `final_schema.sql`
tidak diedit).

```sql
-- =============================================================
-- WARGACONNECT — SECURITY FIXES (Fase 1)
-- Idempotent; jalankan di Supabase SQL Editor di atas final_schema.sql.
-- Memetakan R1..R6 (RLS/skema) + index awal. Aman dijalankan ulang.
-- =============================================================

-- -------------------------------------------------------------
-- R1: profiles UPDATE — penjagaan kolom sensitif via BEFORE UPDATE trigger.
--     (WITH CHECK tidak bisa membandingkan NEW vs OLD, sehingga dipakai trigger.)
-- -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profiles_sensitive_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Admin/superadmin boleh mengubah kolom apa pun (termasuk status/persetujuan).
  IF public.is_admin_or_super(auth.uid()) THEN
    RETURN NEW;
  END IF;
  -- Non-admin: kolom sensitif harus tidak berubah (kalau berubah → tolak).
  IF NEW.status          IS DISTINCT FROM OLD.status
     OR NEW.approved_at     IS DISTINCT FROM OLD.approved_at
     OR NEW.approved_by     IS DISTINCT FROM OLD.approved_by
     OR NEW.rejected_reason IS DISTINCT FROM OLD.rejected_reason THEN
    RAISE EXCEPTION 'Tidak diizinkan mengubah kolom status/persetujuan pada profiles';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_guard_sensitive ON public.profiles;
CREATE TRIGGER trg_profiles_guard_sensitive
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profiles_sensitive_columns();

-- Pertegas policy self-update dengan WITH CHECK kepemilikan baris (row-level).
DROP POLICY IF EXISTS "User dapat update profil sendiri" ON public.profiles;
CREATE POLICY "User dapat update profil sendiri"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());
-- Policy "Admin dapat update semua profil" tetap; trigger mengizinkan admin apa pun.

-- -------------------------------------------------------------
-- R2: bills UPDATE — segregation of duties via WITH CHECK berbasis nilai baris baru.
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Bendahara update tagihan" ON public.bills;
CREATE POLICY "Bendahara update tagihan"
  ON public.bills FOR UPDATE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()))
  WITH CHECK (public.is_bendahara_or_super(auth.uid()) AND status <> 'approved');

DROP POLICY IF EXISTS "Admin approve tagihan" ON public.bills;
CREATE POLICY "Admin approve tagihan"
  ON public.bills FOR UPDATE TO authenticated
  USING (public.is_admin_or_super(auth.uid()))
  WITH CHECK (public.is_admin_or_super(auth.uid()));
-- Semantik: bendahara murni tidak bisa lolos WITH CHECK saat status='approved'
-- (policy bendahara menolak 'approved', policy admin butuh is_admin_or_super). Admin/super bisa.

-- -------------------------------------------------------------
-- R3: DELETE policy untuk bills & complaints.
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Bendahara/super hapus tagihan" ON public.bills;
CREATE POLICY "Bendahara/super hapus tagihan"
  ON public.bills FOR DELETE TO authenticated
  USING (public.is_bendahara_or_super(auth.uid()));

DROP POLICY IF EXISTS "Staff hapus keluhan / warga hapus miliknya" ON public.complaints;
CREATE POLICY "Staff hapus keluhan / warga hapus miliknya"
  ON public.complaints FOR DELETE TO authenticated
  USING (public.is_admin_or_super(auth.uid()) OR user_id = auth.uid());

-- -------------------------------------------------------------
-- R4: payments UPDATE untuk warga (kirim ulang bukti).
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Warga kirim ulang pembayaran" ON public.payments;
CREATE POLICY "Warga kirim ulang pembayaran"
  ON public.payments FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status IN ('ditolak','pending'))
  WITH CHECK (user_id = auth.uid() AND status = 'pending');
-- Warga hanya bisa mengubah baris miliknya yang belum lunas dan hasilnya harus 'pending'
-- (tidak bisa self-set 'lunas'). Policy "Bendahara verifikasi pembayaran" tetap (R4.5).

-- -------------------------------------------------------------
-- R5: activity_logs INSERT harus user_id = auth.uid().
--     Fungsi SECURITY DEFINER (bypass RLS) tetap dapat menulis (R5.3).
-- -------------------------------------------------------------
DROP POLICY IF EXISTS "Insert log oleh authenticated" ON public.activity_logs;
CREATE POLICY "Insert log oleh authenticated"
  ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
-- Policy SELECT activity_logs tidak diubah (R5.4).

-- -------------------------------------------------------------
-- R8 (awal): index untuk kolom FK & filter yang sering dipakai (Fase 2 melengkapi).
-- Idempotent; hasil query tidak berubah.
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_payments_user_id            ON public.payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_bill_id            ON public.payments(bill_id);
CREATE INDEX IF NOT EXISTS idx_payments_status             ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_bills_status                ON public.bills(status);
CREATE INDEX IF NOT EXISTS idx_bills_due_date              ON public.bills(due_date);
CREATE INDEX IF NOT EXISTS idx_bills_target_user_id        ON public.bills(target_user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_user_id          ON public.complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status           ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id       ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_fintx_tanggal               ON public.finance_transactions(tanggal);
CREATE INDEX IF NOT EXISTS idx_fintx_payment_id            ON public.finance_transactions(payment_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id       ON public.activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at    ON public.activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id          ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_complaint_replies_complaint ON public.complaint_replies(complaint_id);
CREATE INDEX IF NOT EXISTS idx_expense_requests_req_by     ON public.expense_requests(requested_by);
CREATE INDEX IF NOT EXISTS idx_expense_requests_status     ON public.expense_requests(status);
```

> Catatan idempotensi (R7): seluruh objek memakai `DROP ... IF EXISTS`/`CREATE OR REPLACE`/
> `CREATE INDEX IF NOT EXISTS`, jadi file bisa dijalankan ulang tanpa error. Setiap blok diberi
> komentar `-- Rn:` (R7.4).

### Fase 1 — Perubahan sisi klien (surfacing silent failure + notifikasi tertarget)

**a) `bendahara.tsx` — `TagihanSection.remove` (R3.2, R3.3):** minta baris yang terhapus dan
perlakukan 0-baris sebagai gagal.
```ts
const remove = async (b: BillRow) => {
  const { data, error } = await supabase
    .from("bills").delete().eq("id", b.id).select("id");   // .select() → tahu jumlah baris
  if (error) { toast.error(error.message); return; }
  if (!data || data.length === 0) {
    toast.error("Gagal menghapus tagihan", { description: "Anda mungkin tidak berwenang atau tagihan sudah tidak ada." });
    return;
  }
  toast.success("Tagihan dihapus");
  setDeleteFor(null);
  void reload();
};
```

**b) `warga.tsx` — `UploadBuktiDialog.submit` (R4.4):** pada cabang `existing`, minta baris hasil
update dan gagal bila 0-baris.
```ts
if (existing) {
  const { data, error } = await supabase.from("payments").update({
    nominal: Number(nominal), bukti_url, catatan, status: "pending",
  }).eq("id", existing.id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("Tidak ada pembayaran yang diperbarui. Kirim ulang hanya untuk pembayaran milik Anda yang belum lunas.");
  }
} else { /* INSERT seperti semula */ }
```

**c) `admin.tsx` — `TagihanApprovalSection.approve` (R6):** kirim notifikasi sesuai `target_user_id`.
```ts
// Ganti blok "Notifikasi ke semua warga":
let recipientIds: string[] = [];
if (b.target_user_id) {
  recipientIds = [b.target_user_id];                       // R6.2/R6.3: hanya warga target
} else {
  const { data: wargaRoles } = await supabase
    .from("user_roles").select("user_id").eq("role", "warga");
  recipientIds = (wargaRoles ?? []).map((w: {user_id:string}) => w.user_id); // R6.1: semua warga
}
if (recipientIds.length) {
  await supabase.from("notifications").insert(recipientIds.map((uid) => ({
    user_id: uid, judul: "Tagihan Baru Tersedia",
    isi: `${b.judul} — ${rupiah(Number(b.nominal))}. Jatuh tempo ${tanggalSingkat(b.due_date)}. Silakan bayar melalui menu Tagihan.`,
    tipe: "info", link: "/warga",
  })));
}
```

### Fase 2 — Performa

**R8 (index):** seluruh daftar index sudah dimasukkan ke migrasi Fase 1 (blok R8) memakai
`CREATE INDEX IF NOT EXISTS`. Tidak ada perubahan `final_schema.sql`.

**R9 (pagination via `.range()`):** terapkan pada daftar berpotensi besar — `VerifikasiSection`
(`bendahara.tsx`), `TransaksiSection`, `TagihanApprovalSection`, `KeluhanSection`. Pola:

```ts
const PAGE = 20;
const [page, setPage] = useState(0);
const [total, setTotal] = useState(0);

const reload = async () => {
  const from = page * PAGE, to = from + PAGE - 1;
  // Agregat/hitungan penuh untuk badge (R9.3) — count only, head:true (index-friendly).
  const { count } = await supabase.from("payments")
    .select("id", { count: "exact", head: true }).eq("status", "pending");
  setTotal(count ?? 0);
  // Halaman data (replace state, bukan append → aman untuk realtime, R9.5).
  const { data: pays } = await supabase.from("payments")
    .select("id,nominal,status,bukti_url,catatan,created_at,user_id,bill_id")
    .order("created_at", { ascending: false })
    .range(from, to);
  // ...merge dengan bills/profiles selektif (R10)...
};
```
- Kontrol halaman disembunyikan bila `total <= PAGE` (R9.4).
- Handler realtime tetap memanggil `reload()` (refetch halaman aktif) → tidak ada duplikasi (R9.5).

**R10 (query selektif):** hindari fetch seluruh `profiles`/`user_roles`.
- `VerifikasiSection.reload` / `KeluhanSection.reload` / (logika verifikasi): setelah mengambil
  halaman `payments`/`complaints`, kumpulkan `userIds`/`billIds` unik lalu:
  ```ts
  const userIds = Array.from(new Set(pays.map(p => p.user_id)));
  const billIds = Array.from(new Set(pays.map(p => p.bill_id)));
  const [{ data: profs }, { data: bills }] = await Promise.all([
    supabase.from("profiles").select("id,nama,blok_rumah").in("id", userIds),
    supabase.from("bills").select("id,judul").in("id", billIds),
  ]);
  ```
- `TagihanSection.reload` (`bendahara.tsx`): pertahankan pola pisah-query (menghindari kegagalan
  join RLS, R10.4), tetapi `user_roles` tetap dipakai untuk memfilter staf; kolom sudah eksplisit.
- Semua `select("*")` yang tidak perlu diganti daftar kolom eksplisit (R10.2). Hasil yang tampil
  identik (R10.3).

### Fase 3 — Cleanup, UX & Testing

**R11 — Hapus dead code:**
- Hapus file `src/lib/mock-auth.ts` dan `src/lib/mock-data.ts`.
- Di `admin.tsx`, hapus fungsi `PembayaranSection`, `PaymentRow`, `KeuanganSection`, dan
  `NewTxDialog` (versi admin). Bersihkan import yang jadi tak terpakai (mis. `TrendingUp`,
  `TrendingDown` bila hanya dipakai `KeuanganSection`; verifikasi dengan lint). `npm run build` &
  `npm run lint` harus lolos (R11.3). Verifikasi pembayaran yang aktif tetap di `bendahara.tsx`
  (R11.4).

**R12 — Keputusan elemen skema tak terpakai (didokumentasikan):**
- **Kolom `archived`**: **DIPERTAHANKAN sebagai scaffolding berdokumentasi.** Alasan: dipakai
  policy SELECT `announcements` (`archived = false`) dan `finance_transactions` (`archived = false`);
  menghapusnya bersifat destruktif dan mengubah visibilitas data (R12.3). Rencana masa depan:
  fitur arsip lunak (soft-delete) untuk pengumuman/transaksi. **Tidak ada `DROP COLUMN`** (R12.2, R12.4).
- **Tabel `announcement_comments`**: **DIPERTAHANKAN sebagai scaffolding berdokumentasi** untuk
  fitur komentar pengumuman yang direncanakan; policy RLS-nya sudah benar. **Tidak ada `DROP TABLE`.**
- Keputusan ini dicatat di dokumen desain ini (memenuhi R12.1). Perubahan destruktif hanya bila
  pengguna mengonfirmasi eksplisit di kemudian hari.

**R13 — Ekstraksi modul bersama:**
- **Thread keluhan** → hook baru `src/hooks/use-complaint-thread.ts`:
  ```ts
  export function useComplaintThread(complaintId: string, opts: {
    open: boolean; notifyTargets: "staff" | "owner"; ownerId?: string; complaintTitle: string;
  }) { /* load replies + map nama via profiles.in('id', ids) + send + insert notifikasi */ }
  ```
  Dipakai oleh `ComplaintThread` (admin) dan `KeluhanThreadDialog` (warga). Perbedaan hanya target
  notifikasi (staff vs pemilik keluhan) → parameter `notifyTargets`. Perilaku tampak sama (R13.3).
- **Verifikasi pembayaran** → fungsi bersama `src/lib/payments.ts`:
  ```ts
  export async function verifyPayment(args: {
    payment: { id: string; user_id: string; nominal: number; bills?: { judul: string|null }|null };
    accept: boolean; actorId: string;
  }): Promise<{ ok: boolean; error?: string }> {
    // update status/verified_by/verified_at → jika accept insert finance_transactions → insert notifikasi
  }
  ```
  Dipakai `VerifikasiSection.verify` (`bendahara.tsx`). Isi notifikasi & alur identik (R13.3).
- `npm run build`/`npm run lint` harus lolos (R13.4).
- **Fungsi murni yang diekstrak untuk testabilitas (R14.2):** pindahkan `billStatus` dan `myBills`
  dari `warga.tsx` ke `src/lib/bills.ts`:
  ```ts
  export type BillLike = { id: string; status: string; target_user_id: string | null };
  export type PaymentLike = { bill_id: string; status: "pending"|"lunas"|"ditolak" };
  export function billStatus(billId: string, payments: PaymentLike[]): "lunas"|"pending"|"ditolak"|"belum";
  export function myBills<T extends BillLike>(bills: T[], userId: string): T[];
  ```
  `warga.tsx` mengimpor dari modul ini (perilaku tak berubah).

**R14 — Setup Vitest:**
- Tambah devDependencies: `vitest`, `@vitest/coverage-v8` (opsional). Tidak butuh
  `jsdom`/testing-library untuk unit test logika murni.
- `package.json` scripts: tambah `"test": "vitest run"` (sekali jalan, tanpa watch — R14.1, R14.4).
- Tambah konfigurasi test di `vite.config.ts` (atau `vitest.config.ts`):
  ```ts
  /// <reference types="vitest" />
  // test: { environment: "node", include: ["src/**/*.test.ts"] }
  ```
- File test yang ditambahkan (R14.2):
  - `src/lib/bills.test.ts` — `billStatus` (prioritas lunas > pending > ditolak > belum) & `myBills`
    (filter `approved` + `target_user_id` NULL/self).
  - `src/lib/format.test.ts` — `rupiah`, `tanggalSingkat`, `exportCsv` (escaping).
  - `src/lib/payments.test.ts` — cabang logika `verifyPayment` (accept → insert transaksi; reject →
    tidak) dengan Supabase client di-mock via `vi.mock`.
- Skenario sensitif-RLS (R1–R6) tidak dapat diuji penuh tanpa DB → disediakan checklist SQL manual
  (lihat Testing Strategy) sebagai pemenuhan R14.3.
- Penambahan test tidak boleh memutus `npm run build`/`npm run lint` (R14.5): file test di luar
  build klien; ESLint tetap lolos.

---

## Testing Strategy

### Validation Approach

Dua fase: (1) **surface counterexamples** yang mendemonstrasikan bug pada kode belum-diperbaiki;
lalu (2) verifikasi fix bekerja dan perilaku non-bug dipertahankan. Untuk aturan RLS yang butuh DB,
digunakan checklist SQL manual di Supabase (karena tidak ada eksekusi DB otomatis).

### Exploratory Bug Condition Checking

**Goal**: Konfirmasi/menyangkal root cause dengan mereproduksi bug sebelum fix.

**Test Cases (jalankan pada kondisi belum-diperbaiki):**
1. **R1**: sebagai warga (klien), `update({status:'active'}).eq('id', self)` → saat ini berhasil (bug).
2. **R2**: sebagai bendahara, `update({status:'approved'}).eq('id', billMilikSendiri)` → berhasil (bug).
3. **R3**: sebagai bendahara, klik "Hapus Tagihan" → toast sukses tetapi baris masih ada (silent fail).
4. **R4**: sebagai warga, kirim ulang bukti pembayaran `ditolak` → toast "Bukti dikirim" tetapi
   status tak berubah (0 baris, silent fail).
5. **R5**: sebagai warga, insert `activity_logs` dengan `user_id` admin → berhasil (bug).
6. **R6**: admin menyetujui tagihan `target_user_id` spesifik → semua warga menerima notifikasi (bug).

**Expected Counterexamples**: operasi terlarang berhasil / operasi gagal dilaporkan sukses —
mengonfirmasi akar masalah (policy tanpa `WITH CHECK`/DELETE, `WITH CHECK (true)`, cek klien tak
lengkap, broadcast tanpa syarat).

### Fix Checking

**Goal**: Untuk semua input yang memenuhi C(X), fungsi/policy setelah fix menghasilkan P.
```
FOR ALL input WHERE isBugCondition_Rn(input) DO
  ASSERT operasi_setelah_fix(input) = ditolak / disurfacing-sebagai-error / tertarget-benar
END FOR
```

**Checklist SQL manual (R14.3) — jalankan di Supabase SQL Editor dengan `SET request.jwt.claims`
untuk mensimulasikan warga/bendahara/admin:**
- R1: UPDATE `profiles.status` sebagai warga → ERROR/ditolak; sebagai admin → sukses.
- R2: UPDATE `bills SET status='approved'` sebagai bendahara → ditolak; sebagai admin → sukses;
  `status='pending_approval'` sebagai bendahara → sukses.
- R3: DELETE `bills` sebagai bendahara/super → 1 baris; sebagai warga → 0 baris/ditolak.
  DELETE `complaints` sebagai admin/super → sukses; warga hanya baris `user_id=self`.
- R4: UPDATE `payments` milik sendiri `ditolak→pending` sebagai warga → sukses;
  `→lunas` → ditolak; milik warga lain → ditolak; verifikasi bendahara → sukses.
- R5: INSERT `activity_logs` `user_id<>auth.uid()` → ditolak; `=auth.uid()` → sukses;
  jalankan approve/reject expense (memicu trigger) → log tetap tertulis.
- R6: setujui tagihan `target_user_id` spesifik → hanya 1 baris `notifications`; `NULL` → N baris.

### Preservation Checking

**Goal**: Untuk semua input yang TIDAK memenuhi C(X), perilaku setelah fix sama dengan sebelumnya.
```
FOR ALL input WHERE NOT isBugCondition_Rn(input) DO
  ASSERT perilaku_setelah_fix(input) = perilaku_sebelum_fix(input)
END FOR
```
Property-based/manual checks untuk:
- Verifikasi bendahara (R4.5 / Property 7), approval admin (Property 4), update profil non-sensitif
  & approval admin (Property 2), log via trigger + SELECT (Property 9), notifikasi
  `target_user_id=NULL` (Property 10).
- Fase 2: bandingkan hasil daftar & agregat sebelum/sesudah index+pagination+query selektif
  (Property 12) — set data identik, urutan identik, tidak ada duplikasi realtime.

### Unit Tests (Vitest, `vitest run`)
- `billStatus` — prioritas status & kasus kosong (`belum`).
- `myBills` — filter `approved` + `target_user_id` NULL/self; abaikan draft/pending_approval.
- `rupiah`/`tanggalSingkat`/`exportCsv` — format & escaping CSV.
- `verifyPayment` — cabang accept (insert transaksi + notifikasi) vs reject (hanya notifikasi),
  dengan Supabase client di-mock.

### Property-Based Tests (opsional, direkomendasikan)
- Generate array acak `bills`+`payments` → invarian `billStatus`: jika ada `lunas` maka hasil
  `lunas`; jika tak ada pembayaran maka `belum`.
- Generate `bills` dengan `target_user_id` acak → `myBills(userId)` hanya memuat tagihan yang
  relevan bagi `userId`.

### Integration Tests (bila lingkungan Supabase tersedia)
- Alur end-to-end kirim-ulang bukti (warga) → verifikasi (bendahara) → notifikasi (warga).
- Alur buat tagihan (bendahara) → setujui (admin) → notifikasi tertarget (warga target saja).
- Hapus tagihan (bendahara) → daftar konsisten; hapus oleh warga → ditolak.

---

## Ringkasan Traceability

| Requirement | Properti | Mekanisme utama |
|---|---|---|
| R1 | 1, 2 | Trigger `guard_profiles_sensitive_columns` + WITH CHECK kepemilikan |
| R2 | 3, 4 | WITH CHECK `status <> 'approved'` (bendahara) + policy admin |
| R3 | 5 | DELETE policy bills/complaints + `.select()` cek 0-baris di klien |
| R4 | 6, 7 | Policy UPDATE warga (`USING` ditolak/pending, `WITH CHECK` pending) + cek klien |
| R5 | 8, 9 | `WITH CHECK (user_id = auth.uid())`; trigger SECURITY DEFINER bypass RLS |
| R6 | 10 | Notifikasi bersyarat `target_user_id` di `approve` |
| R7 | 11 | Satu file migrasi baru, idempotent, komentar per-R |
| R8, R9, R10 | 12 | Index, `.range()`, `.in()/.eq()` + kolom eksplisit; hasil identik |
| R11 | — | Hapus mock-*.ts, PembayaranSection/PaymentRow/KeuanganSection/NewTxDialog admin |
| R12 | — | `archived` & `announcement_comments` dipertahankan (didokumentasikan, non-destruktif) |
| R13 | 13 | `useComplaintThread`, `verifyPayment`, ekstrak `bills.ts` |
| R14 | 13 | Vitest + `test` script + unit test logika murni + checklist SQL manual |

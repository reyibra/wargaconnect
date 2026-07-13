# Perbaikan Pendaftaran Warga (Warga Registration Fix) — Bugfix Design

## Overview

Pendaftaran akun warga melalui halaman `/register` gagal total. Handler `onSubmit`
di `src/routes/register.tsx` memanggil `supabase.auth.signUp()` dengan opsi
`options.emailRedirectTo`, yang memaksa Supabase Auth mengirim email konfirmasi
bawaan. Dua kegagalan berurutan muncul: (1) Supabase Auth menolak alamat email
dengan "Email address is invalid", dan (2) percobaan ulang menabrak "email rate
limit exceeded" karena batas kirim SMTP bawaan sangat rendah.

Inti masalahnya: **aktivasi akun warga tidak bergantung pada konfirmasi email**.
Trigger basis data `public.handle_new_user` membuat baris `profiles`
(`status = 'pending_verification'`) dan peran `warga` segera setelah baris
`auth.users` dibuat, lalu aktivasi ditentukan oleh persetujuan admin RT
(`status` → `active`). Jadi ketergantungan pada konfirmasi email adalah
persyaratan yang keliru dan justru memblokir seluruh onboarding.

Strategi perbaikan bersifat minimal dan menyentuh dua sisi:

1. **Sisi kode** (`src/routes/register.tsx`): hapus opsi `emailRedirectTo` dari
   panggilan `signUp` (pertahankan `options.data` untuk metadata trigger), lalu
   petakan galat Supabase ke pesan Bahasa Indonesia yang jelas sambil
   mempertahankan data formulir yang sudah diisi.
2. **Sisi konfigurasi Supabase**: nonaktifkan "Confirm email" agar `signUp` tidak
   memicu pengiriman email konfirmasi dan tidak menahan pembuatan sesi/akun pada
   konfirmasi email, sehingga alur persetujuan admin yang mengatur aktivasi.
   Tinjau juga pengaturan validasi email dan batas laju (rate limit) auth.

## Glossary

- **Bug_Condition (C)**: Kondisi yang memicu bug — pengiriman formulir pendaftaran
  yang valid (lolos Zod) memanggil `signUp` dengan konfirmasi email aktif,
  sehingga gagal dengan "Email address is invalid" atau "email rate limit
  exceeded" alih-alih membuat akun.
- **Property (P)**: Perilaku yang diinginkan untuk C — `signUp` berhasil membuat
  akun autentikasi tanpa terhalang konfirmasi email; `profiles` + peran `warga`
  dengan `status = 'pending_verification'` terbentuk (via trigger); pengguna
  diarahkan ke `/menunggu-persetujuan`; galat yang sah ditampilkan dalam Bahasa
  Indonesia dengan data formulir dipertahankan.
- **Preservation**: Perilaku yang sudah benar dan harus tetap identik — validasi
  Zod, pesan "Email sudah terdaftar", alur login, dan trigger `handle_new_user`.
- **handle_new_user**: Fungsi trigger `SECURITY DEFINER` (`AFTER INSERT ON
  auth.users`, lihat `supabase/migrations/20260628000000_final_schema.sql` dan
  `20260516054853_...sql`) yang menyisipkan `profiles`
  (`status='pending_verification'`, `profile_completed=false`) dan peran `warga`.
- **emailRedirectTo**: Opsi `signUp` yang, jika diisi, mengaktifkan pengiriman
  email konfirmasi Supabase dan menetapkan URL redirect setelah konfirmasi.
- **Confirm email**: Pengaturan Supabase Auth (Authentication → Providers → Email)
  yang, jika aktif, mewajibkan konfirmasi email sebelum sesi aktif dan memicu
  pengiriman email konfirmasi saat `signUp`.
- **pending_verification → active**: Transisi status akun yang dikendalikan oleh
  persetujuan admin RT (`PersetujuanSection` di `admin.tsx`), bukan oleh email.

## Bug Details

### Bug Condition

Bug muncul ketika calon warga mengirim formulir pendaftaran yang **lolos validasi
Zod** (nama ≥ 3, email format valid, no_hp valid, blok terisi, password ≥ 8,
konfirmasi cocok), tetapi panggilan `supabase.auth.signUp()` menyertakan
`options.emailRedirectTo` sementara project Supabase mengaktifkan "Confirm email".
Akibatnya Supabase Auth menjalankan jalur email konfirmasi dan gagal, bukan
membuat akun.

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input of type RegistrationSubmission
         { nama, email, no_hp, blok_rumah, password, konfirmasi }
  OUTPUT: boolean

  RETURN passesClientValidation(input)          -- schema.safeParse sukses
         AND NOT emailAlreadyRegistered(input.email)  -- bukan kasus duplikat
         AND emailConfirmationFlowInvoked(input) -- signUp memakai emailRedirectTo
                                                 --   & "Confirm email" aktif
         AND signUpFails(input)                  -- "Email address is invalid"
                                                 --   ATAU "email rate limit exceeded"
                                                 --   ATAU akun tidak terbuat
END FUNCTION
```

### Examples

- **Email valid ditolak**: Mengirim `email = "testeer@wargaconnect.id"` (lolos Zod)
  → diharapkan akun terbuat & redirect `/menunggu-persetujuan`; aktual muncul
  toast "Email address is invalid", tidak ada akun.
- **Rate limit pada percobaan ulang**: Mengulang pendaftaran setelah gagal →
  diharapkan tetap bisa mendaftar; aktual muncul "email rate limit exceeded",
  tidak ada akun.
- **Pesan galat mentah**: Kegagalan apa pun dari Supabase → diharapkan pesan
  Bahasa Indonesia yang jelas; aktual pesan Inggris mentah tanpa panduan.
- **Tidak ada profil/peran**: Karena gagal di Auth, tidak ada baris `profiles`
  maupun `user_roles` (peran `warga`) yang terbentuk — akun tak bisa lanjut ke
  tahap persetujuan admin.
- **Edge — email valid & konfirmasi email dimatikan**: Setelah perbaikan,
  `signUp` tanpa `emailRedirectTo` pada project dengan "Confirm email" nonaktif →
  akun terbuat, trigger mengisi `profiles`/`warga`, redirect ke
  `/menunggu-persetujuan`.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Validasi klien Zod tetap memblokir data tidak valid (email salah format,
  password < 8, konfirmasi tidak cocok, no_hp tidak valid) dengan pesan yang
  sudah ada (Requirement 3.1).
- Email yang sudah terdaftar tetap menampilkan pesan "Email sudah terdaftar"
  (Requirement 3.2).
- Alur login pengguna yang sudah punya akun tetap mengautentikasi dan mengarahkan
  berdasarkan peran & status seperti sebelumnya (Requirement 3.3).
- Trigger `handle_new_user` tetap membuat `profiles` (`status =
  'pending_verification'`, `profile_completed = false`) dan peran `warga` saat
  akun baru berhasil dibuat (Requirement 3.4).
- Redirect sukses tetap menuju `/menunggu-persetujuan` dan tetap menampilkan toast
  sukses "Pendaftaran terkirim. Tunggu persetujuan admin RT.".

**Scope:**
Semua input yang **tidak** memenuhi bug condition harus benar-benar tidak
terpengaruh oleh perbaikan ini, termasuk:
- Pengiriman formulir tidak valid (ditangani Zod sebelum menyentuh Supabase).
- Email duplikat (kasus "sudah terdaftar").
- Seluruh alur login dan proses persetujuan admin (`admin.tsx`).
- Semua trigger dan kebijakan basis data selain yang berkaitan dengan pembuatan
  akun (tidak ada perubahan skema pada perbaikan ini).

_Catatan: perilaku benar yang diharapkan untuk input buggy didefinisikan pada
bagian Correctness Properties (Property 1). Bagian ini fokus pada apa yang TIDAK
boleh berubah._

## Hypothesized Root Cause

Berdasarkan analisis kode dan deskripsi bug, penyebab paling mungkin:

1. **Konfirmasi email yang tak perlu dipicu dari kode**: `onSubmit` di
   `src/routes/register.tsx` mengirim `options.emailRedirectTo =
   `${window.location.origin}/login``. Opsi ini menandakan Supabase untuk
   menjalankan alur email konfirmasi (mengirim email + menetapkan redirect),
   padahal aktivasi diatur admin RT. Ini pemicu langsung sisi kode.

2. **Pengaturan project "Confirm email" aktif**: Dengan "Confirm email" ON,
   `signUp` berusaha mengirim email konfirmasi via SMTP bawaan Supabase yang
   berbatas laju sangat rendah → "email rate limit exceeded" pada percobaan
   berulang. Ini penyebab sisi konfigurasi.

3. **Validasi/penolakan alamat email oleh Supabase Auth**: Pesan "Email address
   is invalid" berasal dari validasi email di sisi Supabase Auth (bukan Zod).
   Perlu ditinjau apakah berasal dari pembatasan domain/validasi ketat sehingga
   alamat seperti `testeer@wargaconnect.id` ditolak. Penonaktifan alur konfirmasi
   email menghilangkan langkah kirim email, dan peninjauan pengaturan validasi
   memastikan alamat sah tidak ditolak.

4. **Penanganan galat generik**: Handler menampilkan `error.message` mentah
   (Inggris) untuk semua galat non-duplikat, sehingga pengguna tidak memperoleh
   panduan Bahasa Indonesia.

Hipotesis utama: menghapus `emailRedirectTo` (kode) **dan** menonaktifkan "Confirm
email" (konfigurasi) menghilangkan ketergantungan pada konfirmasi email, sehingga
`signUp` berhasil dan trigger `handle_new_user` mengisi `profiles`/`warga`.

## Correctness Properties

Property 1: Bug Condition - Pendaftaran Warga Berhasil Tanpa Konfirmasi Email

_For any_ pengiriman formulir pendaftaran di mana bug condition berlaku
(`isBugCondition` mengembalikan true — form valid, email belum terdaftar), fungsi
pendaftaran yang telah diperbaiki SHALL membuat akun autentikasi Supabase dengan
sukses tanpa ditolak sebagai "invalid" dan tanpa terhalang batas laju email
konfirmasi, memicu trigger `handle_new_user` untuk membuat `profiles`
(`status = 'pending_verification'`) beserta peran `warga`, lalu mengarahkan
pengguna ke `/menunggu-persetujuan`. Bila terjadi kegagalan yang sah, sistem SHALL
menampilkan pesan Bahasa Indonesia yang jelas dan mempertahankan data formulir.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

Property 2: Preservation - Perilaku Non-Bug Tidak Berubah

_For any_ input di mana bug condition TIDAK berlaku (`isBugCondition`
mengembalikan false) — form tidak valid (diblokir Zod), email sudah terdaftar,
alur login, atau operasi trigger/basis data lain — kode yang diperbaiki SHALL
menghasilkan perilaku yang persis sama dengan kode asli: validasi Zod tetap
memblokir input buruk, pesan "Email sudah terdaftar" tetap muncul, login tetap
mengarahkan berdasarkan peran & status, dan trigger `handle_new_user` tetap
membuat `profiles` + peran `warga`.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

## Fix Implementation

### Changes Required

Dengan asumsi analisis akar masalah benar, perbaikan menyentuh sisi kode dan sisi
konfigurasi Supabase.

**File**: `src/routes/register.tsx`

**Function**: `RegisterPage.onSubmit`

**Specific Changes**:
1. **Hapus `emailRedirectTo`**: Buang `options.emailRedirectTo` dari panggilan
   `supabase.auth.signUp()`. Pertahankan `options.data` (`nama`, `no_hp`,
   `blok_rumah`) karena dipakai oleh trigger `handle_new_user` melalui
   `NEW.raw_user_meta_data`.

   ```ts
   const { error } = await supabase.auth.signUp({
     email: parsed.data.email,
     password: parsed.data.password,
     options: {
       data: {
         nama: parsed.data.nama,
         no_hp: parsed.data.no_hp,
         blok_rumah: parsed.data.blok_rumah,
       },
     },
   });
   ```

2. **Pemetaan galat ke Bahasa Indonesia**: Ganti penampilan `error.message` mentah
   dengan fungsi pemetaan yang mengubah galat umum Supabase menjadi pesan Bahasa
   Indonesia yang ramah, sambil mempertahankan pesan "Email sudah terdaftar" yang
   sudah ada:
   - `"already registered"` / `"User already registered"` → "Email sudah
     terdaftar" (tidak berubah — preservation 3.2).
   - `"rate limit"` / `"email rate limit exceeded"` → pesan Bahasa Indonesia yang
     menjelaskan agar mencoba beberapa saat lagi (idealnya tidak muncul lagi
     setelah konfirmasi email dimatikan).
   - `"invalid"` (alamat email) → pesan Bahasa Indonesia yang meminta pengguna
     memeriksa alamat email.
   - Fallback → pesan generik Bahasa Indonesia ("Pendaftaran gagal. Silakan coba
     lagi.").

3. **Pertahankan data formulir saat gagal**: Pastikan `setForm(...)` tidak
   mengosongkan state saat galat (handler saat ini sudah `return` tanpa
   me-reset form — perilaku ini dipertahankan agar Requirement 2.3 terpenuhi).

4. **Tidak mengubah jalur sukses**: Toast sukses dan `navigate({ to:
   "/menunggu-persetujuan" })` tetap sama.

**Konfigurasi Supabase (Authentication → Providers → Email / Auth settings)**:

5. **Nonaktifkan "Confirm email"**: Matikan kewajiban konfirmasi email agar
   `signUp` tidak mengirim email konfirmasi dan tidak menahan pembuatan akun pada
   konfirmasi. Aktivasi tetap diatur alur persetujuan admin RT
   (`status = 'pending_verification'` → `active`).

6. **Tinjau validasi email & rate limit**: Verifikasi tidak ada pembatasan yang
   menolak alamat email sah (mis. pengaturan yang memblokir domain tertentu), dan
   pastikan batas laju auth wajar untuk pengujian. Jika kelak konfirmasi email
   diperlukan, konfigurasikan SMTP kustom dengan batas memadai (di luar cakupan
   perbaikan ini).

_Catatan: perbaikan ini tidak mengubah skema/trigger basis data. `handle_new_user`
tetap berjalan apa adanya (preservation 3.4)._

## Testing Strategy

### Validation Approach

Pendekatan dua fase: pertama, munculkan counterexample yang mendemonstrasikan bug
pada kode/konfigurasi yang belum diperbaiki; kemudian verifikasi perbaikan bekerja
benar dan mempertahankan perilaku yang sudah ada.

### Exploratory Bug Condition Checking

**Goal**: Memunculkan counterexample yang mendemonstrasikan bug SEBELUM perbaikan
diterapkan. Mengonfirmasi atau menyangkal analisis akar masalah. Jika disangkal,
hipotesis perlu disusun ulang.

**Test Plan**: Simulasikan `onSubmit` dengan input form valid dan mock/stub
`supabase.auth.signUp` untuk meniru perilaku Supabase saat "Confirm email" aktif
dan `emailRedirectTo` dikirim. Amati bahwa panggilan menyertakan `emailRedirectTo`
dan handler menampilkan pesan galat mentah. Untuk sisi konfigurasi, jalankan
percobaan pendaftaran manual terhadap project (staging) yang belum diubah.

**Test Cases**:
1. **Email valid ditolak** (`testeer@wargaconnect.id`): Simulasikan `signUp`
   mengembalikan galat "Email address is invalid"; assert handler menampilkan
   pesan (mentah) dan tidak melakukan navigasi. (Akan gagal pada kode belum
   diperbaiki — pesan Inggris, tidak ada akun.)
2. **Rate limit pada percobaan ulang**: Simulasikan `signUp` mengembalikan
   "email rate limit exceeded"; assert tidak ada navigasi. (Menunjukkan
   ketergantungan pada email konfirmasi.)
3. **`emailRedirectTo` terkirim**: Assert argumen `signUp` pada kode belum
   diperbaiki menyertakan `options.emailRedirectTo` (memicu jalur email).
4. **Edge — tanpa profil/peran**: Karena `signUp` gagal, trigger tidak berjalan;
   verifikasi (manual/integration) tidak ada baris `profiles`/`user_roles`.

**Expected Counterexamples**:
- `signUp` gagal dengan "Email address is invalid" atau "email rate limit
  exceeded" untuk input yang seharusnya sah.
- Kemungkinan penyebab: `emailRedirectTo` memicu konfirmasi email; "Confirm email"
  aktif; validasi email/rate limit Supabase.

### Fix Checking

**Goal**: Verifikasi bahwa untuk semua input di mana bug condition berlaku, fungsi
yang diperbaiki menghasilkan perilaku yang diharapkan.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := onSubmit_fixed(input)
  ASSERT signUpCalledWithout(result, 'emailRedirectTo')
  ASSERT signUpCalledWith(result, options.data = {nama, no_hp, blok_rumah})
  ASSERT accountCreated(result)                 -- via trigger: profiles + warga
  ASSERT profileStatus(result) = 'pending_verification'
  ASSERT navigatedTo(result, '/menunggu-persetujuan')
  ASSERT onLegitFailure(result) => indonesianMessageShown AND formPreserved
END FOR
```

### Preservation Checking

**Goal**: Verifikasi bahwa untuk semua input di mana bug condition TIDAK berlaku,
fungsi yang diperbaiki menghasilkan hasil yang sama dengan fungsi asli.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT onSubmit_original(input) = onSubmit_fixed(input)
END FOR
```

**Testing Approach**: Property-based testing disarankan untuk preservation karena:
- Menghasilkan banyak kasus uji otomatis di seluruh domain input formulir.
- Menangkap edge case yang mungkin terlewat oleh unit test manual.
- Memberikan jaminan kuat bahwa perilaku tak berubah untuk semua input non-bug.

**Test Plan**: Amati perilaku pada kode BELUM diperbaiki untuk input non-bug
(form tidak valid, email duplikat, login), lalu tulis property-based test yang
menangkap perilaku tersebut dan pastikan tetap identik setelah perbaikan.

**Test Cases**:
1. **Validasi Zod**: Amati bahwa form tidak valid (email salah, password < 8,
   konfirmasi tidak cocok, no_hp tidak valid) diblokir dengan pesan Zod pada kode
   belum diperbaiki; tulis test agar tetap identik setelah perbaikan.
2. **Email duplikat**: Amati bahwa galat "registered" menghasilkan "Email sudah
   terdaftar"; verifikasi tetap identik setelah perbaikan.
3. **Alur login**: Amati bahwa login mengarahkan berdasarkan peran & status;
   verifikasi tidak terpengaruh perbaikan.
4. **Trigger `handle_new_user`**: Verifikasi (integration) bahwa saat akun baru
   berhasil dibuat, `profiles` (`pending_verification`) + peran `warga` terbentuk.

### Unit Tests

- Uji `onSubmit` memanggil `signUp` TANPA `emailRedirectTo` dan DENGAN
  `options.data` yang benar.
- Uji pemetaan pesan galat: "registered" → "Email sudah terdaftar"; "rate limit"
  → pesan Indonesia; "invalid" → pesan Indonesia; lainnya → fallback Indonesia.
- Uji navigasi ke `/menunggu-persetujuan` dan toast sukses pada jalur sukses.
- Uji bahwa data formulir dipertahankan setelah galat.
- Uji validasi Zod memblokir setiap field tidak valid (preservation).

### Property-Based Tests

- Bangkitkan data formulir valid acak dan verifikasi `signUp` selalu dipanggil
  tanpa `emailRedirectTo` serta metadata `data` cocok dengan input.
- Bangkitkan input tidak valid acak dan verifikasi Zod selalu memblokir sebelum
  menyentuh Supabase (preservation).
- Bangkitkan variasi pesan galat Supabase dan verifikasi selalu terpetakan ke
  pesan Bahasa Indonesia yang sesuai (tanpa membocorkan pesan Inggris mentah,
  kecuali kategori yang sudah dipetakan).

### Integration Tests

- Alur penuh: submit form valid → akun terbuat → `profiles`/`warga`
  `pending_verification` → redirect `/menunggu-persetujuan` (pada project dengan
  "Confirm email" dinonaktifkan).
- Alur duplikat: submit email yang sudah terdaftar → "Email sudah terdaftar",
  tidak ada akun baru.
- Alur admin: setelah pendaftaran, admin RT menyetujui → `status` menjadi
  `active`; verifikasi aktivasi tidak bergantung pada konfirmasi email.

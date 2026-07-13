# Implementation Plan

- [x] 1. Tulis exploration test untuk bug condition (SEBELUM perbaikan)
  - **Property 1: Bug Condition** - Pendaftaran Warga Gagal Karena Konfirmasi Email
  - **CRITICAL**: Test ini HARUS GAGAL pada kode yang belum diperbaiki — kegagalan mengonfirmasi bug ada
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: Test ini meng-encode perilaku yang diharapkan — ia akan memvalidasi perbaikan ketika lolos setelah implementasi
  - **GOAL**: Memunculkan counterexample yang mendemonstrasikan bug
  - **Scoped PBT Approach**: Karena `isBugCondition` menuntut form valid (lolos Zod) + email belum terdaftar + alur konfirmasi email aktif, scope property ke form valid acak yang di-generate; mock `supabase.auth.signUp` untuk meniru perilaku saat "Confirm email" aktif dan `emailRedirectTo` dikirim
  - Setup: buat file `src/routes/register.test.ts` (vitest), mock modul `@/integrations/supabase/client` dan `sonner`
  - Test A — `emailRedirectTo` terkirim: jalankan `onSubmit`/handler pada kode belum diperbaiki, assert argumen `supabase.auth.signUp` menyertakan `options.emailRedirectTo` (dari Bug Condition di design)
  - Test B — email valid ditolak: mock `signUp` mengembalikan galat "Email address is invalid", assert TIDAK ada navigasi ke `/menunggu-persetujuan` dan toast menampilkan pesan mentah Inggris (bukan Bahasa Indonesia)
  - Test C — rate limit pada percobaan ulang: mock `signUp` mengembalikan "email rate limit exceeded", assert TIDAK ada navigasi
  - Jalankan test dengan `npm test` pada UNFIXED code
  - **EXPECTED OUTCOME**: Test GAGAL (benar — membuktikan bug ada: `emailRedirectTo` terkirim, pesan bukan Bahasa Indonesia, tidak ada akun)
  - Dokumentasikan counterexample yang ditemukan (mis. "signUp dipanggil dengan emailRedirectTo; galat 'Email address is invalid' ditampilkan mentah, tanpa navigasi")
  - Tandai task selesai ketika test ditulis, dijalankan, dan kegagalan didokumentasikan
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Tulis preservation property tests (SEBELUM perbaikan)
  - **Property 2: Preservation** - Perilaku Non-Bug Tidak Berubah
  - **IMPORTANT**: Ikuti metodologi observation-first — amati perilaku kode BELUM diperbaiki, lalu tulis test yang menangkapnya
  - Observasi & tangkap dengan property-based test (generate input acak) untuk domain non-bug:
    - Validasi Zod: untuk semua form dengan email salah format / password < 8 / konfirmasi tidak cocok / no_hp tidak valid, `onSubmit` diblokir dengan pesan Zod dan `supabase.auth.signUp` TIDAK pernah dipanggil (Preservation Requirement 3.1)
    - Email duplikat: ketika `signUp` mengembalikan galat mengandung "registered", toast menampilkan "Email sudah terdaftar" (Preservation Requirement 3.2)
  - Property-based testing menghasilkan banyak kasus otomatis untuk jaminan lebih kuat
  - Jalankan test dengan `npm test` pada UNFIXED code
  - **EXPECTED OUTCOME**: Test LOLOS (mengonfirmasi baseline yang harus dipertahankan)
  - _Catatan: Preservation untuk alur login (3.3) dan trigger `handle_new_user` (3.4) diverifikasi lewat integration/manual test pada task 4 karena berada di sisi basis data/rute lain._
  - Tandai task selesai ketika test ditulis, dijalankan, dan lolos pada unfixed code
  - _Requirements: 3.1, 3.2_

- [x] 3. Perbaikan pendaftaran warga (hapus ketergantungan konfirmasi email)

  - [x] 3.1 Refactor handler agar dapat diuji dan terapkan perbaikan kode
    - Ekstrak pemetaan pesan galat ke fungsi murni `mapSignUpError(message: string): string` yang dapat di-export untuk pengujian
    - Pemetaan: mengandung "registered" → "Email sudah terdaftar" (TIDAK berubah); mengandung "rate limit" → pesan Bahasa Indonesia (mis. "Terlalu banyak percobaan. Coba lagi beberapa saat."); mengandung "invalid" → pesan Bahasa Indonesia (mis. "Alamat email tidak dapat digunakan. Periksa kembali email Anda."); fallback → "Pendaftaran gagal. Silakan coba lagi."
    - Di `onSubmit`: hapus `options.emailRedirectTo` dari panggilan `supabase.auth.signUp()`, pertahankan `options.data` (`nama`, `no_hp`, `blok_rumah`) untuk trigger `handle_new_user`
    - Gunakan `mapSignUpError(error.message)` saat menampilkan toast galat
    - Pastikan `setForm` tidak dikosongkan saat galat (data formulir dipertahankan)
    - Jangan ubah jalur sukses: toast "Pendaftaran terkirim. Tunggu persetujuan admin RT." dan `navigate({ to: "/menunggu-persetujuan" })`
    - _Bug_Condition: isBugCondition(input) — form valid, email belum terdaftar, `signUp` memakai emailRedirectTo & "Confirm email" aktif (dari design)_
    - _Expected_Behavior: expectedBehavior(result) — akun terbuat tanpa emailRedirectTo, trigger mengisi profiles/warga (pending_verification), redirect ke /menunggu-persetujuan, galat sah tampil dalam Bahasa Indonesia & form dipertahankan (dari design)_
    - _Preservation: Validasi Zod, "Email sudah terdaftar", alur login, trigger handle_new_user (dari design)_
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.2 (MANUAL) Konfigurasi Supabase Dashboard — nonaktifkan konfirmasi email
    - **Task manual yang harus dilakukan pengguna** — tidak bisa diselesaikan lewat kode
    - Di Supabase Dashboard → Authentication → Providers → Email: nonaktifkan "Confirm email" agar `signUp` tidak memicu pengiriman email konfirmasi dan tidak menahan pembuatan akun pada konfirmasi
    - Tinjau pengaturan validasi email & rate limit auth: pastikan tidak ada pembatasan yang menolak alamat email sah (mis. `testeer@wargaconnect.id`) dan batas laju wajar untuk pengujian
    - Verifikasi manual: daftarkan email valid baru → tidak muncul "Email address is invalid" / "email rate limit exceeded"; akun terbuat dan redirect ke `/menunggu-persetujuan`
    - _Requirements: 2.1, 2.2_

  - [x] 3.3 Verifikasi exploration test bug condition kini LOLOS
    - **Property 1: Expected Behavior** - Pendaftaran Warga Berhasil Tanpa Konfirmasi Email
    - **IMPORTANT**: Jalankan ulang test YANG SAMA dari task 1 — jangan tulis test baru
    - Test dari task 1 meng-encode perilaku yang diharapkan; ketika lolos, ia mengonfirmasi Expected Behavior terpenuhi
    - Perbarui/lengkapi assertion agar mencerminkan perbaikan: `signUp` dipanggil TANPA `emailRedirectTo` dan DENGAN `options.data` yang benar; galat sah dipetakan ke Bahasa Indonesia via `mapSignUpError`; jalur sukses menavigasi ke `/menunggu-persetujuan`
    - Jalankan dengan `npm test`
    - **EXPECTED OUTCOME**: Test LOLOS (mengonfirmasi bug telah diperbaiki)
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.4 Verifikasi preservation tests tetap LOLOS
    - **Property 2: Preservation** - Perilaku Non-Bug Tidak Berubah
    - **IMPORTANT**: Jalankan ulang test YANG SAMA dari task 2 — jangan tulis test baru
    - Jalankan preservation property tests dari task 2 dengan `npm test`
    - **EXPECTED OUTCOME**: Test LOLOS (mengonfirmasi tidak ada regresi pada validasi Zod & pesan "Email sudah terdaftar")
    - _Requirements: 3.1, 3.2_

- [x] 4. (Opsional) Integration test alur penuh & preservation sisi basis data
  - Alur penuh: submit form valid → akun terbuat → `profiles`/`warga` `pending_verification` → redirect `/menunggu-persetujuan` (pada project dengan "Confirm email" dinonaktifkan)
  - Alur duplikat: submit email yang sudah terdaftar → "Email sudah terdaftar", tidak ada akun baru
  - Preservation trigger `handle_new_user`: verifikasi saat akun baru dibuat, `profiles` (`pending_verification`, `profile_completed=false`) + peran `warga` terbentuk
  - Preservation alur login: verifikasi login mengarahkan berdasarkan peran & status seperti sebelumnya
  - _Requirements: 2.4, 3.3, 3.4_

- [x] 5. Checkpoint — pastikan semua test lolos
  - Jalankan seluruh suite dengan `npm test` dan pastikan semua lolos
  - Jalankan `npm run lint` untuk memastikan tidak ada galat lint pada perubahan
  - Konfirmasi task manual 3.2 (konfigurasi Supabase) sudah dilakukan sebelum pengujian end-to-end
  - Jika ada pertanyaan atau kegagalan tak terduga, tanyakan kepada pengguna

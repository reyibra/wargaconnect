# Requirements Document — WargaConnect Critical Fixes

## Introduction

Dokumen ini merangkum hasil audit menyeluruh (end-to-end) aplikasi WargaConnect
(TanStack Start + React 19 + Supabase) menjadi requirement yang dapat diverifikasi.
Setiap temuan telah dikonfirmasi terhadap kode nyata di `src/` dan skema SQL
`supabase/migrations/20260628000000_final_schema.sql`.

Perbaikan dieksekusi secara **bertahap (phased)** dalam tiga fase berurutan:

- **Fase 1 — Perbaikan Keamanan & Bug Kritis (WAJIB).** Menutup celah RLS/skema
  yang memungkinkan bypass otorisasi dan bug yang menyebabkan aksi gagal secara diam-diam.
- **Fase 2 — Performa.** Menghilangkan full table scan dan fetch berlebihan.
- **Fase 3 — Cleanup, UX & Testing.** Membersihkan dead code aplikasi, mengurangi
  duplikasi, dan menambah dasar pengujian otomatis.

### Prinsip Eksekusi & Batasan Delivery

- Fase 1 harus selesai dan terverifikasi sebelum Fase 2, dan Fase 2 sebelum Fase 3.
- Semua perbaikan RLS/skema dikirim sebagai **file migrasi BARU yang terpisah**
  (mis. `supabase/migrations/202xxxxx_security_fixes.sql`) berisi statement
  `DROP POLICY` / `CREATE POLICY` (dan `CREATE INDEX`) yang ditumpuk di atas
  `final_schema.sql`. File `final_schema.sql` **tidak boleh** diedit.
- Tidak tersedia tool eksekusi database langsung. Pengguna menjalankan SQL secara
  manual di Supabase SQL Editor, sehingga migrasi harus idempotent bila memungkinkan
  (`DROP POLICY IF EXISTS`, `CREATE INDEX IF NOT EXISTS`).
- Ruang lingkup cleanup dibatasi pada **dead code aplikasi + setup testing dasar**.
  Folder non-aplikasi (`ponytail-main`, `baoyu-design-main`, `venv`, `penulisan`,
  file `.docx`/`.pdf`) tidak disentuh.

---

# FASE 1 — Perbaikan Keamanan & Bug Kritis (WAJIB)

## Requirement 1: RLS `profiles` UPDATE tidak boleh mengizinkan warga mengubah kolom sensitif

**Konteks temuan.** Policy `"User dapat update profil sendiri"` pada tabel `profiles`
hanya memiliki klausa `USING (id = auth.uid())` tanpa `WITH CHECK` yang membatasi kolom.
Akibatnya warga dapat memanggil Supabase API secara langsung untuk menyetel
`status = 'active'` sendiri, sepenuhnya melewati proses persetujuan admin
(`PersetujuanSection` di `admin.tsx`).

**User Story:** Sebagai admin RT, saya ingin status akun dan field persetujuan hanya
dapat diubah oleh admin/superadmin, sehingga warga tidak dapat mengaktifkan akunnya
sendiri tanpa persetujuan.

### Acceptance Criteria

1.1 WHEN seorang warga memanggil UPDATE pada baris `profiles` miliknya sendiri melalui API THEN sistem SHALL menolak (atau mengabaikan) perubahan pada kolom `status`, `approved_at`, `approved_by`, dan `rejected_reason`.
1.2 WHEN seorang warga mengubah kolom profil non-sensitif miliknya (mis. `nama`, `no_hp`, `alamat_lengkap`, `avatar_url`, `ktp_url`, `profile_completed`) THEN sistem SHALL tetap mengizinkan perubahan tersebut.
1.3 WHEN seorang warga mencoba menyetel `status = 'active'` pada baris miliknya melalui API langsung THEN akun tersebut SHALL tetap tidak aktif sampai admin/superadmin menyetujuinya.
1.4 WHEN admin atau superadmin melakukan UPDATE pada baris `profiles` mana pun (termasuk `status`) THEN sistem SHALL tetap mengizinkan perubahan tersebut.
1.5 WHEN warga mencoba melakukan UPDATE pada baris `profiles` milik warga lain THEN sistem SHALL menolak perubahan tersebut.

## Requirement 2: RLS `bills` UPDATE harus menegakkan segregation of duties

**Konteks temuan.** Policy `"Bendahara update tagihan"` dan `"Admin approve tagihan"`
pada tabel `bills` hanya memiliki `USING (...)` tanpa `WITH CHECK`. Akibatnya bendahara
dapat men-set `status = 'approved'` dan `approved_by` pada tagihan buatannya sendiri
melalui API langsung, melewati persetujuan admin (`TagihanApprovalSection` di `admin.tsx`).

**User Story:** Sebagai admin RT, saya ingin hanya admin/superadmin yang dapat menyetujui
tagihan, sehingga bendahara tidak bisa menyetujui tagihannya sendiri (pemisahan wewenang).

### Acceptance Criteria

2.1 WHEN bendahara melakukan UPDATE pada `bills` yang tidak mengubah `status` menjadi `approved` (mis. mengoreksi `judul`, `nominal`, `due_date`, atau menyetel `status = 'pending_approval'`) THEN sistem SHALL mengizinkan perubahan tersebut.
2.2 WHEN bendahara mencoba men-set `status = 'approved'` pada `bills` melalui API langsung THEN sistem SHALL menolak perubahan tersebut.
2.3 WHEN admin atau superadmin men-set `status = 'approved'` beserta `approved_by = auth.uid()` dan `approved_at` THEN sistem SHALL mengizinkan perubahan tersebut.
2.4 WHEN admin atau superadmin menolak tagihan dengan menyetel `status = 'archived'` dan `rejection_reason` THEN sistem SHALL mengizinkan perubahan tersebut.
2.5 WHEN pengguna dengan peran `warga` mencoba melakukan UPDATE apa pun pada `bills` THEN sistem SHALL menolak perubahan tersebut.

## Requirement 3: RLS DELETE policy untuk `bills` dan `complaints`

**Konteks temuan.** Tabel `bills` dan `complaints` tidak memiliki policy DELETE sama sekali.
Tombol "Hapus Tagihan" pada `bendahara.tsx` (`TagihanSection.remove` memanggil
`supabase.from("bills").delete()`) tidak menghapus baris apa pun karena RLS memblokir DELETE,
namun UI tetap menampilkan toast sukses — kegagalan diam-diam (silent failure) di produksi.

**User Story:** Sebagai bendahara, saya ingin tombol hapus tagihan benar-benar menghapus
data, sehingga daftar tagihan konsisten dengan tindakan yang saya lakukan.

### Acceptance Criteria

3.1 WHEN bendahara atau superadmin menghapus sebuah `bills` melalui UI THEN sistem SHALL menghapus baris tersebut dari database.
3.2 WHEN operasi DELETE pada `bills` ditolak oleh RLS THEN UI SHALL menampilkan pesan error, bukan pesan sukses.
3.3 WHEN operasi DELETE pada `bills` berhasil menghapus 0 baris (tidak ada yang cocok/diblokir) THEN UI SHALL memperlakukannya sebagai kegagalan dan tidak menampilkan toast sukses.
3.4 WHEN staff yang berwenang (admin/superadmin) menghapus sebuah `complaints` THEN sistem SHALL menghapus baris tersebut, dan pengguna dengan peran `warga` SHALL tidak dapat menghapus keluhan milik orang lain.
3.5 WHEN warga menghapus keluhan miliknya sendiri (jika fitur ini diaktifkan) THEN sistem SHALL mengizinkannya HANYA untuk baris dengan `user_id = auth.uid()`.

## Requirement 4: Warga harus dapat mengirim ulang bukti pembayaran setelah ditolak

**Konteks temuan.** Tabel `payments` hanya punya policy INSERT untuk warga dan UPDATE untuk
bendahara — tidak ada UPDATE untuk warga. Namun `UploadBuktiDialog` di `warga.tsx` memanggil
`supabase.from("payments").update({... status: "pending"}).eq("id", existing.id)` ketika ada
pembayaran sebelumnya (kasus kirim ulang setelah `ditolak`). Update ini terblokir RLS dan
gagal secara diam-diam (0 baris terpengaruh, tanpa error).

**User Story:** Sebagai warga, ketika pembayaran saya ditolak, saya ingin dapat mengunggah
ulang bukti dan mengembalikan status ke `pending`, sehingga pembayaran saya dapat diverifikasi ulang.

### Acceptance Criteria

4.1 WHEN warga melakukan UPDATE pada baris `payments` miliknya (`user_id = auth.uid()`) yang berstatus `ditolak` untuk mengunggah ulang bukti THEN sistem SHALL mengizinkan perubahan `bukti_url`, `nominal`, `catatan`, dan menyetel `status = 'pending'`.
4.2 WHEN warga mencoba men-set `status = 'lunas'` pada pembayaran miliknya melalui API langsung THEN sistem SHALL menolak perubahan tersebut.
4.3 WHEN warga mencoba melakukan UPDATE pada `payments` milik warga lain THEN sistem SHALL menolak perubahan tersebut.
4.4 WHEN warga mengirim ulang bukti dan operasi update tidak mengubah baris apa pun THEN UI SHALL menampilkan error alih-alih pesan sukses.
4.5 WHEN bendahara/superadmin memverifikasi pembayaran (`status` → `lunas`/`ditolak`, mengisi `verified_by`, `verified_at`) THEN sistem SHALL tetap mengizinkan perubahan tersebut (perilaku lama dipertahankan).

## Requirement 5: RLS `activity_logs` INSERT harus mencegah pemalsuan `user_id`

**Konteks temuan.** Policy `"Insert log oleh authenticated"` menggunakan `WITH CHECK (true)`
sehingga pengguna mana pun dapat menyisipkan baris `activity_logs` dengan `user_id` milik
orang lain, memungkinkan audit trail dipalsukan.

**User Story:** Sebagai admin RT, saya ingin setiap entri log aktivitas terikat pada
pengguna yang benar-benar membuatnya, sehingga audit trail dapat dipercaya.

### Acceptance Criteria

5.1 WHEN pengguna terautentikasi menyisipkan `activity_logs` dengan `user_id = auth.uid()` THEN sistem SHALL mengizinkan insert tersebut.
5.2 WHEN pengguna menyisipkan `activity_logs` dengan `user_id` yang bukan miliknya THEN sistem SHALL menolak insert tersebut.
5.3 WHEN log dibuat oleh fungsi/trigger `SECURITY DEFINER` sistem (mis. `handle_expense_request_decision`, `notify_admins_new_expense_request`) THEN penulisan log SHALL tetap berhasil (perilaku lama dipertahankan).
5.4 WHEN kebijakan baru diterapkan THEN kemampuan baca `activity_logs` yang sudah ada (admin/super lihat semua, bendahara lihat semua, warga lihat miliknya) SHALL tetap tidak berubah.

## Requirement 6: Notifikasi tagihan baru hanya dikirim ke penerima yang ditargetkan

**Konteks temuan.** Saat admin menyetujui tagihan (`TagihanApprovalSection.approve` di
`admin.tsx`), notifikasi "Tagihan Baru Tersedia" dikirim ke SEMUA warga
(`user_roles ... .eq("role","warga")`) tanpa memperhatikan `target_user_id`. Tagihan yang
ditargetkan ke satu warga/blok tetap membuat seluruh warga menerima notifikasi yang tidak relevan.

**User Story:** Sebagai warga, saya hanya ingin menerima notifikasi untuk tagihan yang
memang ditujukan kepada saya, sehingga notifikasi tetap relevan.

### Acceptance Criteria

6.1 WHEN admin menyetujui tagihan dengan `target_user_id` bernilai NULL (untuk seluruh warga) THEN sistem SHALL mengirim notifikasi ke semua warga.
6.2 WHEN admin menyetujui tagihan dengan `target_user_id` bernilai spesifik THEN sistem SHALL mengirim notifikasi hanya ke warga tersebut.
6.3 WHEN tagihan dibuat per blok (menghasilkan beberapa baris `bills` dengan `target_user_id` masing-masing) THEN persetujuan setiap tagihan SHALL menghasilkan notifikasi hanya untuk warga target dari tagihan itu.
6.4 WHEN notifikasi tagihan dikirim THEN isi notifikasi SHALL tetap memuat judul, nominal, dan tanggal jatuh tempo (perilaku lama dipertahankan).
6.5 WHEN warga yang bukan target sebuah tagihan memeriksa notifikasinya THEN ia SHALL tidak menerima notifikasi untuk tagihan tersebut.

## Requirement 7: Perbaikan RLS/skema dikirim sebagai migrasi terpisah yang aman

**User Story:** Sebagai pengembang yang menjalankan SQL secara manual di Supabase,
saya ingin seluruh perbaikan keamanan berada dalam satu file migrasi baru yang idempotent,
sehingga saya bisa menerapkannya dengan aman tanpa mengubah `final_schema.sql`.

### Acceptance Criteria

7.1 WHEN perbaikan RLS Fase 1 disiapkan THEN semuanya SHALL berada dalam satu file migrasi baru (mis. `supabase/migrations/202xxxxx_security_fixes.sql`) dan `final_schema.sql` SHALL tidak diubah.
7.2 WHEN file migrasi mengganti policy yang ada THEN file SHALL menggunakan `DROP POLICY IF EXISTS` sebelum `CREATE POLICY` agar dapat dijalankan ulang dengan aman.
7.3 WHEN file migrasi dijalankan pada database yang sudah berisi skema `final_schema.sql` THEN eksekusi SHALL berhasil tanpa error dan tanpa perlu langkah manual tambahan.
7.4 WHEN file migrasi selesai disusun THEN file SHALL menyertakan komentar ringkas yang memetakan setiap blok ke requirement (R1–R6) yang diperbaikinya.

---

# FASE 2 — Performa

## Requirement 8: Index database untuk kolom yang sering difilter dan diurutkan

**Konteks temuan.** Tidak ada `CREATE INDEX` di seluruh migrasi (selain PK dan constraint UNIQUE).
Setiap query `.eq()`/`.order()` (mis. `payments.status`, `payments.user_id`, `bills.status`,
`bills.due_date`, `complaints.status`, `complaints.user_id`, `finance_transactions.tanggal`,
`notifications.user_id`, `activity_logs.created_at`) menjadi full table scan.

**User Story:** Sebagai pengguna, saya ingin daftar dan hitungan memuat dengan cepat seiring
bertambahnya data, sehingga aplikasi tetap responsif.

### Acceptance Criteria

8.1 WHEN migrasi index diterapkan THEN sistem SHALL memiliki index pada kolom foreign key dan kolom filter yang sering dipakai, minimal: `payments(user_id)`, `payments(bill_id)`, `payments(status)`, `bills(status)`, `bills(due_date)`, `bills(target_user_id)`, `complaints(user_id)`, `complaints(status)`, `notifications(user_id)`, `finance_transactions(tanggal)`, `finance_transactions(payment_id)`, `activity_logs(user_id)`, `activity_logs(created_at)`, `user_roles(user_id)`, `complaint_replies(complaint_id)`, `expense_requests(requested_by)`, `expense_requests(status)`.
8.2 WHEN index dibuat THEN pernyataan SHALL menggunakan `CREATE INDEX IF NOT EXISTS` agar idempotent dan tidak mengubah `final_schema.sql`.
8.3 WHEN sebuah query yang sebelumnya full scan (mis. hitung `payments` berstatus `pending`) dijalankan setelah index diterapkan THEN query SHALL memanfaatkan index (bukan sequential scan) pada dataset yang cukup besar.
8.4 WHEN index ditambahkan THEN hasil dan urutan data yang dikembalikan setiap query SHALL tetap sama seperti sebelumnya (index tidak mengubah korektheid, hanya performa).

## Requirement 9: Pagination untuk daftar berukuran besar

**Konteks temuan.** Tidak ada pagination di mana pun (`.range()` tidak digunakan; hanya
sedikit `.limit()` di tampilan detail). Query daftar utama (`bills`, `payments`,
`finance_transactions`, `complaints`) mengambil seluruh baris tabel.

**User Story:** Sebagai pengguna pada halaman dengan banyak data, saya ingin data dimuat
per halaman, sehingga waktu muat dan penggunaan memori tetap terkendali.

### Acceptance Criteria

9.1 WHEN daftar yang berpotensi besar dimuat (verifikasi pembayaran, transaksi kas, daftar tagihan, daftar keluhan) THEN sistem SHALL mengambil data secara berhalaman menggunakan rentang/limit alih-alih seluruh tabel.
9.2 WHEN pengguna meminta halaman berikutnya THEN sistem SHALL mengambil batch baris berikutnya tanpa memuat ulang seluruh dataset.
9.3 WHEN sebuah daftar diberi pagination THEN agregat/hitungan yang ditampilkan (mis. jumlah pending) SHALL tetap akurat terhadap keseluruhan dataset, bukan hanya halaman yang terlihat.
9.4 WHEN jumlah data lebih kecil dari satu halaman THEN UI SHALL menampilkan seluruh data tanpa kontrol pagination yang membingungkan.
9.5 WHEN pagination diterapkan THEN pembaruan realtime yang sudah ada (Supabase channels) SHALL tetap berfungsi tanpa menyebabkan data duplikat pada tampilan.

## Requirement 10: Query selektif alih-alih mengambil seluruh tabel `profiles`/`user_roles`

**Konteks temuan.** Beberapa alur mengambil seluruh tabel `profiles` dan `user_roles` untuk
operasi sederhana (mis. `bendahara.tsx` VerifikasiSection mengambil semua profil untuk memetakan
nama; `admin.tsx` WargaListInner dan penargetan tagihan mengambil semua peran). Ini boros seiring
pertumbuhan data.

**User Story:** Sebagai pengembang, saya ingin query hanya mengambil kolom dan baris yang
diperlukan, sehingga transfer data dan beban memori minimal.

### Acceptance Criteria

10.1 WHEN sebuah tampilan hanya membutuhkan sebagian baris `profiles`/`user_roles` (mis. nama untuk kumpulan `user_id` tertentu) THEN sistem SHALL memfilter dengan `.in()`/`.eq()` alih-alih mengambil seluruh tabel.
10.2 WHEN sebuah query hanya membutuhkan kolom tertentu THEN query SHALL memilih kolom tersebut secara eksplisit (tidak `select("*")` saat tidak diperlukan).
10.3 WHEN optimasi query diterapkan THEN data yang ditampilkan di UI SHALL tetap identik dengan perilaku sebelumnya.
10.4 WHEN pola "split query lalu merge di client" yang sudah ada dipertahankan (untuk menghindari kegagalan join RLS) THEN query hasil pecahan SHALL tetap difilter secara selektif berdasarkan `user_id` yang relevan.

---

# FASE 3 — Cleanup, UX & Testing

## Requirement 11: Hapus dead code aplikasi

**Konteks temuan (terkonfirmasi).** `src/lib/mock-auth.ts` dan `src/lib/mock-data.ts` tidak
diimpor di mana pun. Fungsi `PembayaranSection` (baris ~539) dan `KeuanganSection` (baris ~661)
di `admin.tsx` didefinisikan tetapi tidak pernah dirender (tidak ada di tipe `Section` maupun
switch render `AdminApp`).

**User Story:** Sebagai pengembang, saya ingin kode mati dihapus, sehingga basis kode lebih
kecil dan lebih mudah dipelihara.

### Acceptance Criteria

11.1 WHEN cleanup dilakukan THEN file `src/lib/mock-auth.ts` dan `src/lib/mock-data.ts` SHALL dihapus.
11.2 WHEN cleanup dilakukan THEN fungsi `PembayaranSection` dan `KeuanganSection` yang tidak terpakai di `admin.tsx` (beserta helper yang hanya dipakai olehnya, mis. `PaymentRow` dan `NewTxDialog` khusus admin bila tidak dipakai lagi) SHALL dihapus.
11.3 WHEN kode mati telah dihapus THEN `npm run build` dan `npm run lint` SHALL berhasil tanpa error atau referensi yang menggantung.
11.4 WHEN kode mati telah dihapus THEN seluruh fungsionalitas yang masih dipakai (verifikasi pembayaran di `bendahara.tsx`, section admin yang aktif) SHALL tetap bekerja seperti semula.

## Requirement 12: Keputusan atas kolom `archived` dan tabel `announcement_comments` yang tidak terpakai

**Konteks temuan (terkonfirmasi).** Kolom `archived` (boolean) ada di 5 tabel
(`announcements`, `bills`, `payments`, `finance_transactions`, `complaints`, `expense_requests`)
namun tidak pernah di-set/dibaca oleh kode aplikasi (kata "archived" di `admin.tsx` merujuk pada
nilai enum `bill_status`, bukan kolom boolean). Tabel `announcement_comments` tidak memiliki UI apa pun.

**User Story:** Sebagai pengembang, saya ingin skema dan kode hanya memuat elemen yang benar-benar
dipakai, atau elemen scaffolding didokumentasikan dengan jelas, sehingga tidak ada ambiguitas.

### Acceptance Criteria

12.1 WHEN keputusan diambil THEN setiap elemen tak terpakai (`archived`, `announcement_comments`) SHALL secara eksplisit ditetapkan untuk "dipertahankan sebagai scaffolding berdokumentasi" atau "dihentikan pemakaiannya", dan keputusan itu SHALL dicatat di dokumen desain.
12.2 WHEN sebuah elemen skema diputuskan untuk dipertahankan THEN kolom/tabel tersebut SHALL tidak dihapus dari database (menghindari perubahan destruktif) dan tetap dijelaskan penggunaannya di masa depan.
12.3 WHEN policy yang bergantung pada `archived` sudah ada (mis. SELECT `announcements`/`finance_transactions` dengan `archived = false`) THEN perubahan apa pun SHALL mempertahankan perilaku visibilitas data yang ada saat ini.
12.4 WHEN cleanup Fase 3 selesai THEN tidak ada perubahan destruktif pada data produksi (DROP COLUMN/DROP TABLE) yang dilakukan tanpa konfirmasi eksplisit pengguna.

## Requirement 13: Kurangi duplikasi logika lintas peran

**Konteks temuan (terkonfirmasi).** Logika balasan keluhan digandakan antara `ComplaintThread`
(`admin.tsx`) dan `KeluhanThreadDialog` (`warga.tsx`) — keduanya memuat `complaint_replies`,
memetakan nama profil, mengirim balasan, dan mengirim notifikasi. Logika verifikasi pembayaran
digandakan antara `VerifikasiSection.verify` (`bendahara.tsx`) dan `PembayaranSection.verify`
(`admin.tsx`).

**User Story:** Sebagai pengembang, saya ingin logika yang identik disatukan, sehingga perbaikan
bug cukup dilakukan di satu tempat dan risiko divergensi berkurang.

### Acceptance Criteria

13.1 WHEN duplikasi thread keluhan ditangani THEN logika muat balasan + kirim balasan + notifikasi SHALL diekstrak ke satu modul/hook bersama yang dipakai oleh sisi admin dan warga.
13.2 WHEN duplikasi verifikasi pembayaran ditangani THEN logika update status + insert transaksi keuangan + notifikasi SHALL diekstrak ke satu fungsi/hook bersama.
13.3 WHEN logika disatukan THEN perilaku yang tampak bagi pengguna (isi notifikasi, alur verifikasi, tampilan percakapan) SHALL tetap sama seperti sebelumnya.
13.4 WHEN refactor selesai THEN `npm run build` dan `npm run lint` SHALL berhasil dan alur terkait tetap berfungsi.

## Requirement 14: Setup pengujian otomatis untuk alur kritis dan sensitif-RLS

**Konteks temuan (terkonfirmasi).** Tidak ada framework pengujian di `package.json` (tidak ada
vitest/jest/testing-library). Proyek memakai Vite 7, sehingga Vitest adalah pilihan natural.

**User Story:** Sebagai pengembang, saya ingin dasar pengujian otomatis untuk alur kritis dan
aturan RLS, sehingga perbaikan Fase 1 tidak mengalami regresi di kemudian hari.

### Acceptance Criteria

14.1 WHEN setup testing dilakukan THEN Vitest SHALL ditambahkan sebagai devDependency beserta skrip `test` (dijalankan dalam mode sekali jalan, mis. `vitest run`).
14.2 WHEN test ditulis THEN test SHALL mencakup logika non-UI yang kritis, mis. penentuan status tagihan (`billStatus`), filter `myBills` terhadap `target_user_id`, dan logika verifikasi/notifikasi bersama hasil Requirement 13.
14.3 WHEN perilaku sensitif-RLS tidak dapat diuji sepenuhnya tanpa database THEN pengembang SHALL menyediakan minimal daftar cek/verifikasi yang dapat dijalankan (atau test terintegrasi bila lingkungan Supabase tersedia) yang menegaskan skenario R1–R6 (mis. warga tidak bisa self-approve, kirim ulang bukti berhasil).
14.4 WHEN suite test dijalankan via skrip `test` THEN test SHALL berjalan tanpa memerlukan watch mode dan lulus pada kondisi baseline.
14.5 WHEN CI/skrip lint dijalankan THEN penambahan test SHALL tidak memutus `npm run build` maupun `npm run lint`.

---

## Ringkasan Verifikasi Temuan (dikonfirmasi terhadap kode)

| # | Temuan | Lokasi terkonfirmasi | Fase |
|---|--------|----------------------|------|
| R1 | `profiles` UPDATE tanpa WITH CHECK kolom | `final_schema.sql` policy "User dapat update profil sendiri" | 1 |
| R2 | `bills` UPDATE tanpa WITH CHECK | policy "Bendahara update tagihan" & "Admin approve tagihan" | 1 |
| R3 | `bills`/`complaints` tanpa DELETE policy; hapus silent-fail | tidak ada policy DELETE; `bendahara.tsx` `remove()` | 1 |
| R4 | Warga tak bisa UPDATE `payments` saat kirim ulang | tidak ada policy; `warga.tsx` `UploadBuktiDialog.submit` | 1 |
| R5 | `activity_logs` INSERT `WITH CHECK (true)` | policy "Insert log oleh authenticated" | 1 |
| R6 | Notifikasi tagihan ke semua warga | `admin.tsx` `TagihanApprovalSection.approve` | 1 |
| R8 | Tidak ada index selain PK/unique | 0 `CREATE INDEX` di semua migrasi | 2 |
| R9 | Tidak ada pagination | 0 `.range()`; list utama fetch semua baris | 2 |
| R10 | Fetch seluruh `profiles`/`user_roles` | `bendahara.tsx`, `admin.tsx` | 2 |
| R11 | Dead code | `mock-auth.ts`, `mock-data.ts`, `PembayaranSection`, `KeuanganSection` | 3 |
| R12 | `archived` & `announcement_comments` tak terpakai | 5+ tabel; 0 referensi UI | 3 |
| R13 | Duplikasi logika | thread keluhan & verifikasi pembayaran | 3 |
| R14 | Nol coverage test | tidak ada framework di `package.json` | 3 |

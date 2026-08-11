# Bugfix Report — Batch 5 (Pre-Batch 5 Fix Pass)

**Tanggal:** 2026-06-28
**Scope:** Bug fix lintas role (Admin, Bendahara, Warga, Superadmin, Global)
**Pendekatan:** Ponytail/full — diff minimal, tanpa dependency baru, tanpa refactor besar

---

## Ringkasan Perubahan

### 1. Admin

| #   | Bug                                                   | Root Cause                                                 | Fix                                                         | File            |
| --- | ----------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------- | --------------- |
| 1.1 | Hapus warga error `Missing SUPABASE_SERVICE_ROLE_KEY` | `.env` tidak punya `SUPABASE_SERVICE_ROLE_KEY`             | Tambah key placeholder + komentar instruksi                 | `.env`          |
| 1.2 | Badge keluhan != isi daftar                           | Badge hitung `pending`, tapi daftar tampilkan semua status | Tambah tabs filter (Menunggu / Semua) di `KeluhanSection`   | `admin.tsx`     |
| 1.3 | Laporan keuangan belum responsif                      | Tabel tidak punya `overflow-x-auto`                        | Bungkus tabel dengan `<div className="overflow-x-auto">`    | `admin.tsx`     |
| 1.4 | Log aktivitas tidak terpisah per akun                 | Admin/bendahara lihat semua log                            | Filter log: superadmin lihat semua, role lain lihat sendiri | `app-shell.tsx` |

### 2. Bendahara

| #   | Bug                                           | Root Cause                                            | Fix                                                                    | File                    |
| --- | --------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------- |
| 2.1 | Tagihan tidak urut due date terdekat          | Sort `due_date` descending                            | Ubah ke `ascending: true`                                              | `bendahara.tsx`         |
| 2.2 | Badge verifikasi ada tapi halaman kosong      | Embedded join `profiles!...` gagal karena RLS/fk name | Pecah jadi 3 query plain: payments + bills + profiles, merge di client | `bendahara.tsx`         |
| 2.3 | Pengajuan pengeluaran tidak muncul di pending | Embedded join `profiles!expense_requests_...` gagal   | Pecah jadi 2 query: expense_requests + profiles, merge di client       | `expense-approvals.tsx` |

### 3. Warga

| #   | Bug                                                     | Root Cause                                           | Fix                                                                              | File                         |
| --- | ------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------- |
| 3.1 | Upload bukti bayar tidak muncul di verifikasi bendahara | Embedded join di admin+bendahara payment query gagal | Split query di `admin.tsx` PembayaranSection + `bendahara.tsx` VerifikasiSection | `admin.tsx`, `bendahara.tsx` |
| 3.2 | Pengumuman terbaru paling atas                          | Sudah benar (`pinned desc, created_at desc`)         | Verified — no change needed                                                      | `warga.tsx`                  |
| 3.3 | Log aktivitas terpisah per akun                         | Sudah benar (filter `user_id = userId` untuk warga)  | Verified — no change needed                                                      | `app-shell.tsx`              |

### 4. Superadmin

| #   | Bug                    | Root Cause                                                                                             | Fix                                         | File   |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------ |
| 4.1 | Login superadmin gagal | `SUPABASE_SERVICE_ROLE_KEY` tidak ada di `.env` → `supabaseAdmin` throw saat admin functions dipanggil | Tambah key di `.env` + komentar dokumentasi | `.env` |

### 5. Global

| #   | Bug                                     | Root Cause                                      | Fix                                                              | File                         |
| --- | --------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- | ---------------------------- |
| 5.1 | Notifikasi kurang informatif            | Pesan notifikasi terlalu pendek                 | Perbaiki pesan: tambah nominal, jatuh tempo, instruksi follow-up | `admin.tsx`, `bendahara.tsx` |
| 5.2 | Tidak ada tombol back di login/register | Missing UI element                              | Tambah `<Link>` dengan `ArrowLeft` icon                          | `login.tsx`, `register.tsx`  |
| 5.3 | Tabel overflow di layar kecil           | Missing `overflow-x-auto` + `whitespace-nowrap` | Fix di admin laporan + bendahara laporan                         | `admin.tsx`, `bendahara.tsx` |

---

## Daftar File Berubah

| File                                   | Perubahan                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `.env`                                 | +`SUPABASE_SERVICE_ROLE_KEY` placeholder                                                                  |
| `src/routes/admin.tsx`                 | KeluhanSection tabs, PembayaranSection split query, LaporanAdmin responsive, notifications improved       |
| `src/routes/bendahara.tsx`             | TagihanSection sort ASC, VerifikasiSection split query, LaporanSection responsive, notifications improved |
| `src/routes/login.tsx`                 | +ArrowLeft back button                                                                                    |
| `src/routes/register.tsx`              | +ArrowLeft back button                                                                                    |
| `src/components/app-shell.tsx`         | LogPanel filter: non-superadmin lihat sendiri                                                             |
| `src/components/expense-approvals.tsx` | useExpenseRequests split query                                                                            |

---

## Manual Retest Checklist

### Admin

- [ ] Login sebagai `admin@wargaconnect.id` / `admin123`
- [ ] Dashboard: stat cards tampil benar
- [ ] Keluhan: badge "Menunggu" count = jumlah item di tab "Menunggu"
- [ ] Keluhan: tab "Semua" tampilkan semua status
- [ ] Keluhan: ubah status → notifikasi warga informatif (ada judul + status baru)
- [ ] Persetujuan warga: setujui → notifikasi warga informatif
- [ ] Pembayaran: daftar tampil (bukan kosong) — split query works
- [ ] Pembayaran: setujui/tolak → notifikasi warga ada nominal + instruksi
- [ ] Laporan keuangan: tabel bisa di-scroll horizontal di layar kecil
- [ ] Log aktivitas: hanya tampilkan log akun admin sendiri
- [ ] Hapus warga: tidak error `Missing SUPABASE_SERVICE_ROLE_KEY` (pastikan `.env` sudah diisi)

### Bendahara

- [ ] Login sebagai `bendahara@wargaconnect.id` / `bendahara123`
- [ ] Tagihan: urut dari due date terdekat (ascending)
- [ ] Verifikasi pembayaran: daftar tampil (bukan kosong)
- [ ] Verifikasi: setujui → notifikasi warga informatif (ada nominal)
- [ ] Pengajuan pengeluaran: buat pengajuan → muncul di tab "Pending"
- [ ] Laporan: tabel bulanan bisa di-scroll horizontal di layar kecil
- [ ] Log aktivitas: hanya tampilkan log akun bendahara sendiri

### Warga

- [ ] Login sebagai `warga@wargaconnect.id` / `warga123`
- [ ] Tagihan: upload bukti bayar → muncul di verifikasi bendahara (realtime)
- [ ] Pengumuman: urut pinned dulu, lalu terbaru
- [ ] Notifikasi: pesan informatif (ada nominal, jatuh tempo, instruksi)
- [ ] Log aktivitas: hanya tampilkan log sendiri

### Superadmin

- [ ] Login sebagai `superadmin@wargaconnect.id` / `super123`
- [ ] Pastikan `.env` sudah isi `SUPABASE_SERVICE_ROLE_KEY` yang benar
- [ ] Overview: semua stat cards tampil
- [ ] Manajemen pengguna: list, buat staf, ubah role, reset password, hapus
- [ ] Activity logs: tampilkan semua log (global audit)

### Global

- [ ] Login page: tombol "Kembali" tampil dan link ke `/`
- [ ] Register page: tombol "Kembali ke Login" tampil dan link ke `/login`
- [ ] Semua tabel: bisa scroll horizontal di mobile (< 768px)
- [ ] Notifikasi: pesan lebih detail dari sebelumnya

---

## Catatan Teknis

1. **Split Query Pattern**: Semua embedded join `profiles!..._fkey(...)` dipecah menjadi query terpisah + merge di client. Ini menghindari RLS join resolution failure yang menyebabkan halaman kosong.

2. **SUPABASE_SERVICE_ROLE_KEY**: Wajib diisi dari Supabase Dashboard → Project Settings → API → `service_role` key. Tanpa key ini, server functions yang butuh admin access (delete user, create staff, set role, reset password) akan gagal.

3. **Log Isolation**: RLS policy `activity_logs` sudah benar (admin/super lihat semua, bendahara lihat semua, warga lihat sendiri). UI filter di `app-shell.tsx` sekarang konsisten: non-superadmin hanya lihat log sendiri.

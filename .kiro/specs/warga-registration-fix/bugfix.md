# Bugfix Requirements Document

## Introduction

Pendaftaran akun warga melalui halaman "Daftar sebagai Warga" (`/register`) gagal, sehingga calon warga tidak dapat membuat akun maupun menguji alur registrasi.

Alur saat ini memanggil `supabase.auth.signUp()` dengan opsi `emailRedirectTo`, yang mengaktifkan pengiriman email konfirmasi bawaan Supabase. Saat diuji dengan email `testeer@wargaconnect.id`, muncul dua kegagalan berurutan:

1. Supabase Auth menolak alamat email dengan pesan "Email address is invalid".
2. Pada percobaan ulang, Supabase Auth mengembalikan "email rate limit exceeded" karena batas kirim email konfirmasi bawaan (built-in SMTP) yang sangat rendah cepat tercapai.

Padahal aktivasi akun warga tidak bergantung pada konfirmasi email, melainkan pada persetujuan admin RT (`status = 'pending_verification'` → halaman `/menunggu-persetujuan`). Akibatnya, ketergantungan pada konfirmasi email justru memblokir pendaftaran sepenuhnya. Bug ini berdampak kritis karena menghentikan seluruh proses onboarding warga baru.

## Bug Analysis

### Current Behavior (Defect)

Perilaku yang saat ini terjadi ketika calon warga mencoba mendaftar:

1.1 WHEN calon warga mengirim formulir pendaftaran dengan email yang lolos validasi format klien (mis. `testeer@wargaconnect.id`) THEN sistem menampilkan galat "Email address is invalid" dari Supabase Auth dan tidak membuat akun.

1.2 WHEN calon warga mencoba mendaftar ulang setelah kegagalan sebelumnya THEN sistem menampilkan galat "email rate limit exceeded" karena batas kirim email konfirmasi bawaan Supabase tercapai, dan tetap tidak membuat akun.

1.3 WHEN pemanggilan `supabase.auth.signUp()` gagal THEN sistem menampilkan pesan galat mentah dari Supabase (berbahasa Inggris, tanpa panduan) sehingga pengguna tidak tahu langkah selanjutnya.

1.4 WHEN pendaftaran gagal di sisi Supabase Auth THEN tidak ada baris `profiles` maupun `user_roles` (peran `warga`) yang terbentuk, sehingga akun tidak dapat dilanjutkan ke tahap persetujuan admin.

### Expected Behavior (Correct)

Perilaku yang seharusnya terjadi untuk kondisi yang sama:

2.1 WHEN calon warga mengirim formulir pendaftaran dengan email valid THEN sistem SHALL membuat akun autentikasi Supabase dengan sukses tanpa menolak alamat email tersebut.

2.2 WHEN calon warga menyelesaikan pendaftaran THEN sistem SHALL tidak terhalang oleh batas laju (rate limit) pengiriman email konfirmasi, karena aktivasi akun warga bergantung pada persetujuan admin RT, bukan pada konfirmasi email.

2.3 WHEN pemanggilan pendaftaran gagal karena alasan yang sah THEN sistem SHALL menampilkan pesan yang jelas dan ramah dalam Bahasa Indonesia serta mempertahankan data formulir yang sudah diisi.

2.4 WHEN pendaftaran berhasil THEN sistem SHALL membuat `profiles` dan peran `warga` dengan `status = 'pending_verification'` lalu mengarahkan pengguna ke halaman `/menunggu-persetujuan`.

### Unchanged Behavior (Regression Prevention)

Perilaku yang sudah benar dan harus tetap dipertahankan:

3.1 WHEN calon warga mengirim formulir dengan data tidak valid (format email salah, password kurang dari 8 karakter, konfirmasi password tidak sama, atau nomor HP tidak valid) THEN sistem SHALL CONTINUE TO memblokir pengiriman dengan pesan validasi Zod yang sudah ada.

3.2 WHEN email yang didaftarkan sudah terdaftar sebelumnya THEN sistem SHALL CONTINUE TO menampilkan pesan "Email sudah terdaftar".

3.3 WHEN pengguna yang sudah memiliki akun melakukan login THEN sistem SHALL CONTINUE TO mengautentikasi dan mengarahkan pengguna berdasarkan peran dan status seperti sebelumnya.

3.4 WHEN sebuah akun warga baru berhasil dibuat THEN sistem SHALL CONTINUE TO menjalankan trigger `handle_new_user` yang membuat `profiles` beserta peran `warga`.

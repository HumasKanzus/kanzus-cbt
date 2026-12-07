# FASE 2 — Academic Master Data

## Scope dan baseline

Baseline main `6965add5fd6c5973c70a90f3f93708988f0ffc93`; branch `feature/phase-2-academic-master-data`. Implementasi Cloud Linux sesuai override operator. Tidak mengakses database Windows, mengubah .env operasional, commit, push, atau merge. Tidak ada FASE 3.

## Fitur

- Tahun ajaran, semester, kelas dan mapel: tambah/edit/status, pencarian/filter, validasi tanggal dan duplikasi. Aktivasi tahun/semester otomatis menutup konteks aktif sebelumnya dalam transaksi.
- Siswa/guru: buat atau hubungkan akun existing, edit identitas/status, reset password melalui FASE 1. Kelola membership multi-unit melalui Manajemen Akun. Admin Unit tetap tidak mengubah identitas akun bersama di luar seluruh cakupannya; penugasan/penempatan lokal tidak mengubah akun global.
- Penempatan & Histori: pilih siswa/tahun/kelas. Perpindahan mempertahankan row lama dan membuat penempatan baru. Tidak ada hard delete.
- Penugasan guru eksplisit per semester/kelas/mapel. Guru melihat roster hanya ketika relasi, tahun, semester, kelas, mapel dan membership relevan aktif. Label bebas FASE 1 tidak memberi akses akademik.
- Dashboard admin memakai hitungan akun aktif unit, kelas aktif tahun aktif, mapel aktif unit dan penugasan aktif dalam konteks aktif. Dashboard siswa menampilkan penempatan/histori sendiri; guru menampilkan penugasan dan roster read-only.

## Database dan API

Migration baru `0002_clammy_kid_colt.sql` menambah enam tabel: academic_years, academic_semesters, academic_classes, academic_subjects, academic_placements, academic_assignments. FK gabungan menjaga unit/tahun, unique/partial indexes menjaga konteks aktif, kode/nama dan penempatan. Migration historis tidak diubah. Tidak ada migration otomatis saat startup.

API di `/api/academic/:unitId`: years, semesters, classes, subjects, placements, assignments (GET/POST/PUT :id), students/teachers (GET/POST/PUT :id), summary, me, import/template/:kind (GET), import/preview dan import/confirm (POST). Semua mutation melewati session, Origin, CSRF, JSON dan Zod existing. Perubahan penting masuk audit existing. Response tidak memuat hash password/token session.

Halaman di `/academic/years`, `/academic/semesters`, `/academic/classes`, `/academic/students`, `/academic/placements`, `/academic/teachers`, `/academic/subjects`, `/academic/assignments`, `/academic/import`. Tersedia pada sidebar sesuai role. Pilih unit aktif terlebih dahulu.

## Cara memakai

1. Super Admin mendaftarkan unit melalui Manajemen Akun jika belum ada; pilih unit di dashboard/menu akademik.
2. Buat tahun ajaran aktif, lalu semester dengan tanggal di dalam tahun tersebut. Buat kelas dan mapel.
3. Tambahkan akun siswa/guru dengan password awal kuat, atau hubungkan username existing. Pengguna baru wajib mengganti password. Membership multi-unit tetap dikelola melalui Manajemen Akun.
4. Tempatkan siswa melalui Penempatan & Histori. Pilih kelas baru untuk perpindahan. Kelola penugasan guru dengan unit/tahun/semester yang sesuai.
5. Gunakan Lihat siswa pada kelas untuk membuka roster berfilter. Guru hanya mendapat kelas/siswa yang eksplisit ditugaskan.

## Import Excel

Pilih unit, jenis data dan tahun ajaran. Unduh template .xlsx, gunakan satu sheet dan semua sel Text. Siswa: NIS, NAMA_LENGKAP, USERNAME, KELAS; guru: NAMA_LENGKAP, USERNAME. Kelas harus aktif pada unit/tahun yang dipilih. Tidak ada daftar unit/kelas/mapel hardcoded.

Upload maksimum 512 KiB/250 baris, klik Preview & validasi, perbaiki semua kesalahan bernomor baris, lalu konfirmasi. Backend membaca dan memvalidasi ulang file/data existing. Error membatalkan seluruh transaksi; tidak ada silent overwrite. Linking akun existing dilakukan melalui form, bukan import.

Setelah berhasil, unduh kredensial awal unik sebagai file teks sekali, simpan secara privat dan distribusikan melalui jalur berwenang. Angka nol awal tetap utuh. Kredensial tidak tersedia ulang setelah halaman ditutup/dibersihkan; bila hilang, gunakan reset password. Jangan menyimpan file tersebut dalam repository atau membagikannya di LAN publik.

## Pengujian dan batas

Perintah: `npm test`, `npm run typecheck`, `npm run build`, `npm run test:isolation-db`, `npm run test:integration`, `npm run test:academic`, `npm run test:auth-browser`, `npm run test:browser`, `npm run test:academic-browser`.

FASE 2 menambahkan empat tes unit kontrak/Excel, 20 skenario integrasi (21 termasuk parent) dan 15 browser checks. Skenario meliputi upgrade data FASE 1, isolasi unit/role, histori perpindahan, FK/duplikasi, teacher roster, student privacy, import valid/invalid/unique password/atomic/revalidation, dashboard dan UI. Suite auth dan safety existing dipertahankan. Hasil akhir aktual dilaporkan pada percakapan review dan report lokal .cache; tidak membuat ZIP evidence baru.

Migration hanya dijalankan pada fixture PostgreSQL disposable dengan safety guard existing. Pengujian Windows, Edge aktual dan LAN: NOT RUN di Cloud. Penerapan migration operasional menunggu review, backup dan integrasi yang disetujui. NISN/NIP/gender opsional belum ditambahkan; bukan syarat MVP. Tidak ada hard delete atau migrasi otomatis label penugasan bebas menjadi akses eksplisit. Data berskala sekolah dimuat per unit dengan filter UI; pagination server dapat ditambahkan jika data tumbuh besar.

Dependency baru hanya ExcelJS 4.4.0 pada API, dengan lockfile diperbarui. Tidak memakai layanan konversi atau CDN. Hashing import dibatasi dua pekerjaan dan dikerjakan sebelum lock transaksi; browser memberi waktu lebih panjang untuk import massal. Jangan ekspos deployment HTTP ke internet; temuan deployment TLS/firewall/backup/load test tetap dikelola pada tahap operasional.

## Menjalankan setelah integrasi

Sesudah review, backup dan penerapan migration baru oleh operator, development: `npm run dev` (Vite 5173/API 3001). Production: `npm run build`, lalu `npm start` dengan NODE_ENV=production yang disiapkan operator. Buka /login dan /dashboard. Jangan mengganti DATABASE_URL operasional dengan testing. Pengujian tetap memakai TEST_DATABASE_URL terpisah sesuai TESTING.md.

### Hasil regresi Cloud — 8 Desember 2026 (UTC+7)

| Pemeriksaan | Hasil |
| --- | --- |
| npm test | PASS 41/41 unit/safety tests |
| npm run typecheck | PASS |
| npm run build | PASS |
| npm run test:isolation-db | PASS 1 composite lifecycle/safety test |
| npm run test:integration | PASS 32 skenario, 33 tests termasuk parent |
| npm run test:academic | PASS 20 skenario, 21 tests termasuk parent |
| npm run test:auth-browser | PASS 16 checks Chromium |
| npm run test:browser | PASS 7 checks Chromium |
| npm run test:academic-browser | PASS 15 checks Chromium |

Browser akademik mencakup create/edit/search kelas, tahun/semester, mapel, akun siswa, placement, penugasan, template, import siswa/guru, preview invalid tanpa insert, download kredensial sekali, dashboard dan teacher roster read-only, serta lebar 390/768/1440. Bug label aksesibel select ditemukan saat browser testing dan diperbaiki; pengujian ulang lulus. Migration upgrade diuji dengan data legacy FASE 1 dalam fixture. Seluruh suite final lulus; report sourceStable true pada run integrasi/browser sebelum penambahan tabel ringkasan dokumentasi ini. Windows/Edge/LAN tetap NOT RUN.

Verdict: **READY FOR FASE 2 REVIEW**. Belum ada commit, push, merge atau migration operasional.

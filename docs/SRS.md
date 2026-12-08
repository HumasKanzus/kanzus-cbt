# Software Requirements Specification — FASE 0, FASE 1 dan FASE 2

## Tujuan dan batas

KANZUS CBT mendukung unit pendidikan Kanzus Sholawat melalui browser komputer, laptop, tablet, dan smartphone di LAN/Wi-Fi. Server target Windows, Core i9, RAM 16 GB, SSD 1 TB. GPU tidak dibutuhkan runtime aplikasi.

Role: SUPER_ADMIN, ADMIN_UNIT, TEACHER, STUDENT. FASE 0 ditutup berdasarkan konfirmasi pengguna pada instruksi FASE 1. Implementasi authentication dan role management dijelaskan di AUTHENTICATION.md. FASE 2 menambahkan Academic Master Data sesuai kebutuhan di bawah.

## Kebutuhan fase ini

- Monorepo npm workspaces: web, API, shared.
- React/TypeScript/Vite, Tailwind, komponen sumber shadcn/ui, React Router.
- Fastify REST API, Zod, logging terstruktur dan error handler terpusat.
- PostgreSQL terpusat diakses hanya API menggunakan Drizzle.
- Environment tervalidasi, migration berversi, dokumentasi Windows/LAN.
- UI navy/putih: halaman awal dan konektivitas nyata; pemeriksaan ulang berfungsi.
- Liveness HTTP 200 terpisah dari readiness database HTTP 200/503.
- Status sistem tetap publik dan nyata. FASE 1 menambahkan login serta dashboard identitas/scope yang mengambil data backend, tanpa statistik ujian rekaan.

## Kebutuhan nonfungsional

### Kebijakan pengembangan MVP

KANZUS CBT ditargetkan untuk ujian semester lembaga kecil dengan sekitar 180 siswa melalui LAN, memakai smartphone, Chromebook, dan komputer. Pertahankan arsitektur dan keamanan yang sudah berjalan: hashing, session, authentication/authorization, RBAC, isolasi unit, CSRF, login limiter, database testing isolation, serta perlindungan kredensial dan data. Jangan melakukan rewrite atau menghapus guard.

Setiap fase cukup mengimplementasikan requirement, memperbaiki bug dalam scope, menguji fungsi utama dan skenario kritis, menjalankan typecheck/build, lalu melaporkan hasil singkat. Hentikan untuk review sebelum integrasi Git atau fase berikutnya. ZIP evidence, fingerprint lintas OS, dan audit berulang tidak diwajibkan. Masalah kehilangan data, kebocoran jawaban, akses tanpa izin atau kegagalan ujian tetap wajib diselesaikan; hardening lanjutan dapat ditunda bila bukan blocker LAN MVP. Aplikasi tidak boleh diekspos ke internet tanpa pengamanan deployment yang memadai.

Prioritas fase ujian: sekitar 180 akses serentak, autosave jawaban, recovery refresh/koneksi terputus, timer server, pencegahan duplicate submission, grading benar, recovery sesi, kompatibilitas smartphone, backup database dan simulasi ujian sebelum rilis operasional. Ini target pengembangan, bukan klaim fitur atau kapasitas yang sudah diuji.

- TypeScript strict, kontrak bersama tervalidasi pada konsumen web.
- Tidak mengirim secret atau error driver ke browser. Tidak menyimpan password pengguna.
- Runtime tidak memerlukan internet, font eksternal, Redis, microservices, atau cloud.
- Status sistem punya batas waktu; database pool dibatasi dan ditutup saat shutdown.
- UI responsif, keyboard focus terlihat, label pemeriksaan memakai live region, animasi menghormati reduced motion.
- Belum ada SLA atau jaminan jumlah peserta serentak; benchmark beban ujian berada di fase implementasi ujian.

## Acceptance gate

Struktur, development web/API, koneksi PostgreSQL nyata, konfigurasi dan penerapan Drizzle migration, health, web→API, typecheck, build, serta langkah instalasi harus lolos sebelum FASE 0 SELESAI. Tes dengan database stub tidak memenuhi gate koneksi nyata. Bukti dan kendala dicatat di PHASE-0-STATUS.md.

## Kebutuhan FASE 1

Login/logout, hashing scrypt, session server PostgreSQL dengan cookie HttpOnly/SameSite dan Secure sesuai deployment, identitas aktif, backend guards, RBAC, keanggotaan multi-unit, NIS unik per unit, CRUD akun tanpa penghapusan akun, aktivasi/nonaktivasi, ganti/reset password, CSRF, limiter login, dan audit. Halaman login, pemilihan unit, dashboard empat role, profil, pengaturan, manajemen akun serta audit tersedia. Batas dan matriks kewenangan ada di AUTHENTICATION.md.

Acceptance: login/logout dan rotasi/revokasi session, empat role, penolakan lintas unit, anti-escalation, reset/ganti password, audit, typecheck, test dan build harus terbukti. Pengujian memakai PostgreSQL nyata dalam schema fixture terisolasi. Tidak ada auto-account lemah di produksi. Status dan batas bukti ada di PHASE-1-STATUS.md.


## Kebutuhan FASE 2 — Academic Master Data

- Tahun ajaran dan semester per unit: tanggal tervalidasi, nama unik, satu tahun dan semester aktif; aktivasi mengganti konteks tanpa menghapus histori.
- Kelas per unit/tahun dengan tingkat bebas, pencarian/filter/status, daftar siswa dan jumlah aktual; mata pelajaran berkode unik per unit.
- Identitas siswa/guru tetap auth_users dan auth_memberships. Pembuatan, linking, edit, status dan reset password memakai kebijakan FASE 1, termasuk batas akun bersama lintas unit. Tidak ada duplikasi password/NIS.
- Penempatan kelas mempertahankan histori; satu penempatan aktif per siswa/unit/tahun. Perpindahan membuat row baru dan menutup penempatan sebelumnya.
- Penugasan guru eksplisit menghubungkan membership, unit, tahun, semester, kelas dan mapel. FK gabungan mencegah relasi lintas unit/tahun. Label bebas FASE 1 tetap kompatibel tetapi tidak memberi akses akademik.
- SUPER_ADMIN mengelola seluruh unit; ADMIN_UNIT hanya scope sendiri; guru membaca kelas/siswa dari penugasan eksplisit aktif dalam konteks aktif; siswa hanya identitas/penempatan sendiri. Backend menegakkan seluruh izin.
- Import siswa/guru .xlsx: template, unit/tahun pilihan, preview bernomor baris, validasi ulang backend, transaksi atomik, tanpa overwrite existing. Maksimum 250 baris dan 512 KiB, satu sheet, sel teks; formula/identifier numerik ditolak agar nol awal tidak hilang.
- Password import acak unik per akun, hashing sebelum transaksi, wajib ganti saat login; operator mengunduh kredensial sekali melalui halaman berwenang. Tidak ada plaintext password pada DB/log/repository.
- Menu admin: tahun, semester, kelas, siswa/penempatan, guru, mapel, penugasan, import; dashboard memakai jumlah PostgreSQL nyata. Tampilan responsif dengan state loading/empty/error dan konfirmasi perubahan status/import.
- Acceptance: CRUD, role/unit isolation, histori, duplicate rejection, import valid/invalid/atomic, dashboard/roster nyata, browser flows, upgrade non-destruktif, regresi auth/safety, typecheck/build.
- FASE 2 tidak mengimplementasikan bank soal, ujian atau penilaian. Pengujian Cloud Linux/Chromium dan database disposable tidak menggantikan verifikasi Windows/Edge/LAN setelah integrasi.

## Kebutuhan FASE 3 — Question Bank

- Bank soal per unit/tahun/semester/mapel/satu kelas sasaran, pemilik guru atau administrator, judul/deskripsi dan timestamp. Status DRAFT, READY, ARCHIVED; histori tetap dikelola administrator berwenang.
- Lima tipe: MULTIPLE_CHOICE (2–6 opsi, satu kunci), MULTIPLE_RESPONSE (2–6 opsi, minimal dua kunci), TRUE_FALSE (dua opsi tetap, satu kunci), SHORT_ANSWER (alternatif jawaban), ESSAY (pedoman opsional, penilaian manual kelak). Default empat opsi dan bobot 1; bobot positif maksimal tiga desimal. UUID opsi menjaga identitas kunci saat urutan berubah.
- Editor teks biasa mendukung Unicode, Arab, RTL, paragraf, simbol matematika, pembahasan, preview, duplikasi, penghapusan, urutan dan status soal. HTML tidak dieksekusi. Form belum disimpan meminta konfirmasi saat navigasi/logout dan memicu peringatan browser saat refresh/tutup.
- Gambar JPEG/PNG/WebP maksimal 2 MiB dan 16 megapiksel, satu frame; isi didekode dan dikonversi WebP tanpa metadata. Binary tersimpan pada PostgreSQL dengan UUID server. Upload/ganti/hapus/baca memerlukan izin bank; tidak ada public attachment/CDN.
- SUPER_ADMIN semua unit aktif; ADMIN_UNIT hanya unit aktif kewenangannya. TEACHER hanya bank miliknya dengan penugasan eksplisit aktif pada unit/tahun/semester/mapel/kelas persis; pencabutan penugasan atau nonaktifnya konteks/membership mencabut akses. STUDENT ditolak pada seluruh endpoint, termasuk template, kunci dan gambar.
- Import .xlsx memakai ExcelJS existing: template lima contoh, preview bernomor baris, konfirmasi dan append atomik tanpa overwrite. Maksimum 250 soal/512 KiB/satu sheet; formula dan tipe/opsi/kunci/bobot invalid ditolak. Label Excel dikonversi ke UUID opsi. Gambar ditambahkan setelah import.
- READY memerlukan minimal satu soal aktif, semua payload valid dan relasi akademik sesuai; edit soal/metadata/gambar/import/urutan mengembalikan bank ke DRAFT. ARCHIVED mempertahankan histori dan menolak edit sampai dikembalikan ke DRAFT. Tidak ada approval berlapis.
- Batas MVP: maksimal 1000 soal per bank. MULTIPLE_RESPONSE dirancang exact-match; SHORT_ANSWER menyimpan alternatif yang di-trim tanpa mengubah angka/Arab. Tidak ada grading engine atau penyimpanan jawaban peserta.
- Migration 0003 bersifat aditif, FK akademik gabungan dan index scope/urutan; tidak mengubah migration historis. Struktur soal JSON tervalidasi dan UUID stabil dapat disalin ke snapshot FASE 4. Pemilihan subset, pengacakan, jadwal, token, timer, autosave, submission dan grading belum diimplementasikan.
- Acceptance: unit/safety, upgrade FASE 2, isolasi role/unit/pemilik/penugasan, CRUD lima tipe, stable keys, duplikasi/urutan, gambar privat, import valid/invalid/rollback, READY, preview/Unicode/responsif, regresi auth/akademik, typecheck/build. Cloud Linux/Chromium tidak menggantikan verifikasi Windows/Edge/LAN.

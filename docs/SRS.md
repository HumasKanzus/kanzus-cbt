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

## Kebutuhan FASE 4 — Exam Management

- Ujian per unit/tahun/semester/mapel, pemilik, judul/deskripsi/instruksi, satu atau beberapa kelas, peserta eksplisit, jadwal UTC dengan input/tampilan Asia/Jakarta, durasi dan konfigurasi. DRAFT dapat disimpan/dilanjutkan; PUBLISHED membekukan paket, CANCELLED dan ARCHIVED mempertahankan histori. Status jadwal diturunkan dari waktu server; tidak disimpan sebagai status kedua.
- Lima langkah UI: informasi; kelas/peserta; soal; jadwal/pengaturan; review/publish. Daftar mendukung pencarian/filter, jumlah/bobot aktual, preview, token sekali, duplikasi, cancel dan archive. Form/pilihan soal yang belum disimpan dilindungi dari navigasi/logout/refresh. Tidak ada hard delete ujian.
- Guru hanya ujian miliknya dengan assignment eksplisit aktif untuk setiap kelas/mapel/semester/unit; membership dan konteks diperiksa ulang pada setiap endpoint dan transaksi. Admin sesuai unit dapat mengelola histori. Siswa ditolak seluruh endpoint manajemen dan gambar; hanya proyeksi metadata jadwal published milik sendiri, tanpa isi soal, kunci, token, rubrik/pembahasan atau peserta lain.
- Sumber hanya bank READY dan soal ACTIVE, satu sumber tidak boleh dipilih dua kali. Bank dari beberapa sumber boleh dipakai bila konteks/otoritas cocok. Bank FASE 3 berkonteks satu kelas: penggunaan untuk beberapa kelas membutuhkan izin reuse eksplisit yang hanya dapat diberikan actor berwenang pada bank dan seluruh kelas target; izin reuse tidak memberi akses baca/ownership bank kepada guru lain. Sumber berubah harus disinkronkan draft secara eksplisit dan divalidasi ulang saat publish.
- Peserta: akun STUDENT aktif, membership aktif, placement aktif pada tahun dan kelas target. Roster menampilkan alasan ineligibility. Publikasi menyimpan identitas/kelas/NIS peserta saat itu; perpindahan setelah publish tidak mengubah roster. Akses aktual tetap membutuhkan akun/role/membership aktif.
- Mulai < selesai, durasi positif <= jendela, jadwal berakhir tidak dapat dipublish. Konflik peserta published bertumpang tindih ditolak; peserta berbeda tidak ditolak meski kelas berbeda/jadwal sama. Waktu server menentukan status jadwal; belum ada timer attempt.
- Token default wajib, delapan karakter random kriptografis, hanya hash SHA-256 tersimpan; respons operator sekali, no-store, tidak log/browser storage. Regenerate dibatasi sepuluh kali per actor/ujian/15 menit dan hanya sebelum jadwal pada DRAFT/PUBLISHED. Token tidak menggantikan auth/eligibility; limiter validasi token peserta dibangun FASE 5.
- Default shuffleQuestions/shuffleOptions=true, tokenRequired=true, scoreVisibility=HIDDEN (alternatif MANUAL_RELEASE), violationPolicy=LOCK_AFTER_LIMIT (alternatif DISABLED/WARN_ONLY), violationLimit=3, duration=60. Pengaturan saja: tidak ada shuffle aktual, publikasi kunci, deteksi kecurangan atau grading pada fase ini.
- Publish atomik dan idempotent: soal/opsi/stable IDs/kunci/alternatif/bobot/arah/rubrik/pembahasan/urutan, binary gambar/MIME independen, konfigurasi, konteks dan peserta tersimpan sebelum status PUBLISHED. Tidak ada FK snapshot ke soal/bank/gambar sumber. Perubahan atau penghapusan sumber tidak merusak paket. Kegagalan tahap mana pun rollback seluruh publikasi; request publish ganda tidak menggandakan snapshot.
- Sesudah publish, isi/config inti/jadwal/peserta tidak dapat diedit. Koreksi dengan cancel + duplicate DRAFT; token boleh diganti sebelum mulai. Duplikasi mengulang eligibility dan relink sumber valid, melaporkan sumber yang dilewati; token tidak disalin.
- Migration 0004 aditif, migration 0000–0003 utuh. FASE 4 tidak membuat attempt, answer, timer, autosave, submission, pengacakan peserta atau grading. Windows/Edge/LAN dan load test ~180 peserta dilakukan terpisah; limiter IP/session/hash existing tidak dinaikkan tanpa bukti beban.

## FASE 5 — Exam Engine

Implementasi menyediakan satu attempt persisten per peserta/ujian, pengacakan tetap, delivery snapshot privat tanpa kunci, timer PostgreSQL, autosave atomik dengan revision dan mutation UUID, recovery IndexedDB, pelanggaran/lock/unlock, serta submission ber-receipt. Tidak ada grading/nilai pada tahap ini. Detail kontrak, pengujian, dan batas readiness ada di [PHASE-5-STATUS.md](PHASE-5-STATUS.md).

## FASE 6 — Grading, Results, Review dan Excel Export

Penilaian hanya membaca SUBMITTED MANUAL/DEADLINE dari immutable exam snapshots dan persisted responses. Satu result per attempt, satu grade per snapshot, presisi perseribu, exact-match soal objektif, normalisasi isian konservatif, esai manual, revision check, histori perubahan, finalisasi dan release terpisah. HIDDEN tidak dapat dibuka melalui frontend; MANUAL_RELEASE memerlukan finalisasi dan release eksplisit. Reopen mencabut release secara atomik. Rekap memakai participant identity snapshot; absent/cancelled/pending bukan nilai nol final. Export Excel memakai ExcelJS existing dan literal string cells. Grading tidak berada dalam hot path submission/autosave dan tidak mengubah jawaban, snapshot atau receipt. Detail kontrak dan bukti pengujian berada di PHASE-6-STATUS.md.

## FASE 7 — Exam Monitoring dan Proctor Control Center

Pengawasan berwenang menyediakan satu baris per participant snapshot, status utama mutually exclusive, progress persisted sesuai semantic Engine, server time/deadline tanpa perubahan, activity signal nonabsolut, histori visibility/fullscreen/unlock, existing authorized unlock dan export keikutsertaan terpisah dari export nilai. Dashboard polling ringan tanpa overlap, pause hidden, scope cancellation dan stale warning; tidak memuat jawaban, keys, token, binary gambar atau nilai. Heartbeat session-bound menulis tabel activity kecil secara throttled, tanpa memodifikasi attempt/answer. Tidak ada force submit/reset/tambahan waktu atau penalty berdasarkan koneksi. Detail kontrak/bukti FASE 7 ada di PHASE-7-STATUS.md.


## Kebutuhan FASE 8 — Professional UI/UX & Operational Improvements

- Live token rotation untuk DRAFT/PUBLISHED sebelum ends_at, dengan alasan 5–500 karakter saat regenerasi, authorization unit/ownership/assignment aktif, konfirmasi operator, audit exam ID/reason, hash-only storage, no-store dan limiter existing. Token lama ditolak pada attempt baru setelah commit; attempt aktif/jawaban/revision/deadline/receipt/snapshot tetap utuh. Rotasi/start diserialisasikan melalui exam row lock.
- Tombol salin token memakai Clipboard API dengan fallback selection untuk HTTP LAN; token hanya state RAM, tidak browser storage/log.
- Global unit switcher sesuai session scope; konfirmasi unsaved work, unmount/reset workspace, abort pending requests dan generation guard account/session/unit; monitoring hotfix 401/403 tetap berlaku.
- Sistem visual modern academic navy/white, grouped sidebar berikon, login, empat dashboard sesuai role, statistik aktual dan setup checklist, akademik, bank soal, wizard ujian, workspace siswa, monitoring dan grading; label fase pembangunan dihapus dari produk.
- Responsive 390/768/1440, accessible labels/focus/skip link/keyboard/reduced motion, modeless monitoring dialog Escape/return focus. Route/module lazy loading dan vendor splitting tanpa dependency baru.
- Acceptance: token rotation concurrency/start/autosave, audit/reason/rate limit, unit isolation dan pending response, alur sintetis SMP sampai grading/release/export Excel, regresi UI relevan, migration aditif, safety/isolation, typecheck/build/diff check. Benchmark Engine hanya diulang bila hot path berubah. Windows/Edge/LAN aktual tetap memerlukan pengujian lokal.


## Kebutuhan FASE 9 — Final Exam Readiness

Satu acceptance gabungan180 siswa/lima pengawas: autosave durable/retry/reconnect, server authoritative deadline, token rotation saat aktif, submission idempotent, grading tepat/manual/re-run/finalization/release/export. API restart dan network failure tidak mengubah jawaban acknowledged atau deadline; pending browser hanya sah setelah server menerima sebelum deadline. Backup/restore PostgreSQL harus dibuktikan pada target disposable dan direncanakan untuk full DB validation lokal. Dependency runtime relevan diperbaiki tanpa perubahan stack/API. HTTPS proxy, firewall, PostgreSQL isolation/role, runbook empat role dan GO/NO-GO dipersiapkan, bukan diterapkan pada operasional oleh Cloud. Tidak ada fitur MVP baru, migration baru atau release V1.0 sebelum review.

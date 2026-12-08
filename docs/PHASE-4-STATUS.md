# FASE 4 — Exam Management

## Baseline dan hasil implementasi

Baseline main `090fc1aa2ee7666b7ba731c5361d9fb1a7433289`, branch `feature/phase-4-exam-management`. Cloud Linux, dedicated disposable PostgreSQL dan Chromium. Tidak mengakses database sekolah/Windows, tidak provisioning ulang, implementasi awal selesai tanpa commit/push; finalisasi Git kemudian diizinkan pengguna, tanpa merge dan tanpa membuat FASE 5. Tidak ada dependency baru atau perubahan lockfile.

## Alur operator

Menu **Ujian** tersedia untuk admin/guru. Pilih unit, Buat ujian, isi tahun/semester/mapel/judul/instruksi lalu Simpan draft. Lima langkah dapat dibuka ulang tanpa wizard rumit:

1. Informasi: metadata akademik dan instruksi/deskripsi. Satu ujian satu unit/tahun/semester/mapel.
2. Kelas/peserta: pilih satu/beberapa kelas, simpan kelas, Muat peserta eligible, pilih semua atau individual/kecualikan, cari nama/NIS, lalu Simpan draft. Eligibility menampilkan alasan akun nonaktif, role berubah, membership nonaktif atau placement tidak aktif. Tidak membuat akun baru.
3. Soal: Muat bank READY, pilih sumber dan seluruh/subset soal ACTIVE. Pilihan dari beberapa bank digabung unik, dapat dikeluarkan/diurutkan naik/turun. Klik Simpan dan sinkronkan soal. Preview hanya operator; ringkasan jumlah/bobot/tipe aktual. Isi/kunci diedit di Question Bank. Jika sumber berubah, muncul peringatan dan publish ditolak sampai sinkronisasi eksplisit.
4. Jadwal/pengaturan: isi WIB (Asia/Jakarta), mulai/selesai dan durasi positif <= jendela, simpan. Semua timestamp disimpan timestamptz dan response UTC ISO; timezone browser lain tidak mengubah WIB. Generate token sebelum mulai: hanya ditampilkan sekali, simpan privat atau regenerate sebelum jadwal bila lupa. Hapus tampilan token setelah disampaikan operator berwenang.
5. Review/publish: validasi server menampilkan seluruh kesalahan, jumlah kelas/peserta/soal/bobot, jadwal dan instruksi. Konfirmasi publish membuat paket immutable atomik. Tidak ada pengerjaan ujian pada fase ini.

Form dan pilihan soal yang belum disimpan memicu konfirmasi saat navigasi/logout dan peringatan browser saat refresh/tutup. Status loading/empty/error/success/confirmation tersedia. Daftar mendukung pencarian, filter status/mapel dan konteks unit dengan jumlah/bobot nyata. Layout mengikuti navy/putih existing dan diuji 390/768/1440 px.

### Ujian multi-kelas dan cakupan bank

FASE 3 mempunyai satu kelas sasaran per bank. Agar tidak menganggap bank sah untuk kelas lain secara diam-diam, operator memakai **Izinkan bank untuk kelas target**. Server memerlukan akses bank asli dan assignment eksplisit untuk seluruh kelas target, konteks sama. Izin tersimpan di bank_reuse_scopes; tidak memberi ownership atau akses baca kepada guru lain. Setiap sumber di paket harus memiliki cakupan untuk semua kelas ujian. Admin berwenang dapat memberi izin sesuai unit. Untuk varian isi yang berbeda per kelas, buat ujian/bank terpisah.

## Lifecycle, waktu, peserta dan token

DRAFT bebas diperbarui; PUBLISHED membekukan metadata/config inti/jadwal/kelas/peserta dan snapshot; CANCELLED tidak tersedia bagi siswa; ARCHIVED mempertahankan histori. Tidak ada hard delete atau kembali ke DRAFT setelah publish. Koreksi: cancel lalu duplicate. Duplicate membuat DRAFT milik actor dengan kelas/peserta eligible saat ini dan sumber yang masih valid; sumber hilang/non-READY dilaporkan skipped, token tidak disalin. Paket published asli tidak berubah.

Status jadwal NOT_STARTED/IN_WINDOW/ENDED berasal dari clock PostgreSQL pada request, bukan jam siswa dan bukan kolom lifecycle tambahan. Jadwal berakhir tidak bisa dipublish; overlap peserta dengan ujian PUBLISHED lain ditolak sebelum publish, rentang bersebelahan tidak overlap. Kelas berbeda dengan siswa berbeda tidak ditolak. Core published tidak diedit; pengecualian hanya regenerate hash token sebelum starts_at serta cancel/archive.

Peserta snapshot eksplisit mempunyai user ID, kelas, nama dan NIS saat publish. Perpindahan placement sesudahnya tidak mengubah snapshot/jadwal milik siswa. Akun aktif, role STUDENT dan membership/unit aktif tetap diwajibkan pada akses jadwal. Administrator berwenang dapat mengelola histori meski assignment sumber dicabut; guru kehilangan akses jika membership/assignment untuk kelas ujian dicabut.

Token delapan karakter kriptografis menggunakan crypto.randomInt, alphabet tanpa karakter ambigu, bukan Math.random/password siswa. DB hanya SHA-256 token, helper compare timing-safe. Endpoint operator menampilkan token sekali, response no-store, hanya React state (tidak local/session storage/log). Generate maksimal sepuluh/actor/ujian/15 menit. Validasi token peserta belum diekspos. Untuk FASE 5 wajib limiter percobaan per actor/ujian dan anti brute force; token tidak menggantikan auth/eligibility.

Default config: shuffleQuestions=true, shuffleOptions=true, tokenRequired=true, scoreVisibility=HIDDEN (MANUAL_RELEASE alternatif), violationPolicy=LOCK_AFTER_LIMIT (DISABLED/WARN_ONLY alternatif), violationLimit=3, duration=60 menit. Pengacakan opsi kelak hanya MC/MR; TRUE_FALSE tetap. Belum ada nilai dirilis, kunci publik, monitoring pelanggaran atau grading.

## Database dan immutable snapshot

Migration `0004_tiny_fabian_cortez.sql` aditif; snapshot/journal Drizzle disertakan. Migration 0000–0003 utuh. Tujuh tabel baru:

- exams: metadata, konteks FK akademik, jadwal timestamptz, config, hash token, lifecycle dan publication timestamps/context.
- exam_classes: target kelas dengan composite FK unit/tahun ke exam dan academic_classes.
- exam_participants: unique exam/user, identitas/kelas snapshot; index user/exam untuk jadwal dan konflik.
- exam_draft_questions: pilihan/urutan sumber dan versi isi saat sinkronisasi.
- exam_question_snapshots: ID snapshot independen, source UUID traceability tanpa FK, urutan unik dan content JSON tervalidasi lima tipe.
- exam_snapshot_images: binary bytea dan MIME disalin mandiri, tidak merujuk question_images sumber.
- bank_reuse_scopes: izin reuse per bank/kelas/tahun/unit; source bank FK cascade hanya untuk scope mutable ini.

Publish berada dalam transaksi/advisory lock yang sama dengan auth, perubahan akademik dan bank soal. Server recheck actor/owner/assignment, kelas/konteks, eligibility semua peserta, sumber READY/ACTIVE dan perubahan sejak sinkronisasi, jadwal/durasi/konflik dan keberadaan token. Seluruh soal/opsi/stable IDs/kunci/alternatif/bobot/RTL/rubrik/pembahasan/urutan dan gambar disalin; nama konteks/config/peserta dibekukan; status PUBLISHED dan timestamp ditulis terakhir. Duplicate request publish sudah-PUBLISHED mengembalikan sukses tanpa membuat snapshot baru. Kegagalan akhir menyebabkan seluruh INSERT/roster/status rollback.

Edit prompt/kunci/opsi/bobot atau hapus/ganti gambar/bank sumber tidak mengubah snapshot. Seluruh snapshot termasuk backup PostgreSQL penuh, tanpa direktori filesystem tambahan. Immutable ditegakkan oleh lifecycle/API; kode FASE 5 tidak boleh mengubah snapshot. DBA yang mempunyai akses SQL tetap berada pada batas kepercayaan operasional.

## API dan perlindungan kunci

Management `/api/exams/:unitId` beserta detail/roster/banks/bank-scope/questions/review/token/publish/cancel/archive/duplicate/images memerlukan session aktif dan authorization backend pada setiap request. Semua mutasi memakai Origin/CSRF/JSON existing. SUPER_ADMIN seluruh unit aktif, ADMIN_UNIT unit berwenang, TEACHER owner + seluruh assignment eksplisit aktif.

Siswa hanya GET `/api/my-exams/:unitId`, proyeksi eksplisit metadata judul/mapel/kelas/jadwal/durasi/jumlah/instruksi/status/server_now dari published participant snapshot. Tidak ada content/image/kunci/token/alternatif/rubrik/pembahasan/roster/hash pada response. Dashboard **Jadwal Ujian Saya** menjelaskan pengerjaan belum tersedia; tidak ada tombol Mulai Ujian palsu.

## Fondasi untuk FASE 5

Gunakan exam published ID, participant ID/kelas snapshot, exam_question_snapshots.id/content/stable option IDs/urutan dan exam_snapshot_images untuk delivery sah. Akses internal grading rahasia harus dipisah dari proyeksi peserta; **jangan** memakai detail manajemen sebagai delivery. Verifikasi akun/role/membership, participant snapshot, status PUBLISHED, jadwal server dan token hash pada start attempt. Token verifier tersedia internal, bukan endpoint bypass.

FASE 5 wajib start attempt idempotent, pencegahan attempt ganda, limiter token, autosave/recovery refresh/reconnect, timer server `min(started_at+duration,ends_at)`, shuffled order stabil per attempt, submission/auto-submit idempotent, pelanggaran dan pemulihan pengawas. Browser biasa tidak menjamin pencegahan semua kecurangan. FASE 4 belum membuat tabel attempt/answer.

Kapasitas ~180 peserta belum diuji. Limiter login existing 10/username dan 50/IP per 15 menit dapat membatasi shared NAT; session anonim 120/IP/15 menit dan hashing scrypt dua job/antrean 20 dapat menjadi bottleneck. Jangan menaikkan/menonaktifkan limiter tanpa load test relevan. Lock publikasi dapat sementara menunggu auth/akademik mutation lain; optimasi/batching dipertimbangkan berdasarkan pengukuran, bukan mengubah konsistensi secara spekulatif.

## Pengujian dan keterbatasan

Hasil Cloud, 8 Desember 2026 (UTC+7):

| Pemeriksaan | Hasil aktual |
| --- | --- |
| npm test | PASS 56/56: 50 existing + 6 unit baru FASE 4 |
| npm run typecheck | PASS |
| npm run build | PASS, warning chunk Vite non-blocker |
| npm run db:generate | No schema changes sesudah migration 0004, snapshot/journal konsisten |
| npm run test:exams | PASS 24 skenario / 25 tests termasuk parent |
| npm run test:exams-browser | PASS 16 checks Chromium |
| npm run test:isolation-db | PASS 1 composite test, dijalankan sendiri |
| npm run test:questions | PASS 25 skenario / 26 tests termasuk parent |
| npm run test:questions-browser | PASS 22 checks Chromium |
| npm run test:academic | PASS 21 skenario / 22 tests termasuk parent |
| npm run test:integration | PASS 32 skenario auth / 33 tests termasuk parent |
| npm run test:academic-browser | PASS 16 checks Chromium |
| npm run test:auth-browser | PASS 16 checks Chromium |
| npm run test:browser | PASS 7 checks FASE 0 Chromium |
| git diff --check | PASS |
| Schema fixture tersisa | 0, diperiksa lewat pool testing terverifikasi |
| Windows / Edge aktual / LAN | NOT RUN |

Pengujian membuktikan multi-class reuse eksplisit, larangan siswa pada seluruh endpoint management, penolakan unit/owner/assignment, eligibility dan peserta unik, invalid/expired schedule, konflik peserta nyata serta keberhasilan jadwal sama untuk peserta berbeda, token hanya hash dan one-time no-store response, perubahan sumber/re-sync eksplisit, publish ganda tanpa duplikasi, rollback melalui trigger setelah INSERT snapshot, gambar/kunci/bobot/opsi/prompt snapshot tetap sama setelah sumber berubah/bank dihapus, placement transfer tidak mengubah roster, membership revoke menghalangi akses, student projection tanpa data rahasia, cancel/archive dan duplikasi termasuk histori draft yang belum published.

Semua report integrasi/browser final sourceStable=true pada run masing-masing. Sesudah perbaikan UI pembatalan form baru, typecheck/build, browser FASE 4 dan isolation dijalankan kembali dan PASS; sesudah perbaikan penyimpanan metadata bersama pilihan soal, typecheck/build dan 16 browser checks FASE 4 kembali PASS; source backend/regresi fase sebelumnya tidak berubah. Setelah itu hanya dokumentasi hasil diperbarui. Unit dan safety existing dipertahankan; integrasi/browser memakai PostgreSQL disposable dan guard fisik existing, bukan database operasional. Report tersanitasi lokal di .cache/verification, tidak membuat ZIP/trace/HAR atau menyimpan token/cookie/password.

Windows, Microsoft Edge aktual dan LAN: NOT RUN. Tidak ada load test 180, exam engine, attempt/answer, timer, autosave, token validation siswa, shuffle aktual, submission atau grading. Listing/filter client sesuai skala MVP. Warning chunk Vite tetap optimasi FASE 8, bukan kegagalan build. Review source/migration/bukti sebelum integrasi; setelah disetujui, backup dan penerapan migration target dikerjakan operator/Codex Local. Tidak ada migration otomatis startup.

## Bug yang diperbaiki

- Timestamp raw PostgreSQL pada query execute bisa berbentuk string non-ISO. Respons metadata/jadwal kini dinormalisasi UTC ISO, dengan regresi unit dan browser timezone New York.
- Key limiter token di-hash menjadi panjang tetap agar sesuai kolom existing, tanpa mencatat token.
- Arsip draft yang belum published tetap membaca pilihan sumber dan dapat diduplikasi tanpa kehilangan pilihan; published tetap memakai snapshot independen.
- Pembatalan form ujian baru pada route daftar yang sama kini benar-benar kembali ke daftar setelah konfirmasi; roster live dibersihkan setelah publish.
- Perubahan pilihan/urutan soal mempunyai dirty state terpisah. Penyimpanan metadata kini mempertahankan pilihan soal sementara, sehingga dua kelompok perubahan tidak saling mengunci tombol simpan atau membuang pilihan diam-diam. Preview ditutup setelah reload paket agar tidak memakai state lama.

Tidak ada critical issue yang diketahui. Verdict implementasi: **READY FOR FASE 4 REVIEW**. Pengguna kemudian menyetujui finalisasi Git; PR menuju main disiapkan tanpa merge. Deployment/verifikasi Windows tetap melalui Codex Local setelah integrasi.


## Daftar file perubahan

Total **24 file**, termasuk file baru/untracked. Migration 0000–0003, authentication service, academic business logic, Question Service dan dependency lockfile tetap utuh. Tidak ada .env, credential, dump, token, data operasional atau artefak testing dalam daftar file perubahan Git.

| File | Fungsi |
| --- | --- |
| `apps/api/drizzle/0004_tiny_fabian_cortez.sql` | Migration aditif tujuh tabel Exam Management dan reuse scope. |
| `apps/api/drizzle/meta/0004_snapshot.json` | Snapshot Drizzle 0004. |
| `apps/api/drizzle/meta/_journal.json` | Entry journal 0004. |
| `apps/api/integration/exams-browser.ts` | 16 checks browser end-to-end termasuk timezone, publish, siswa dan lifecycle. |
| `apps/api/integration/exams.integration.ts` | 24 skenario PostgreSQL, authorization, rollback, concurrent conflict dan immutable snapshot. |
| `apps/api/integration/support/lifecycle.ts` | Tambahan nama tabel exams pada allowlist ekspresi constraint fixture. |
| `apps/api/src/app.ts` | Route frontend produksi daftar/detail ujian. |
| `apps/api/src/db/schema.ts` | Model tujuh tabel baru, FK, constraints dan index. |
| `apps/api/src/modules/auth/auth.routes.ts` | Registrasi Exam Management di bawah guard existing. |
| `apps/api/src/modules/exams/exams.routes.ts` | Endpoint operator, snapshot image dan proyeksi jadwal siswa. |
| `apps/api/src/modules/exams/exams.service.ts` | Authorization, draft, eligibility, selection/reuse, token, conflict, publish dan snapshots. |
| `apps/api/test/exams.test.ts` | Enam tes kontrak/default/jadwal/timezone/token/proyeksi/format timestamp. |
| `apps/web/src/components/auth-layout.tsx` | Menu Ujian untuk admin/guru. |
| `apps/web/src/main.tsx` | Protected routes daftar/detail ujian. |
| `apps/web/src/pages/account-pages.tsx` | Jadwal Ujian Saya pada dashboard siswa. |
| `apps/web/src/pages/exam-page.tsx` | UI lima langkah, daftar/detail, peserta, soal, konfigurasi, token dan lifecycle; jadwal siswa. |
| `apps/web/src/pages/question-bank-page.tsx` | Ekspor hook unsaved guard existing untuk dipakai Exam Management. |
| `docs/API.md` | Endpoint/payload/proyeksi dan publication contract FASE 4. |
| `docs/PHASE-4-STATUS.md` | Panduan praktis, model, kontrak FASE 5, hasil tes, batas dan daftar perubahan. |
| `docs/SRS.md` | Requirement FASE 4 ditambahkan; fase sebelumnya dipertahankan. |
| `docs/TESTING.md` | Suite FASE 4 dan petunjuk isolation standalone. |
| `package.json` | Script test:exams dan test:exams-browser. |
| `packages/shared/src/exams.ts` | Kontrak Zod, konfigurasi, jadwal/proyeksi dan konversi WIB. |
| `packages/shared/src/index.ts` | Ekspor kontrak Exam Management. |


## Finalisasi Git dan kontrak internal FASE 5

Final review mencakup seluruh 24 file (tracked dan untracked), migration aditif, snapshot/journal konsisten, authorization, eligibility, proyeksi allowlist siswa, token, lifecycle, dan transaksi publication. Tidak ditemukan critical bug yang memerlukan perubahan kode aplikasi. Ditambahkan satu skenario real PostgreSQL untuk dua ujian berbeda yang dipublikasikan bersamaan pada peserta dan window sama: tepat satu response 200 dan satu 400 konflik, winner PUBLISHED dengan dua snapshot, loser DRAFT tanpa snapshot, masing-masing hanya satu row participant. Ujian winner test dibatalkan setelah assertion. Tes publish ganda untuk exam yang sama dan rollback setelah INSERT tetap PASS.

Verifikasi finalisasi: `npm run test:exams` PASS 24 skenario / 25 tests, `npm run typecheck` PASS, `git diff --check` PASS. Kode aplikasi, migration dan frontend tidak berubah dari versi yang telah lulus 56 unit/safety tests, 16 browser checks FASE 4, build dan regresi FASE 0–3. Tidak mengulang seluruh regresi. Tidak ada fingerprint tambahan, ZIP, secret/artefak testing atau data operasional yang disiapkan untuk Git. Source snapshot baru hanya menambah tes dan dokumentasi pada file FASE 4 yang sama.

| Kontrak internal | Lokasi dan aturan konsumsi FASE 5 |
| --- | --- |
| Published exam ID | `exams.id`, wajib status PUBLISHED; CANCELLED/ARCHIVED tidak dapat dimulai. |
| Participant ID | Composite key `exam_participants(exam_id,user_id)`; keanggotaan roster dibekukan, status akun/role/membership/unit tetap diperiksa pada akses aktual. |
| Question snapshot ID | `exam_question_snapshots.id` dan `exam_id`; gunakan row snapshot, bukan source_id untuk delivery/grading. |
| Stable option IDs | `exam_question_snapshots.content.options[].id` dan `correct_ids`; pengacakan kelak hanya mengubah urutan tampilan. |
| Snapshot images | `exam_snapshot_images.snapshot_id = exam_question_snapshots.id`, bytea/MIME independen dari sumber; authorize exam/participant sebelum delivery baru. |
| Server schedule | `exams.starts_at/ends_at` timestamptz, clock PostgreSQL; timestamp API dinormalisasi ISO UTC dan operator WIB. |
| Duration | `exams.duration_minutes`; batas attempt kelak min(started_at + duration, ends_at), refresh tidak mengatur ulang. |
| Token verification | `exams.token_hash`, `compareExamToken` timing-safe dalam exams.service.ts; plaintext hanya saat operator generate. Verifikasi peserta memerlukan auth, eligibility dan limiter per actor/exam, belum diekspos pada FASE 4. |
| Shuffle configuration | `exams.config.shuffleQuestions/shuffleOptions`; order per attempt harus stabil dan disimpan pada FASE 5; TRUE_FALSE tetap. |
| Violation policy | `exams.config.violationPolicy/violationLimit`; belum ada deteksi/lock attempt, FASE 5 wajib pemulihan oleh pengawas. |
| Score visibility | `exams.config.scoreVisibility` HIDDEN/MANUAL_RELEASE, tidak memberi publikasi kunci. |
| Participant vs grading projection | Jangan mengirim content penuh: proyeksi peserta kelak hanya type/prompt/direction/options/weight + gambar authorized. `correct_ids`, `answers`, `rubric`, `explanation` tetap internal grading; API jadwal FASE 4 bahkan tidak mengirim soal/gambar. |

Hash token tidak pernah diproyeksikan ke siswa/detail/list; logger existing hanya metadata request dan error tersanitasi, tidak request/response body. Semua respons API termasuk token diberi Cache-Control: no-store. Token tetap hanya memori React, bukan browser storage. Published settings/config, participant identities dan academic context tetap immutable melalui API; pengecualian terbatas regenerate token sebelum mulai serta cancel/archive yang sudah didokumentasikan.

Verdict finalisasi: **READY TO MERGE**. Tidak ada critical issue yang diketahui. Windows/Edge/LAN tetap NOT RUN. Tidak melakukan merge, migration operasional, attempt, autosave, timer, submission, grading atau pekerjaan FASE 5.

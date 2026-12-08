# Testing terisolasi — FASE 1.7

Runner mutatif hanya memakai `TEST_DATABASE_URL`; tidak ada fallback ke `DATABASE_URL`.
`DATABASE_URL` tetap dibaca sebagai konfigurasi aplikasi dan deny-name pembanding, tanpa koneksi ke database tersebut. Jangan mengubah `.env` operasional untuk testing. Sediakan variabel testing di environment proses/secret store. Tidak ada dependency baru.

## Konfigurasi

Lihat `testing.env.example` sebagai contoh metadata, bukan file yang dimuat otomatis. Tetapkan:

- `TEST_DATABASE_URL`: koneksi rahasia role testing ke database terpisah.
- `TEST_DATABASE_ALLOWED_TARGETS`: JSON array target yang secara eksplisit disetujui operator: host, port koneksi, database, role, serverAddress dan serverPort hasil query server.
- `BROWSER_CHANNEL`: `chromium` (default; browser Playwright yang sudah terpasang) atau `msedge`.
- `BROWSER_EXECUTABLE_PATH`: opsional, path absolut browser terpasang; jika diisi mengalahkan channel.

Jangan memasukkan connection string ke argumen CLI, log, screenshot, atau Git. URL testing tidak menerima query parameters/fragment, termasuk `options` atau override host/db. Gunakan pengaturan trust/CA yang diverifikasi operator; jangan menonaktifkan TLS verification. Kebutuhan SSL melalui URL query belum didukung oleh guard ini.

Allowlist bukan sekadar nama database: identitas live diperiksa dengan BEGIN READ ONLY sebelum CREATE SCHEMA. Database, current/session role, inet_server_addr/port harus cocok persis. Hostname koneksi harus cocok dengan entry allowlist; alias/IPv4/IPv6 lain memerlukan entry tersendiri. Target dengan nama database aplikasi ditolak bahkan jika host/password berbeda. Role aplikasi dan testing tidak boleh sama.

Role testing harus dapat CREATE dalam database testing, tanpa superuser/CREATEDB/CREATEROLE/REPLICATION/BYPASSRLS atau membership role administratif/predefined PostgreSQL. Role tidak boleh CREATE dalam schema public, CONNECT atau memiliki database non-template lain (termasuk postgres). Verifikasi ini menghitung privilege efektif termasuk PUBLIC. Guard menolak bila metadata tidak tersedia atau identitas tidak cocok.

Batas: guard mempercayai konfigurasi allowlist operator, server PostgreSQL, DNS/network dan authentication yang digunakan. Ini bukan pembuktian kriptografis identitas cluster atau perlindungan dari administrator PostgreSQL berbahaya. Untuk proxy yang menyamarkan identitas/merutekan ke backend berbeda, jangan menjalankan test; gunakan endpoint dedicated yang stabil. Pin DNS/alamat dan batasi akses role pada sisi server. Jangan menguji guard dengan DDL terhadap database operasional.

## Perintah

Dari root repository, setelah dependency dan browser tersedia:

```
npm test
npm run typecheck
npm run build
npm run test:integration
npm run test:isolation-db
npm run test:auth-browser
npm run test:browser
```

Untuk browser development, set `PHASE1_BROWSER_MODE=development` di environment proses sebelum `npm run test:auth-browser`. Windows menggunakan `$env:PHASE1_BROWSER_MODE='development'`, Linux `PHASE1_BROWSER_MODE=development npm run test:auth-browser`.

Tidak ada browser yang diunduh otomatis. Browser tidak tersedia menghasilkan BLOCKED dan exit nonzero. Nonzero pada Node test runner dapat berarti guard BLOCKED; lihat pesan aman dan report, bukan anggap assertion aplikasi gagal.

Test server memakai loopback dan port dinamis, bukan port aplikasi operasional. Pemeriksaan header nonce mengikat health/proxy ke child run tersebut. Konflik bind/start dilaporkan BLOCKED tanpa membunuh listener lain. Child menerima DATABASE_URL fixture testing secara eksplisit; tidak memakai `--env-file` operasional. Browser FASE 0 juga memakai fixture testing karena halaman dapat membuat session anonim.

32 skenario integrasi historis dipertahankan; Node menghitung 33 termasuk parent. Auth browser memuat 16 checks; smoke FASE 0 tujuh checks. Tes baru guard/lifecycle terpisah dari jumlah historis.

## Lifecycle dan hasil

Setiap fixture memakai schema acak 128 bit. Guard berjalan sebelum DDL. Migration fixture berada dalam transaksi dengan search_path fixture,pg_catalog; referensi schema yang tidak direview ditolak. Tidak ada fallback public untuk objek aplikasi. Cleanup LIFO ditambahkan segera setelah schema dibuat dan mencakup rollback migration, seed, startup, test dan browser. Error cleanup menggagalkan run secara eksplisit. Schema aplikasi/migration source tidak diubah.

Runner integration/browser menghasilkan `.cache/verification/<timestamp-random>/report.json` berisi run ID, commit, OS, Node, mode, browser/version jika dijalankan, status dan hitungan. PASS adalah checks yang selesai; FAIL/BLOCKED adalah kegagalan terminal, NOT_RUN sisa checks yang belum dieksekusi. Cleanup error setelah seluruh checks dapat menambah FAIL di luar jumlah checks. Artefak ini diabaikan oleh Git melalui aturan `.cache/` yang sudah ada. Historical `docs/verification` tidak ditimpa.

Screenshot hanya login kosong atau halaman status fixture. Tidak menyimpan trace, HAR, cookie, request body, raw exception driver, atau password. Jangan menambahkan trace/screenshot form berisi kredensial tanpa redaksi dan review.

Fixture juga menulis ownership.json sebelum DDL: schema tepat, target nonrahasia, run ID dan parent run ID bila tersedia. Gunakan manifest ini untuk rekonsiliasi recovery; keberadaannya bukan izin menghapus resource.

SIGKILL, crash OS, atau pemadaman dapat melewati finally. Recovery manual: identifikasi run ID, waktu, target testing dan schema tepat dari katalog/log operator; pastikan bukan resource run aktif; backup bila perlu; tinjau kepemilikan dan relasi sebelum menghapus SATU schema tersebut. Jangan menghapus massal berdasarkan prefix. Jangan menghapus database aplikasi. Stop proses hanya bila PID dan port terbukti milik test run.

Panduan provisioning Windows: [WINDOWS-TEST-DATABASE.md](WINDOWS-TEST-DATABASE.md). Tidak ada klaim verifikasi Windows dari Cloud Linux.

## Remediasi R1–R3 (FASE 1.7B)

Pool testing memakai Client yang menahan penyelesaian connect hingga verifikasi read-only pada koneksi fisik yang sama selesai. Semua koneksi migration, seed, query, replacement dan cleanup melalui gerbang ini. Child API dan Vite menerima DATABASE_URL fixture dan memakai preload testing sebelum server aplikasi diimpor; tidak ada perubahan factory/runtime aplikasi. Ini bukan async pool event listener. Kegagalan verifikasi menutup koneksi dan memblokir query aplikasi/DROP; ownership manifest dipertahankan untuk recovery. Identitas endpoint bukan identitas cluster kriptografis: operator tetap harus menjamin endpoint stabil dan autentikasi tepercaya; jangan menggunakan proxy yang dapat menyamarkan identitas backend.

Akuisisi fixture paralel menggunakan allSettled dan mencatat setiap resource sukses segera. Jika salah satu gagal, seluruh hasil ditunggu dan seluruh resource sukses dibersihkan; error inisialisasi serta cleanup disimpan terpisah tanpa menampilkan detail sensitif. Error cleanup tidak menjadi PASS.

Setiap report menyimpan manifest path/SHA-256 source tracked dan untracked relevan, perubahan tracked, penghapusan, baseline/branch/dirty, fingerprint agregat deterministik dan identitas konfigurasi nonrahasia. Source, migration, build/test config, manifest dan lockfile tercakup; .env/data/trace/screenshot/artefak dikecualikan. Fingerprint diperiksa sebelum dan sesudah run; source yang berubah membuat report FAIL dan exit nonzero. Bekukan source sebelum regresi final. Bukti durable harus menyalin hanya report/manifest/ringkasan tersanitasi terpilih ke lampiran review, bukan seluruh .cache. Commit baseline saja bukan identitas perubahan uncommitted.

Untuk regresi final dari satu snapshot source, gunakan `npm run verify:phase17b` setelah seluruh perubahan dibekukan. Driver menjalankan unit, typecheck, build, isolation database, integration, browser production/development, regresi browser dan git diff --check. Gunakan VERIFICATION_EVIDENCE_DIR di luar checkout untuk ringkasan durable. Driver hanya menyalin report JSON tersanitasi dari jendela run ini beserta SHA-256; tidak menyalin ownership endpoint, raw log, screenshot, trace, atau .env. Run yang source-nya berubah/mismatch tetap gagal dan bukan bukti final. Tidak ada commit/push yang dilakukan driver.

## FASE 3 — Question Bank

Dengan konfigurasi TEST_DATABASE_URL/allowlist dan Chromium yang sama:

```
npm test
npm run typecheck
npm run build
npm run test:isolation-db
npm run test:questions
npm run test:questions-browser
npm run test:integration
npm run test:academic
npm run test:auth-browser
npm run test:academic-browser
npm run test:browser
git diff --check
```

`test:questions` membuat fixture unik, menggunakan migration 0000–0003, menguji upgrade data FASE 2, role/unit/owner/assignment, lima tipe soal, UUID opsi, duplikasi, gambar privat, READY dan import atomik. Skenario batas kapasitas sengaja gagal sesudah sebagian INSERT dilakukan: transaksi harus mengembalikan seluruh INSERT dan status READY. Tidak ada perubahan pada database operasional. Fixture helper hanya menambahkan nama tabel FASE 3 yang telah direview ke allowlist ekspresi constraint; pemeriksaan target/koneksi/privilege existing tetap berlaku.

Browser Question Bank memakai real API + fixture, lima editor/preview, Arab/RTL/HTML sebagai teks, unsaved navigation/logout, gambar, urutan, status, Excel, duplikasi, responsif dan penolakan siswa. Tidak merekam trace/cookie/credential. Report tersanitasi tetap di `.cache/verification` (diabaikan Git); ringkasan tahan lama ada di PHASE-3-STATUS.md. Windows/Edge/LAN diuji terpisah setelah integrasi.

## FASE 4 — Exam Management

Tambahan perintah: `npm run test:exams` (PostgreSQL) dan `npm run test:exams-browser` (Chromium, production build). Jalankan bersama `npm test`, `npm run typecheck`, `npm run build`, regresi Question Bank/auth/akademik dan `git diff --check`. Jalankan `npm run test:isolation-db` **sendirian**: suite tersebut memeriksa daftar schema fixture seluruh database sehingga runner lain tidak boleh menambah/menghapus schema selama pemeriksaan.

Integrasi mencakup upgrade dari FASE 3, role/unit/ownership/assignment, roster eligibility, multi-class reuse scope eksplisit, READY/ACTIVE source, source change/re-sync, schedule/conflict, token tanpa plaintext persistence, rollback publish dengan trigger fixture sesudah snapshot INSERT, concurrent publish, snapshot tetap utuh sesudah sumber/gambar/bank diubah/dihapus, perpindahan placement, student projection, duplikasi dan lifecycle. Browser memakai timezone America/New_York untuk membuktikan input/tampilan WIB independen timezone perangkat; operator create → peserta → soal → jadwal → token → review → publish → duplicate/cancel/archive, lalu dashboard siswa tanpa data rahasia. Tidak ada trace/HAR/screenshot/token/password pada artefak.

Fixture memakai migration 0000–0004 dengan target safety guard yang sama. Allowlist ekspresi constraint hanya menambah tabel exams; tidak mengubah guard URL/privilege/koneksi. Tes tidak menjalankan migration operasional. Ringkasan tahan lama: PHASE-4-STATUS.md; report lokal .cache/verification tetap diabaikan Git.

## FASE 5 — Exam Engine

Gunakan konfigurasi testing disposable dan allowlist existing (lihat WINDOWS-TEST-DATABASE); jangan arahkan runner ke DATABASE_URL operasional. Runner memverifikasi koneksi, membuat schema run unik, menjalankan migration/seed sintetis dan membersihkannya pada success/failure. Tidak ada bypass guard.

- `npm run test:exam-engine`: PostgreSQL integration, termasuk upgrade legacy FASE 4, concurrency, deadline setelah lock, atomic failure, dedup lintas service restart, eligibility/cancellation, expiry dan no-global-lock hot path.
- `npm run test:exam-engine-browser`: Chromium, 17 kelompok termasuk lima input, viewport, IndexedDB offline/reload, pergantian akun, response loss, dua tab stale, lock/unlock dan receipt.
- `npm run test:exam-engine-load`: real HTTP + PostgreSQL, 180 akun berbeda, 40 soal/lima tipe/empat gambar sintetis, login burst concurrency 12, 180 start, autosave burst dan sustained jitter >=300 detik, API process restart, resume, expiry worker dan 180 terminal receipts. `ENGINE_LOAD_SECONDS` boleh 300–900, tidak boleh lebih singkat untuk klaim kapasitas.

Jalankan `npm test`, typecheck, build, historical integration/browser suites, dan isolation-db. Jalankan isolation-db sendiri setelah runner fixture lain selesai, karena memeriksa seluruh schema tersisa. Jangan mengedit source ketika runner yang memverifikasi source sedang berjalan.

Artefak tersanitasi di `.cache/verification/<run-id>/`: ringkasan PASS/FAIL dan `load-metrics.json` (latency per kelas request, counts, resource sampling dan integrity). Jangan commit raw browser traces, cookie, token, password atau pending jawaban. Simpan angka hasil dan ringkasan prosedur di PHASE-5-STATUS agar bukti penting tetap tersedia setelah Cloud berakhir. Cloud loopback bukan pengujian Windows/LAN/perangkat fisik.

Finalisasi FASE 5: `ENGINE_BROWSER_LAN=1 npm run test:exam-engine-browser` menjalankan suite Engine yang sama melalui IPv4 non-loopback Cloud. Server fixture bind 0.0.0.0 hanya untuk mode ini, tetap menggunakan koneksi DB terverifikasi; tidak mengubah firewall. Suite memastikan secure context false dan randomUUID tidak tersedia, lalu memverifikasi fallback Web Crypto melalui start/autosave/recovery/violation/submission. Ini bukan tes Windows atau LAN sekolah. Tambahan integrasi deadline mid-batch memaksa query pertama tertunda hingga deadline lalu memeriksa 409, rollback seluruh batch dan committed receipt langsung pada DB sebelum resume.

Jika kebijakan Cloud menolak non-loopback, gunakan `ENGINE_BROWSER_UUID_FALLBACK=1 npm run test:exam-engine-browser` untuk menguji fallback dengan native randomUUID dinonaktifkan. Laporkan HTTP non-loopback NOT VERIFIED secara terpisah.

## FASE 6 — Grading

Gunakan TEST_DATABASE_URL dan allowlist verified disposable existing, tidak ada fallback operasional. Runner FASE 6 memakai fixture sintetis dengan schema milik run dan cleanup existing.

- `npm run test:grading`: grouped real PostgreSQL tests untuk migration FASE 5, eligibility, role/unit/owner/assignment, automatic atomicity/idempotency, manual precision/stale write, finalize/reopen/release races, visibility, identity snapshot, Excel, immutable answers/receipts serta coexistence autosave/expiry.
- `npm run test:grading-browser`: Chromium teacher workspace, filter, esai/isian, validasi, refresh, finalize/reopen/release/revoke, download Excel, student isolation/empty states dan viewport 390/768/1440.
- `npm run test:grading-load`: real HTTP management dan active autosave, disposable PostgreSQL, 180 terminal synthetic attempts × 40 snapshots (7200 grades), 24 esai manual, automatic rerun, batch finalization, export dan direct DB assertions. Tidak mengklaim login capacity dari fixture terminal sintetis. API login operator/siswa aktif nyata.

Jalankan unit, typecheck, build, isolation-db (sendiri), seluruh required backend regression dan browser relevan. Engine/auth hot path tidak diubah; pertahankan bukti sustained FASE 5 dan gunakan targeted concurrent grading/autosave, tanpa mengulang benchmark lima menit tanpa kebutuhan. Artefak sanitized di `.cache/verification/<run>/report.json` dan grading-metrics.json; jangan commit dump/trace/cookie/raw answers. Angka final disalin ke PHASE-6-STATUS agar bertahan setelah Cloud.

## FASE 7 — Monitoring

`test:monitoring` real PostgreSQL integration: authorization/unit/ownership/assignment, migration FASE 6, set-based progress, SQL NULL/clear semantics, consistent counts, heartbeat throttling/identity/server time, stale signals without violations, pending expiry read-only, existing concurrent unlock, history cursor, export safety dan terminal integrity.

`test:monitoring-browser` Chromium: loading/empty, selection/filter, counts, actual polling/submission, delayed poll no overlap, hidden pause, stale/recovery, scope switch/late response, actual unlock/history, student heartbeat and error, export, role guard dan viewport 390/768/1440.

`test:monitoring-load` menjalankan combined Engine workload minimal 300 detik: 180 akun/session/start, 40 soal/lima tipe/empat gambar, autosave burst+sustained+jitter/retry/stale probes, heartbeat semua siswa sekitar25 detik, lima pengawas polling sekitar10 detik, history/unlock, actual API restart, worker expiry, concurrent submission dan direct integrity. Ini sekaligus mengulang sustained Engine benchmark dengan activity baru; durasi tidak diturunkan ke60 detik untuk menghindari gap verifikasi heartbeat. Benchmark Cloud real HTTP/PostgreSQL bukan Windows/LAN.

Gunakan guard/allowlist disposable existing. Jangan mengedit source saat runner fingerprint existing aktif. Jalankan isolation-db sendiri setelah fixtures lain selesai. Report tersanitasi di `.cache/verification/<run>/report.json` dan monitoring-metrics.json; ringkasan durable pada PHASE-7-STATUS. Tidak ada dump/trace/cookie/answer yang perlu di-commit.


## FASE 8 — targeted acceptance

Gunakan PostgreSQL disposable/allowlist dan Chromium existing; jangan mengarahkan runner ke database operasional.

- `npm run test:phase8`: live token rotation dengan authorization/reason/audit/limiter, concurrent rotation/start/autosave, active answer/deadline/snapshot preservation, serta upgrade metadata audit mempertahankan histori.
- `npm run test:phase8-browser`: 10 kelompok, fixture synthetic SMP kelas VII melalui Academic/Question/Exam services existing, login guru, rotasi token saat jadwal aktif, clipboard fallback HTTP, siswa start/save lima tipe/submit, auto/manual grading, finalize/release, student visibility dan Excel export, audit reason, pending response unit switch, responsive 390/768/1440. Save fixture deterministik memakai Engine API asli, bukan typing seluruh jawaban lewat UI; submission dan penilaian dijalankan lewat UI.
- Regresi terdampak: `test:exams`, `test:exams-browser`, `test:questions-browser`, `test:academic-browser`, `test:monitoring-browser` (termasuk security hotfix), `test:grading-browser`, `test:exam-engine-browser`, `test:auth-browser`, `npm test`, `test:isolation-db`, typecheck/build/diff check.
- Tidak mengulang sustained 180 peserta karena Engine backend/heartbeat/answer paths identik dengan baseline; concurrency operasi baru dibuktikan dengan PostgreSQL nyata. Upgrade operasional tidak dijalankan.
- Preview gambar sintetis ditulis di `.cache/verification/<run>/` (di-ignore), tanpa password/token pada screenshot preview yang diserahkan. Tidak memasukkan raw artifacts ke Git.

Hasil dan batas aktual: `docs/PHASE-8-STATUS.md`.


## FASE 9 — final readiness

- `npm run test:readiness`: mode gabungan runner180 siswa/lima pengawas selama >=300 detik, token rotation/start race, 40 soal/lima tipe, heartbeat/polling, autosave/retry/stale/reconnect, actual API restart dan10 real connection refusals/replay, expiry worker/submission, grading/manual/re-run/finalize/release, Excel180 dan PostgreSQL backup/restore31 tabel.
- Tetap gunakan TEST_DATABASE_URL/allowlist testing existing, bukan koneksi operasional. Butuh pg_dump/pg_restore di PATH; Cloud dapat memakai client dalam container testing yang identitas IP-nya cocok dengan allowlist: `READINESS_PG_CONTAINER=kanzus-phase17-tests npm run test:readiness`. Nama container tidak cukup: helper memverifikasi target DB/role/server dan hanya drop/restore schema run tersebut. Native Windows menggunakan client PostgreSQL di PATH tanpa READINESS_PG_CONTAINER; belum diklaim PASS.
- `npm run test:deployment`: opt-in trust proxy hanya loopback+HTTPS/Secure, default LAN tidak percaya forwarded headers, spoof dari peer tidak tepercaya ditolak.
- `npm run test:https`: TLS loopback nyata dengan sertifikat sintetis sementara, login/logout Secure/HttpOnly, exact Origin/CSRF dan spoofed forwarding. Client test saja memakai rejectUnauthorized=false untuk self-signed fixture; konfigurasi production tidak boleh menonaktifkan verifikasi TLS.
- Regresi dependency terdampak: unit/safety, academic/question import, grading/export, token rotation, Engine browser17 dan E2E10. Safety/isolation dijalankan terpisah setelah semua fixtures lain selesai. Tidak menjalankan ulang audit/regresi modul lain tanpa perubahan relevan.
- Runbook, backup/restore, online deployment dan release gates ada di OPERATIONS.md, BACKUP-RESTORE.md, ONLINE-DEPLOYMENT.md, RELEASE-CHECKLIST.md; hasil aktual PHASE-9-STATUS.md dan advisory DEPENDENCY-ADVISORIES.md.

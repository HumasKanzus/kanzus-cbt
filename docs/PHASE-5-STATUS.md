# FASE 5 — Exam Engine

Baseline: `b08a55569af763b8865b7ba8451d29356f11ac2a` (main, FASE 4 diterima). Branch: `feature/phase-5-exam-engine`. Implementasi dan final review disiapkan untuk integrasi Git yang telah disetujui; tidak ada migration operasional. Pengujian menggunakan PostgreSQL disposable Cloud dan Chromium.

## Lifecycle, delivery dan timer

Satu attempt per `(exam_id,user_id)`, participant composite FK. Start memeriksa session/account/role/unit/membership/participant serta PUBLISHED dan window PostgreSQL. Start berulang meresume attempt/order/deadline yang sama tanpa token ulang; attempt terminal tidak dibuka kembali. Token hanya hash existing, limiter lima kegagalan actor+exam/lima menit.

Urutan soal dan opsi MC/MR diacak dengan crypto random dan disimpan JSONB sekali; TRUE_FALSE tetap. Student projection explicit allowlist menggunakan immutable snapshot ID dan stable option IDs. Kunci, rubric, explanation, token/hash dan identitas peserta lain tidak terkirim. Gambar dimuat satu per endpoint privat, bukan binary dalam state JSON. LOCKED/terminal tidak menerima delivery soal/gambar.

Deadline = min(start PostgreSQL + duration, exam end), persisten. Boundary mengambil waktu setelah row lock. Countdown frontend menggunakan performance.now dan sinkronisasi server; jam perangkat tidak menentukan acceptance. Lock/logout/offline tidak memperpanjang deadline.

IN_PROGRESS → LOCKED → IN_PROGRESS hanya lewat operator berwenang dan alasan audit; tidak reset waktu/order. IN_PROGRESS/LOCKED → SUBMITTED dengan reason MANUAL atau DEADLINE; CANCELLED terpisah bila exam dibatalkan/diarsip sebelum terminal. Submission yang sudah committed tidak ditulis ulang oleh pembatalan berikutnya. Receipt UUID stabil menyimpan identitas sendiri, timestamp server dan counts persisted tanpa nilai/kunci.

## Answer, concurrency dan recovery

Migration `0005_outstanding_malice.sql` menambahkan exam_attempts, exam_responses, exam_mutations, exam_token_attempts, exam_violation_events, indexes dan constraints; unique `(snapshot_id,exam_id)` ditambahkan pada tabel snapshot untuk composite FK. Migration 0000–0004 utuh. Upgrade dari schema FASE 4 dengan published exam diuji. Tidak ada duplikasi grading keys.

Response keyed attempt/snapshot menyimpan JSONB answer (termasuk explicit null), doubtful, revision dan timestamp. Tidak ada row berarti belum pernah disimpan; row null/empty berarti telah dikosongkan. Batch maksimal 20/128 KiB, strict fields, validasi snapshot/options dan panjang teks; seluruh batch atomik. Mutation UUID+digest persisten menjamin retry tidak mengubah revision dua kali. Stale expected_revision atau reuse UUID dengan payload berbeda menghasilkan 409 dan rollback, tanpa blind overwrite.

Engine memakai transaksi PostgreSQL langsung tanpa advisory lock global auth. Lock order: exam SHARE → user SHARE → unit/membership SHARE → session SHARE → participant (UPDATE untuk start, SHARE untuk lainnya) → attempt UPDATE. Ini menyinkronkan cancellation/eligibility tetapi membiarkan siswa berbeda berjalan paralel. Save hanya mengambil snapshot relevan, bukan semua bank/gambar. Write conditional memeriksa deadline lagi di SQL. Pool API bounded 10.

Frontend debounce 1000ms, satu in-flight queue, flush navigasi/focus/online/periodik dan retry bounded backoff+jitter. Status SAVED hanya sesudah acknowledgement. Konflik perlu state authoritative dan pilihan ulang eksplisit. Pending IndexedDB berisi perubahan belum acknowledged, user/unit/exam/attempt/client scope dan expiry 48 jam; tidak menyimpan auth cookie/token/hash/kunci atau seluruh soal. Client ID nonrahasia di sessionStorage. Replay hanya setelah identity/state server cocok. Queue terminal dibersihkan; quota/storage failure ditampilkan dan RAM pending dipertahankan. Offline bukan jaminan durability: penghapusan storage/browser/perangkat rusak dapat menghilangkan jawaban yang belum acknowledged; setelah deadline pending ditolak, bukan dibackdate.

Violation hanya visibility/fullscreen, dedup UUID dan debounce server tiga detik. DISABLED tanpa penalti, WARN_ONLY mencatat tanpa lock, LOCK_AFTER_LIMIT mengunci sesuai config (default tiga). Unlock mereset cycle count, mempertahankan total dan histori event. UI proctor minimal scoped teacher/admin, tanpa jawaban rahasia.

Submit menyimpan final batch valid dan terminal receipt dalam satu transaksi; conflict tidak diam-diam menutup attempt. Lazy expiration dan sweep tiap 10 detik, batch maksimal 30, per-attempt SKIP LOCKED, aman multi-instance tanpa global exclusive lock. Startup sweep memulihkan expired attempts; graceful close menunggu sweep. Server downtime tidak menambah deadline.

## Authentication capacity

Baseline sebelum perubahan: 180 akun berbeda, satu IP, concurrency 12; 50 berhasil, 130 terkena 429, 5.67 detik total. Default lama login 50/IP dan anonymous session 120/IP tidak cukup untuk shared NAT. Default keduanya kini configurable 600/15 menit; username tetap 10/15 menit, scrypt N=131072/concurrency dua/queue 20 tidak berubah. AUTH_BUSY 503 memberi Retry-After 2 dan login browser bounded retry+jitter. Tidak ada trust X-Forwarded-For atau bypass production. Tradeoff: budget lintas username per IP meningkat; limit akun tetap dan observasi NAT deployment tetap perlu.

## Hasil verifikasi implementasi awal

**READY FOR FASE 5 REVIEW — functional dan benchmark Cloud PASS (8 Desember 2026).**

| Suite | Hasil |
|---|---:|
| Unit/safety | 60/60 (56 historis + 4 kelompok Engine baru) |
| Engine PostgreSQL | 20/20 skenario; Node melaporkan 21 termasuk parent suite |
| Authentication PostgreSQL | 32/32; Node 33 termasuk parent |
| Academic PostgreSQL | 21/21; Node 22 termasuk parent |
| Question Bank PostgreSQL | 25/25; Node 26 termasuk parent |
| Exam Management PostgreSQL | 24/24; Node 25 termasuk parent |
| Database isolation | PASS, 1 parent berisi injected failures dan parallel ownership |
| Engine Chromium | 17/17 |
| Authentication Chromium | 16/16 production + 16/16 development |
| Academic / Question Bank / Exam browser | 16/16, 22/22, 16/16 |
| System browser FASE 0 | 7/7 |
| Typecheck / production build / diff check | PASS |

Migration upgrade legacy, deadline setelah menunggu lock, failure rollback tanpa acknowledgement, stale concurrent write, dedup setelah restart service, expiry manual/worker race, membership/cancellation race, dan save tanpa global advisory lock terverifikasi. Browser mencakup offline/reload, pergantian akun, lost response, dua tab, viewport 360/390/768/1440 dan tidak ada uncaught JS error. Setelah penambahan scope check pasca-read IndexedDB, Engine browser, typecheck dan build kembali PASS. Tidak perlu mengulang historical backend untuk perubahan frontend tersebut.

Masalah yang ditemukan selama implementasi dan diperbaiki: urutan SQL generated constraint parent harus mendahului composite FK baru; pembacaan recovery async perlu memeriksa scope lagi setelah await. Assertion browser historis pesan kosong diperbarui ke UI lobby baru, tanpa mengurangi assertion cancellation/archive. Tiga perbaikan harness (expectation CSRF 403 setelah revocation, fixture deadline tidak boleh sebelum started_at, dan JS serialization browser getter) tidak mengubah policy aplikasi.

### Beban HTTP aktual 180 peserta

40 soal campuran lima tipe, empat gambar WebP sintetis 320×180, 180 akun berbeda dari satu IP, PostgreSQL nyata dan proses API production. Login concurrency 12; start/save/submit burst dari seluruh peserta; sustained jitter delapan detik per gelombang; actual API process restart dan resume seluruh peserta.

- Login 180/180 selesai **19,704 detik**; start burst selesai **0,440 detik**.
- Sustained **304,284 detik**, 39 gelombang termasuk burst awal; 7.020 mutation acknowledged, seluruh final value/revision/doubtful cocok di PostgreSQL. Run ini menyentuh 39 snapshot berbeda per peserta; revision update berulang pada snapshot sama diuji suite integrasi/browser.
- Total **8.862 request**, **26,79 request/detik** rata-rata seluruh run (termasuk login/idle).
- HTTP 200: 8.850; HTTP 409: 12 probe stale yang disengaja. Raw HTTP error rate **0,1354%**, unexpected error rate **0%**, timeout **0**. 282 retry terencana = 222 mutation retry + 60 submit retry; login pada run ini tidak membutuhkan retry 503.
- Submission burst + retry selesai **0,261 detik**; 180/180 terminal dan 180 receipt unik: 170 MANUAL + 10 DEADLINE oleh worker tanpa request siswa. Late save 180/180 tidak menerima mutation baru.
- Nol duplicate attempt/receipt, nol acknowledged answer hilang, nol stale overwrite atau cross-exam response. Retry tidak menambah revision; count mutation tidak berubah setelah terminal.

| HTTP operation | Count | p50 ms | p95 ms | p99 ms |
|---|---:|---:|---:|---:|
| Login | 180 | 1272.48 | 1473.49 | 1591.19 |
| Start | 180 | 283.86 | 426.40 | 429.37 |
| Autosave sustained | 6840 | 4.94 | 9.69 | 17.16 |
| Autosave burst | 180 | 183.00 | 274.25 | 282.95 |
| Resume after API restart | 180 | 55.20 | 101.60 | 120.78 |
| Submit | 180 | 158.98 | 212.57 | 220.35 |

Seluruh benchmark MVP Cloud tercapai: login ≤120 detik, autosave sustained p95 ≤1000 ms, submit p95 ≤3000 ms, serta integritas. Ini benchmark workload yang dijalankan, bukan SLA atau maksimum throughput.

Resource: quota 4 CPU, cgroup memory limit 32 GiB; peak memory cgroup sampled 1,385 GiB, average CPU cgroup sekitar 0,299 core (mencakup generator/API/aktivitas cgroup, bukan API terisolasi). API pool max 10; koneksi database observed peak 11 termasuk fixture/measurement, active sampled peak 1. Sampling antar-gelombang tidak menangkap peak in-flight/pool queue; tidak diklaim sebagai histogram pool. Generator event-loop p95 20,59 ms; API event-loop lag **NOT MEASURED**.

Artefak sanitized load: `.cache/verification/2026-12-08T02-19-41-185Z-d2a3acc8e2c62a3d/load-metrics.json` dan `report.json` (PASS, 10/10 checks, sourceStable true). Ringkasan angka di dokumen ini mempertahankan bukti setelah workspace berakhir; artefak testing tetap di-ignore, tidak masuk commit. Fixture runner melakukan cleanup; pemeriksaan akhir verified disposable database menunjukkan nol schema fixture tersisa.


## Kontrak internal FASE 6

Grading berikutnya membaca terminal `exam_attempts` (id, exam_id, user_id, status, reason, submitted_at, receipt), `exam_responses` (snapshot_id, value, doubtful, revision) dan immutable `exam_question_snapshots.content` (weight/stable option IDs serta grading keys internal). Relasi composite FK memastikan satu exam. Gunakan hanya SUBMITTED yang policy-nya mengizinkan; CANCELLED tidak otomatis dinilai. Tidak mengubah jawaban terminal. Tidak ada grading, tabel nilai atau endpoint hasil pada FASE 5.

## Batas readiness

Cloud real HTTP loopback dan PostgreSQL bukan bukti Windows/LAN/Wi-Fi sekolah siap. Microsoft Edge, Chromebook dan smartphone nyata belum diuji. Fullscreen bukan lockdown OS; browser visibility hanya sinyal terbatas. Deployment berikutnya perlu smoke Windows, browser/perangkat nyata dan pengujian jaringan sekolah. Commit/push/PR hanya sesuai persetujuan finalisasi; merge dan implementasi FASE 6 tidak dilakukan pada tahap ini.

## Daftar perubahan untuk review

36 file (34 implementasi awal + helper UUID dan dukungan binding server fixture), termasuk file baru. Tidak ada dependency/lockfile baru.

- `.env.example`
- `apps/api/drizzle/meta/_journal.json`
- `apps/api/integration/exams-browser.ts`
- `apps/api/integration/support/lifecycle.ts`
- `apps/api/integration/support/server.ts`
- `apps/api/src/app.ts`
- `apps/api/src/config/env.ts`
- `apps/api/src/db/schema.ts`
- `apps/api/src/lib/errors.ts`
- `apps/api/src/modules/auth/auth.routes.ts`
- `apps/api/src/modules/auth/auth.service.ts`
- `apps/web/src/hooks/use-auth.tsx`
- `apps/web/src/main.tsx`
- `apps/web/src/pages/account-pages.tsx`
- `apps/web/src/pages/exam-page.tsx`
- `apps/web/src/styles.css`
- `docs/API.md`
- `docs/AUTHENTICATION.md`
- `docs/SRS.md`
- `docs/TESTING.md`
- `package.json`
- `packages/shared/src/index.ts`
- `apps/api/drizzle/0005_outstanding_malice.sql`
- `apps/api/drizzle/meta/0005_snapshot.json`
- `apps/api/integration/engine-browser.ts`
- `apps/api/integration/engine-fixture.ts`
- `apps/api/integration/engine-load.ts`
- `apps/api/integration/engine.integration.ts`
- `apps/api/src/modules/engine/engine.routes.ts`
- `apps/api/src/modules/engine/engine.service.ts`
- `apps/api/test/engine.test.ts`
- `apps/web/src/lib/engine-pending.ts`
- `apps/web/src/lib/secure-uuid.ts`
- `apps/web/src/pages/engine-page.tsx`
- `docs/PHASE-5-STATUS.md`
- `packages/shared/src/engine.ts`

## Git finalization review — 8 Desember 2026

Dua perbaikan terfokus pada final review:

1. Mutation/client/violation UUID frontend menggunakan `secureUuid`: native `crypto.randomUUID` bila tersedia, fallback UUID v4 dari `crypto.getRandomValues` bila HTTP non-loopback tidak menyediakan randomUUID. Tidak memakai Math.random. Browser tanpa secure random ditolak dengan error; tidak menurunkan kualitas RNG.
2. Bila deadline terlewati di tengah batch, transaksi jawaban rollback seluruhnya. Error path memfinalisasi attempt dalam transaksi terpisah (exam SHARE → attempt UPDATE → boundary PostgreSQL) sebelum rejection DEADLINE_REACHED diteruskan. Tidak bergantung pada request resume berikutnya/worker. Jalur save normal tetap tanpa savepoint atau advisory lock global. Bila persistence finalisasi sendiri gagal, API gagal, worker tetap dapat memulihkan; tidak mengklaim finalisasi berhasil pada database failure.

Limiter review: login username 10/15 menit, login IP configurable default 600/15 menit, session anonim 600/15 menit. Penghitungan login dilakukan sebelum transaksi login yang dapat gagal, sehingga kegagalan password tidak me-rollback counter. Token salah dicatat dengan return failure dari transaksi yang committed (lima/actor/exam/lima menit; Retry-After 300). Scrypt N=131072, r=8, p=1, output 64 byte; concurrency dua, queue 20. AUTH_BUSY Retry-After 2; frontend login retry maksimal tiga kali dengan jitter, tidak retry 429 otomatis. `trustProxy:false`; tidak percaya X-Forwarded-For client.

| Critical acceptance | Bukti existing/terfokus |
|---|---|
| Concurrent start dan stable order | Engine integration concurrent starts; browser refresh; load start/restart-resume |
| Mutation dedup / payload berbeda / stale | Engine integration persistent retry dan concurrent same revision; browser lost response dan dua tab |
| Recovery refresh/login/offline / account isolation | Engine browser recovery dan A→B→A, load actual process restart |
| Deadline dan atomic rollback | Engine integration lock wait deadline; tambahan deadline mid-batch rejection dengan direct DB assertion sebelum resume |
| Save vs submit/cancel/revocation | Engine integration race groups, committed receipt/answer assertions |
| Lock/unlock dan expiry | Engine integration policies/authorized unlock/manual vs sweep; browser actual visibility dan operator UI |
| Cross-user / cross-exam / secret projection | Engine integration unauthorized access/strict payload; recursive key and secret-marker assertions; browser safe projection |
| Shared-IP auth180 dan integrity | Real HTTP load180, direct final value/revision/mutation/receipt assertions |
| HTTP non-loopback | `ENGINE_BROWSER_LAN=1 npm run test:exam-engine-browser`; asserts isSecureContext=false dan randomUUID unavailable sebelum menjalankan seluruh 17 alur |

Mode HTTP non-loopback ditujukan untuk memverifikasi browser API dan origin; bukan pengujian jaringan LAN sekolah. Hasil aktual mode ini dicatat di bawah. HTTPS tetap direkomendasikan untuk melindungi password, session, token, soal dan jawaban. Windows/Edge aktual/perangkat fisik tetap NOT RUN. Grading tidak diimplementasikan.


Cloud menolak navigasi browser ke IPv4 non-loopback dengan HTTP 403 `Domain forbidden`, sebelum form login. Pengujian HTTP LAN aktual di Cloud karena itu **NOT VERIFIED**, bukan PASS. Fallback diuji ulang pada origin loopback dengan native randomUUID sengaja dinonaktifkan (`ENGINE_BROWSER_UUID_FALLBACK=1`), tetap memakai getRandomValues aktual dan seluruh alur browser. Mode ini tidak diklaim sebagai bukti secure-context non-loopback. Tidak mengubah network policy/firewall untuk melewati penolakan tersebut.


### Hasil akhir final review

**READY TO MERGE** dari review source dan pengujian Cloud. Dua perbaikan terfokus sudah diverifikasi; tidak ada critical issue tersisa. Windows/Edge/perangkat fisik dan HTTP LAN sekolah tetap memerlukan pengujian lokal.

- Engine PostgreSQL: **21/21 skenario** (22 Node tests termasuk parent), termasuk rollback batch dan committed expiry sebelum rejection.
- Chromium fallback UUID: **17/17 PASS**, native randomUUID dinonaktifkan; tidak ada uncaught JS error. HTTP non-loopback aktual: **NOT VERIFIED**, navigasi Cloud ditolak HTTP 403 Domain forbidden sebelum login.
- Unit/safety **60/60 PASS**; typecheck dan production build **PASS**. Database isolation suite **PASS** saat dijalankan sendiri. Pemeriksaan akhir pada target testing yang diverifikasi: **0 schema fixture tersisa**. `git diff --check` **PASS**.
- Regresi historis yang sudah lulus tetap relevan: auth/backend dan kontrak FASE 0–4 tidak diubah oleh dua perbaikan final review. Tidak mengulang seluruh suite historis.
- Review migration/snapshot/journal konsisten; migration/snapshot 0000–0004 dan lockfile utuh; tidak ada perubahan published snapshot content. Scope seluruh file diperiksa, termasuk untracked; .env, kredensial, dump, storage dan raw artifact tidak masuk daftar commit.

Benchmark diulang karena error path persistence berubah. Hasil setelah perbaikan (bukan mengganti/menghapus bukti run implementasi awal):

180/180 akun, 40 soal/lima tipe/empat gambar. Login **18.972 detik**; sustained **304.235 detik**; **8,862 HTTP requests**, **26.95 request/detik**. **7,020 acknowledged mutations** cocok dengan PostgreSQL; **180 receipt unik** (170 MANUAL + 10 DEADLINE). Tidak ada duplicate attempt/receipt, kehilangan acknowledged answer, silent overwrite atau cross-exam response. Late mutation tidak diterima. API process restart/resume seluruh peserta lulus.

| Operasi | p50 ms | p95 ms | p99 ms |
|---|---:|---:|---:|
| Login | 1228.18 | 1450.68 | 1595.16 |
| Autosave sustained | 4.54 | 8.56 | 16.72 |
| Autosave burst | 153.67 | 236.35 | 241.10 |
| Submit | 128.37 | 202.46 | 206.50 |

HTTP 200: 8.850; 409: 12 probe stale yang disengaja. Unexpected error **0%**, timeout **0**, raw HTTP error **0,1354%**. Retry terencana 282 (222 save + 60 submit). Semua benchmark MVP lulus. Artefak sanitized: `.cache/verification/2026-12-08T05-12-05-642Z-7c1438e50156120f/load-metrics.json` dan report.json pada direktori yang sama (PASS, 10/10, sourceStable true); tidak masuk Git. Ringkasan ini mempertahankan bukti setelah Cloud berakhir.

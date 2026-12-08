# FASE 7 — Exam Monitoring & Proctor Control Center

Approved baseline `64ede8b818ebfb4392cc67a0d58fbef085b88a9e`, branch `feature/phase-7-exam-monitoring`. Cloud Linux, disposable PostgreSQL dengan safety guard existing, Chromium. Commit/push/PR diizinkan melalui permintaan finalisasi Git. Tidak ada merge, migration operasional atau redesign FASE 8.

## Scope dan authorization

Route `/monitoring` serta `/monitoring/:unitId/:examId` berada di shared AccountLayout untuk SUPER_ADMIN/ADMIN_UNIT/TEACHER. Unit selector memakai auth.units/selectedUnitId dan existing select-unit, tidak memberi privilege tambahan. Teacher harus owner dan assignment aktif pada year/semester/subject serta semua target classes; account/session/membership/unit tetap diverifikasi tiap request. Revocation mencabut old URL. STUDENT hanya heartbeat attempt sendiri, bukan management/list/history/export/unlock.

Monitoring read menggunakan transaksi REPEATABLE READ READ ONLY agar status, progress dan metadata coherent dari snapshot committed. Tidak memanggil Engine.boundary/sweep atau membuat worker baru. Data access hanya proyeksi metadata, nama/NIS/kelas participant snapshot, aggregate progress/activity, status grading/finalization/release tanpa nilai. Tidak mengirim raw response, grading keys, rubric/explanation, token/hash, password/session, receipt atau image binary.

## Status, progress dan waktu

NOT_STARTED, IN_PROGRESS, LOCKED, SUBMITTED dan CANCELLED mutually exclusive, sum sesuai participant count. Not-started setelah ends_at ditampilkan Belum mengikuti, tidak otomatis absent/nilai nol sebelum waktu berakhir. Activity late dan flags perhatian adalah subset/indikator tambahan, bukan peserta baru. Draft tidak diklaim berlangsung.

Progress SQL membandingkan JSONB value bukan null, empty string atau empty array; whitespace-only string terhitung terisi persis Engine.hasResponse/receipt. Doubtful menghitung flag tersendiri, termasuk jawaban kosong. Tidak memakai row count sebagai answered. Total soal COUNT snapshot IDs tanpa memuat question content atau binary.

Server_now dari PostgreSQL; remaining_seconds dihitung dari deadline persisten saat snapshot. UI menamai Sisa saat snapshot, bukan clock yang memperpanjang waktu. Expired active/locked tetap status asli dengan pending_finalization; baru SUBMITTED bila state server committed. Cancelled/archived exam dengan active record menunggu worker existing. Read paths tidak memutasi lifecycle.

## Heartbeat dan activity

Existing response.updated_at tidak cukup untuk siswa yang membaca tanpa menulis. Migration `0007_happy_frightful_four.sql` menambah exam_activity(attempt_id PK/FK, last_seen_at). Tidak mengubah tabel historis/grade, tidak menyalin attempt/answer, tanpa trigger atau index tambahan spekulatif.

Heartbeat di student EnginePage saat IN_PROGRESS/LOCKED, sekitar24–26 detik dengan jitter, initial0–2 detik. Endpoint strict empty object, CSRF/Origin dan session identity; unit/exam/participant/attempt/deadline diverifikasi. Lock order prefix Engine (exam/user/unit/membership/session/participant SHARE), lalu attempt SHARE, activity upsert throttled15 detik. Tidak memakai attempt UPDATE atau global advisory. Tidak memodifikasi answer/revision/deadline/order/receipt/submission; terminal/expired accepted=false, tidak dihidupkan ulang atau difinalisasi. Status server setelah boundary check menentukan accepted.

Signal last_activity = greatest heartbeat received, persisted answer update, started_at; server timestamps saja. RECENT ≤90 detik, LATE >90, NONE tanpa signal, NOT_APPLICABLE terminal. Signal persisten melewati restart tetapi tidak membuktikan device online/offline absolut. Background throttling, sleep atau network failure dapat menunda signal; tidak menimbulkan violation/penalty. Hook berhenti terminal/logout/unmount, request timeout10 detik dan abort on cleanup. Failure heartbeat tidak mengubah UI save acknowledgement atau memanggil violation.

## Polling dan UI

Satu snapshot request per pengawas, sekitar10 detik+jitter setelah request sebelumnya selesai. Tidak overlap, manual refresh tersedia, pause saat hidden, timeout15 detik. Failure mempertahankan snapshot sebelumnya dengan stale warning; retry20/40 detik setelah kegagalan pertama/kedua; pada tiga consecutive failures berhenti, lalu manual retry. Scope/user berubah: controller abort, generation key menolak late response; data scope lama tidak dirender pada key baru.

List filter unit/tahun/semester/mapel/kelas/status/tanggal WIB; prioritas current/upcoming. Detail summary, attention unik, participant cards responsif, nama/NIS/class/status/late filters dan sorting name/class/progress/activity/deadline/violation. Flags LOCKED, LATE_ACTIVITY, NOT_STARTED, DEADLINE_NEAR≤120s, PENDING_FINALIZATION tanpa penalty. Server timestamp belum tersedia tidak diganti jam browser yang diklaim server.

## Histori, unlock dan export

Histori hanya event existing VISIBILITY_HIDDEN/FULLSCREEN_EXIT/UNLOCK, maksimal100 per halaman dengan cursor timestamp microsecond+UUID (tidak kehilangan ties). UI membedakan event tampilan/fullscreen, peringatan dan state lock saat ini, serta operator unlock. Tidak mengarang event historis LOCK yang memang tidak disimpan Engine. Visibility/fullscreen bukan bukti pasti kecurangan.

Unlock memakai endpoint/service FASE 5 existing, reason+confirmation, status diperbarui hanya setelah acknowledgement dan refresh. Tetap mempertahankan deadline/answers/order/total violation dan audit, cycle sesuai policy; duplicate concurrent unlock hanya satu perubahan. Tidak ada bulk unlock, reset, force submit, edit answer/key/deadline/grade, start atas nama siswa atau pembukaan terminal.

Attendance ExcelJS: Keikutsertaan + Informasi; NIS/name/class literal string, leading zero, numeric counts, status/times/reason, tanpa answers/keys/grade/password/token/hash/session. Filename UUID, no-store, audit event, bytes on-demand bukan public file. Export nilai FASE 6 tidak diduplikasi.

## Query dan kapasitas

Snapshot memakai bounded round trips untuk auth/metadata dan satu scoped aggregate responses + joins participants/attempt/activity/result. Tidak ada per-participant N+1, snapshot content/images atau query satu bank penuh. PK existing participant/attempt/response/activity dipakai; pool tetap10. Query plan aggregate diukur pada load sebelum mempertimbangkan index; tidak menaikkan pool atau menambah infrastructure.

Combined benchmark dijalankan ≥300 detik dengan180 siswa,40 soal,5 pengawas,heartbeat dan autosave. Mencakup full sustained Engine scenario, restart, history/unlock, concurrent submit, expiry dan final integrity. Hasil aktual tercatat di bawah. Target monitor/autosave p95≤1000 ms, submit p95≤3000 ms, nol unexpected error/timeout/ack loss/duplicate/deadline change akibat monitoring. Cloud bukan SLA atau kapasitas Windows/LAN.

## Kontrak FASE 8

Komponen baru MonitoringPage dan hooks useMonitoring/useAttemptHeartbeat, schemas shared monitoring, API /api/monitoring. Route siap unified navigation existing. FASE 8 dapat menyatukan role dashboards, icons/submenu, unit selector/onboarding, typography/accessibility, loading/error/stale/empty, responsive card/table dan real stats; hapus label fase pembangunan dari produk serta optimasi chunk size. FASE 7 tidak melakukan redesign global atau menambah surveillance.

## Batas verifikasi

Windows, Edge aktual, physical LAN/Wi-Fi, smartphone/Chromebook nyata NOT RUN. Viewport simulation bukan native device test. Activity bukan diagnosis jaringan; visible/fullscreen events bukan bukti pasti kecurangan. Timer monitoring menunjukkan waktu snapshot; expiry dan keputusan submission tetap otoritas Engine.


## Hasil verifikasi akhir — 8 Desember 2026

**READY FOR FASE 7 REVIEW.** Functional dan Cloud capacity PASS; Windows/Edge/physical LAN tetap NOT RUN. Tidak ada critical issue tersisa. Pada saat functional acceptance belum ada commit/push; integrasi Git kemudian diizinkan melalui permintaan finalisasi. Tidak ada merge atau implementasi FASE 8. Read endpoints tidak memutasi attempt/response/snapshot/receipt/grade; heartbeat hanya activity row. Backend Engine/Grading/auth hot paths tidak diubah; frontend EnginePage hanya menambahkan heartbeat hook. Karena ada workload activity baru, full sustained180 dengan monitoring telah diulang, bukan hanya endpoint idle.

| Suite | Hasil |
|---|---:|
| Unit/safety | 70/70 (67 historis + 3 monitoring groups) |
| Monitoring PostgreSQL | 13/13 kelompok, 14 Node tests termasuk parent |
| Monitoring Chromium | 17/17 checks |
| Combined monitoring+Engine capacity | 14/14 groups PASS, sourceStable true |
| Engine / Grading / Exam PostgreSQL | 21/21, 22/22, 24/24 skenario |
| Authentication / Academic / Question PostgreSQL | 32/32, 21/21, 25/25 skenario |
| Engine / Grading / Exam browser | 17/17, 19/19, 16/16 |
| Authentication / system browser | 16/16 production, 7/7 |
| Isolation database | PASS; dijalankan sendiri setelah runner fixture lain selesai |
| Typecheck / production build / git diff --check | PASS |

Integration coverage: actual legacy FASE 6 active/submitted attempts, responses, receipts, result dan grade sebelum migration0007; snapshot preserved; role/unit/owner/assignment/membership and student rejection; five-type/clear/whitespace/doubtful progress; mutually exclusive counts; read-only pending expiry; heartbeat own identity/CSRF/server time/throttle/restart/lateness/no penalty/terminal safety; history microsecond+UUID pagination ties; existing concurrent unlock and audit with deadline/order/answer preservation; literal Excel/leading zero/no-store; global advisory lock tidak memblokir read/heartbeat dan existing worker/idempotent submission tetap berfungsi.

Browser coverage: actual data/persistence via Engine, live polling, loading/empty/error/stale recovery, delayed response without overlap, hidden pause, exam/unit scope switch with late-response discard, search/filter/sort, actual lock/history/unlock, submission status, attendance workbook, student heartbeat/failure/no penalty, denial, 390/768/1440 viewport dan nol uncaught JS error. Controlled response failures/visibility dipakai untuk UI behavior, bukan bukti persistence. Windows/native browser/device tidak diklaim PASS.

### Combined benchmark aktual

180 distinct student accounts,40 mixed questions/four private images,5 distinct authorized operator sessions. Real HTTP API production dan disposable PostgreSQL. Mencakup concurrent start, burst/sustained saves+jitter, duplicate retry, stale probes,heartbeat,polling,filtering,violation history,concurrent existing unlock,actual API process restart/resume,expiry10 locked attempts dan submission burst sambil monitoring. Observer/heartbeat loops dikoordinasikan pause hanya selama controlled process restart; browser failure/retry diuji terpisah. Bukan pengukuran jaringan/perangkat sekolah.

- Login180 selesai **19.45 detik**; sustained **304.32 detik** (39 waves).
- **149 monitoring snapshots**, **2160 heartbeats**, **11,188 HTTP requests**; rata-rata **33.74 requests/detik** termasuk login/idle.
- **7,020 acknowledged mutations** cocok value/revision/doubtful di DB. **180 terminal attempts/180 unique receipts**, 170 MANUAL +10 DEADLINE. Nol duplicate attempt/receipt, ack loss, cross-exam response atau stale overwrite.
- Unexpected errors **0**, timeouts **0**. HTTP200=11176, HTTP409=12 (12 intentional stale probes); raw HTTP error **0.1073%**, unexpected error **0%**. Planned retries282 (222 save +60 submit).
- Final monitor counts/progress/doubtful cocok direct DB; snapshots tetap, monitoring tidak menulis grade atau receipt. Deadlines/order diverifikasi tetap selama resume/restart dan unlock. Sepuluh expired deadlines disetel hanya sebagai controlled fixture untuk menguji worker, bukan perubahan monitoring.

| Operasi HTTP | Count | p50 ms | p95 ms | p99 ms |
|---|---:|---:|---:|---:|
| Monitoring snapshot | 149 | 10.60 | 27.66 | 230.65 |
| Autosave sustained | 6840 | 4.66 | 9.00 | 20.75 |
| Autosave burst | 180 | 191.08 | 305.44 | 318.23 |
| Heartbeat | 2160 | 19.70 | 35.48 | 46.79 |
| Submit | 180 | 220.91 | 294.07 | 299.53 |

Semua benchmark MVP tercapai. Relevant aggregate EXPLAIN ANALYZE: root Aggregate, 180 attempt groups, execution **2.121 ms**, shared hits 120 pada 7020 persisted responses (7200 possible answer slots). Tidak ada alasan terukur untuk index/pool tambahan. Pool max10; observed connections11 termasuk fixture/measurement, active sampled1 di antara waves, bukan peak histogram atau klaim pool tanpa antrean.

Resource cgroup sampled mencakup API+generator/fixture: quota4 CPU, peak observed memory **1.399 GiB**, average CPU **0.320 core**. Generator event-loop p95 20.61 ms; API event-loop lag NOT MEASURED. Cloud metrics bukan SLA atau Windows/LAN proof.

Artefak sanitized: `.cache/verification/2026-12-08T10-29-52-652Z-9d9b5956e804ff70/monitoring-metrics.json` serta report.json di direktori sama (14/14 PASS). Ringkasan angka di dokumen ini mempertahankan bukti setelah workspace berakhir; raw artifacts tetap di-ignore dan tidak masuk Git. Pemeriksaan target disposable verified terakhir: **0 schema fixture tersisa**.

### Perbaikan dalam scope

- Menyeragamkan timestamps monitoring/heartbeat ke ISO UTC seperti Engine tanpa mengubah instant/deadline; cursor event mempertahankan microsecond precision agar pagination tidak kehilangan ties.
- Guard scope participant detail dan empty state untuk filter list tanpa hasil.
- Locator browser FASE 4 yang ambigu karena judul sama pada jadwal dan hasil siswa dibatasi ke section Jadwal Ujian Saya; seluruh assertion kerahasiaan/access dipertahankan. Tidak ada perubahan spekulatif pada business logic FASE 0–6.
- Warning chunk >500kB tidak menghambat build, dicatat sebagai optimasi FASE 8.

## Daftar perubahan

27 file termasuk seluruh file baru; dependency dan lockfile tidak berubah.

- `apps/api/drizzle/meta/_journal.json`
- `apps/api/integration/exams-browser.ts`
- `apps/api/src/app.ts`
- `apps/api/src/db/schema.ts`
- `apps/api/src/modules/auth/auth.routes.ts`
- `apps/web/src/components/auth-layout.tsx`
- `apps/web/src/main.tsx`
- `apps/web/src/pages/engine-page.tsx`
- `apps/web/src/styles.css`
- `docs/API.md`
- `docs/SRS.md`
- `docs/TESTING.md`
- `package.json`
- `packages/shared/src/index.ts`
- `apps/api/drizzle/0007_happy_frightful_four.sql`
- `apps/api/drizzle/meta/0007_snapshot.json`
- `apps/api/integration/monitoring-browser.ts`
- `apps/api/integration/monitoring-load.ts`
- `apps/api/integration/monitoring.integration.ts`
- `apps/api/src/modules/monitoring/monitoring.excel.ts`
- `apps/api/src/modules/monitoring/monitoring.routes.ts`
- `apps/api/src/modules/monitoring/monitoring.service.ts`
- `apps/api/test/monitoring.test.ts`
- `apps/web/src/hooks/use-monitoring.ts`
- `apps/web/src/pages/monitoring-page.tsx`
- `docs/PHASE-7-STATUS.md`
- `packages/shared/src/monitoring.ts`

Final UI scope verification: filters tahun/semester/mapel/status/tanggal direset ketika unit/exam berganti agar ID dari unit lama tidak menyembunyikan ujian unit tujuan. Browser final **17/17 PASS** termasuk unit tujuan dengan exam aktual dan empty state teacher tanpa exam berwenang; report `.cache/verification/2026-12-08T10-42-36-633Z-6cccb82c2d4a64b6/report.json` PASS, sourceStable true. Typecheck/build setelah perubahan UI PASS. Tidak ada perubahan backend atau heartbeat setelah combined benchmark, sehingga benchmark tetap relevan. Pemeriksaan cleanup final kembali menunjukkan nol schema fixture tersisa.


## Final implementation review dan integrasi Git

Final review terhadap seluruh 27 file, termasuk file baru, tidak menemukan critical issue. Migration 0007 aditif: satu activity row per attempt melalui primary key/FK; tidak menyimpan ulang exam/user identity yang dapat berbeda dari attempt. Schema/snapshot/journal konsisten; migration 0000–0006, lockfile, backend Engine/Grading dan Auth Service tetap utuh. Tidak ada dependency baru, data operasional, credential atau raw testing artifacts yang disertakan.

Authorization fresh-session/unit/ownership/active assignments berlaku pada list, snapshot, history, export dan existing unlock; heartbeat hanya attempt sendiri. Response projection eksplisit dan no-store, tanpa jawaban, kunci, rubrik, explanation, token/hash atau nilai. Count/progress bersumber participant snapshot dan persisted responses; read-only tidak memfinalisasi expiry. History memakai cursor microsecond+UUID; unlock tetap endpoint lama dengan reason/audit dan tidak mengubah answer/order/deadline.

Heartbeat memakai server clock, throttle atomik 15 detik dan urutan lock Engine SHARE lalu attempt SHARE lalu activity row; tidak memakai global advisory atau mengubah answer revision/terminal state. Polling tidak overlap, pause hidden, retry bounded, mempertahankan stale snapshot dan menolak respons scope lama. Excel literal values, NIS teks, no-store dan audit tetap berlaku. Query set-based dan pool bounded; bukti combined capacity tetap relevan karena tidak ada perubahan runtime pada finalisasi ini.

Finalisasi hanya memperbarui dokumentasi. Suite dan benchmark tidak diulang; source runtime dibandingkan dengan manifest browser final dan backend benchmark yang telah PASS. git diff --check dijalankan kembali sebelum commit. PR diarahkan ke main tanpa force push atau merge.

### Handoff UX FASE 8

- Route web `/monitoring` dan `/monitoring/:unitId/:examId`, API `/api/monitoring`; komponen `MonitoringPage`, shared `AccountLayout`, `useMonitoring`, `useAttemptHeartbeat` dan shared monitoring contracts mempertahankan authorization backend sebagai boundary.
- Navigation existing menambahkan Pengawasan. Responsive cards dan panel histori sudah diuji pada 390/768/1440 px; lifecycle polling dan loading/error/empty/stale dijelaskan di atas.
- Operator Windows mengonfirmasi bahwa unit perlu dipilih melalui halaman **Unit Pendidikan** sebelum membuka **Bank Soal**, **Ujian**, atau **Hasil Ujian**. Catat penemuan/discoverability unit aktif dan direct-entry flow sebagai perbaikan UX FASE 8; konfirmasi workflow ini bukan klaim Windows/Edge/LAN testing PASS.
- Kontrol native, labels dan status teks tersedia. Audit screen reader menyeluruh, focus trap/return-focus pada panel dialog serta konsistensi keyboard navigation belum diverifikasi lengkap; menjadi pekerjaan aksesibilitas FASE 8.
- Warning chunk >500 kB tetap non-blocker karena production build berhasil. Evaluasi lazy loading/code splitting pada FASE 8 tanpa mengubah stack atau authorization.

Tidak ada implementasi FASE 8 dalam finalisasi ini. Windows, Microsoft Edge aktual dan physical LAN tetap NOT RUN; tidak ada blocker critical untuk integrasi Cloud.


## Security hotfix PR #8 — authorization denial

GitHub review menemukan bahwa HTTP 401/403 sebelumnya memakai generic stale-data handling; participant detail/history juga disimpan terpisah dari polling. Hotfix membersihkan record/list/snapshot, selected participant, detail/history dan pesan tindakan pada denial. Polling dihentikan, seluruh request monitoring terkait dibatalkan, serta generation guard menolak respons yang terlambat, termasuk setelah parsing body. HTTP 401 juga refresh auth; session tidak sah diarahkan oleh AuthGate existing ke login.

Satu boundary berlaku untuk list, snapshot, participant detail, history pagination, export dan existing unlock. Boundary mencakup account ID, session CSRF identity, unit dan exam. Logout langsung menginvalidasi boundary, bukan menunggu server selesai. Data scope lama tidak dirender; tombol export/unlock tidak tersedia setelah denial. Pemulihan memerlukan request monitoring baru yang berhasil diotorisasi; successful auth refresh saja tidak memulihkan cached participant data.

Network failure, timeout dan 5xx tetap mempertahankan data sah terakhir dengan stale warning dan bounded retry existing. Setelah denial, kegagalan retry tidak dapat mengembalikan record yang sudah dihapus. Pemulihan akses tidak mereset polling effect atau menghapus snapshot baru yang valid.

Verifikasi aktual Cloud Linux/Chromium:

- Monitoring browser **25/25 PASS**: 17 checks existing + 8 security groups. Mencakup 403 setelah load, detail terbuka/tertunda, semua management request/action, polling berhenti, failed recovery, successful recovery, actual membership revocation, 401 dengan auth refresh sah maupun session invalid/login redirect, logout/account yang berbeda pada unit/exam sama, serta unit/exam scope changes. Existing 503 stale-data assertion tetap PASS. Nol uncaught JavaScript error.
- Monitoring integration **13/13 groups PASS** (14 Node tests termasuk parent). Revocation assertions diperkuat: membership nonaktif menghasilkan 403 pada list/snapshot/detail/pagination/export/unlock; membership dipulihkan memungkinkan request baru berhasil.
- Typecheck, production build dan git diff --check **PASS**. Warning chunk tetap pekerjaan optimasi FASE 8.
- Fixture cleanup: **0 schema fixture tersisa** pada PostgreSQL disposable terverifikasi.
- Backend runtime, schema, migration, lockfile dan heartbeat tetap identik dengan reviewed HEAD. Benchmark 180 peserta tidak diulang; tidak ada perubahan hot path.

Artefak lokal yang di-ignore: `.cache/verification/2026-12-08T11-39-56-990Z-dbc52b1251fc1607/report.json` (browser) dan `.cache/verification/2026-12-08T11-37-41-647Z-b843bb2abab9fbea/report.json` (integration), keduanya PASS/sourceStable true. Ringkasan sanitized ini dipertahankan di Git tanpa raw artifacts atau credential. Verdict setelah security regression: **READY TO MERGE**, tanpa merge, migration operasional atau FASE 8. Windows/Edge aktual/physical LAN tetap NOT RUN.

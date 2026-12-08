# FASE 9 — Final Exam Readiness

Baseline `ee607ec1b2659a9ae9f442ea29ddece32f6a2497`, branch `feature/phase-9-final-readiness`. Lean Sprint: satu simulasi kapasitas gabungan dengan acceptance integritas/recovery/backup, perbaikan dependency terarah, lalu dokumen operasional/GO-NO-GO. Tidak ada fitur ujian baru atau migration baru. Commit/push/PR kemudian diizinkan melalui permintaan finalisasi Git; merge dan release V1.0 tetap ditahan.

## Perubahan

- Runner `test:readiness` memakai runner 180 siswa/lima pengawas existing dengan mode final-readiness: rotasi token saat 170 attempt aktif bersamaan dengan start baru, 180 start, 40 soal/lima tipe/empat gambar, sustained >=300 detik, autosave burst+jitter/retry/stale, monitor10s/heartbeat25s, actual API restart, sepuluh koneksi sengaja gagal dan replay mutation ID yang sama, deadline worker10, 180 submission/receipt, auto/manual grading, re-run, finalize/release, Excel dan pg_dump/pg_restore.
- Helper grading membandingkan skor fixture independen (seluruh jawaban nonkosong yang dihasilkan benar; esai mendapat bobot penuh setelah koreksi manual), memeriksa 180 result/7200 grade tanpa duplicate dan terminal records/snapshots tidak berubah.
- Restore helper memakai safety guard existing, hanya schema fixture milik run, dan memverifikasi container/IP target allowlist bila menggunakan client PostgreSQL dalam Docker. Semua 31 tabel dibandingkan row count+SHA256 sebelum/sesudah. File dump private dihapus setelah tes. API direstart dan receipt/nilai siswa terpulihkan. Ini bukan latihan full DB/globals Windows.
- Dependency ExcelJS tetap 4.4.0, override unzipper 0.12.5 dan uuid 11.1.1; direct stack tidak diganti. npm ci/typecheck/build dan import/export regression digunakan untuk kompatibilitas.
- `TRUST_PROXY_LOOPBACK` default false; opt-in hanya valid pada HOST loopback dengan HTTPS/Secure cookie. Proxy identity hanya dari peer loopback, tanpa trust-all. Tidak mengubah firewall/DNS/PG operasional. Contoh Caddy/online env dan test deployment/TLS disediakan.
- Memperbaiki fixture token concurrency yang memilih MULTIPLE_RESPONSE lalu mengirim scalar ketika shuffle. Engine sudah benar menolak input tersebut; fixture kini memilih single-choice/true-false. Harness TLS menangani logout204 tanpa JSON body. Tidak ada critical bug runtime yang ditemukan pada sprint ini.

## Pengujian terarah

- Unit/safety 73/73 (termasuk 3 deployment config/forwarding tests).
- TLS loopback nyata 1/1: Secure/HttpOnly, login/logout, Origin/CSRF invalid403, forwarding spoof denied.
- Academic21, Question25, Grading22 kelompok integrasi PASS (masing-masing +parent Node test); token rotation/migration regression2/2 PASS.
- Engine Chromium17/17 (IndexedDB pending/reconnect/device/account isolation) dan FASE8 E2E10/10 PASS setelah dependency update.
- npm ci, typecheck, production build PASS. Tidak mengulang suite yang tidak terdampak. Remaining safety/cleanup/diff serta metrik final dicatat setelah run selesai.

## Advisory dan kesiapan lokal

Production audit sesudah perbaikan: 0 HIGH/CRITICAL, 5 MODERATE propagated dari satu advisory glob yang tidak dipakai pada jalur filesystem aplikasi. Lihat DEPENDENCY-ADVISORIES.md; tidak mengklaim audit bersih total. Tidak memaksa major glob karena API berbeda.

Dokumen operasional terpisah: OPERATIONS.md, BACKUP-RESTORE.md, ONLINE-DEPLOYMENT.md, RELEASE-CHECKLIST.md. Gate Windows/Edge/perangkat nyata/physical LAN/Wi-Fi, full database restore, certificate trust/renewal, autostart/UPS, firewall IPv4/IPv6 dan privilege runtime termasuk PUBLIC tetap wajib lokal. Cloud loopback bukan pengganti bukti tersebut. Production NO-GO sampai gate lokal dan approval terpisah selesai.


## Simulasi aktual 180 siswa + lima pengawas

**18/18 kelompok PASS, sourceStable true.** Cloud Linux, Node 24, PostgreSQL disposable, production Fastify via HTTP loopback; bukan simulasi Wi-Fi/perangkat sekolah. Lima operator berbeda (SUPER_ADMIN/SUPER_ADMIN/ADMIN_UNIT/ADMIN_UNIT/TEACHER) melakukan polling; 180 akun siswa aktual melakukan HTTP login dan attempt terpisah. Browser recovery diuji terpisah dengan Chromium.

- Login180: **19.86 detik**; sustained **304.32 detik**. 149 monitoring snapshots, 2160 heartbeat.
- **7,030 acknowledged mutations** cocok langsung dengan DB; 7,020 persisted response rows, 7.200 kemungkinan slot soal. Mutation count dapat lebih besar dari row count karena update jawaban/replay.
- **180 unique receipts**, 170 MANUAL +10 DEADLINE. Tidak ada duplicate attempt/result/grade/receipt, acknowledged answer loss atau stale overwrite.
- Unexpected error **0**, timeout **0**. Sepuluh connection refusals disengaja saat proses API berhenti dicatat terpisah sebagai planned network failures; bukan disembunyikan sebagai nol gangguan. Probes token lama/stale menghasilkan expected403/409.

| Operasi | p95 ms |
|---|---:|
| Monitoring snapshot | 23.22 |
| Autosave sustained | 12.71 |
| Autosave burst | 282.71 |
| Heartbeat | 36.64 |
| Submit | 220.15 |

Grading: **180 result /7.200 question grades**, 1,267 esai dinilai manual, re-run idempotent, 180 finalized dan released eksplisit. Known score errors **0**; terminal responses/receipts/snapshots tetap. Automatic grading **1.378 detik**, re-run **0.006 detik**, export180 **0.061 detik**. Target MVP30s/5s tercapai, bukan SLA.

Backup custom archive **1,772,468 byte**, backup **0.210s**, restore **0.414s**. Semua **31 tabel** count+SHA256 identik, termasuk4 published image rows, 7.030 dedup mutations, 7.020 responses, 180 receipt/result dan7.200 grades. Dump dihapus setelah tes. API pasca-restore memverifikasi session/receipt serta hasil released siswa. Angka ini schema fixture, bukan RTO full database Windows.

Resource cgroup mencakup API+generator/fixture: quota4 CPU, peak observed **1.84 GiB**, average **0.387 core**. API event-loop lag tidak diukur; generator event-loop bukan bukti API lag.

Bukti sanitized lokal: `.cache/verification/2026-12-08T15-50-26-258Z-9eb66e725f7a1566/report.json` dan `readiness-metrics.json`. Raw artifacts di-ignore; angka penting dipertahankan di dokumen ini. Tidak ada perubahan source selama run, tidak ada benchmark berat lain dijalankan bersamaan. Observer loops dipause saat controlled API restart agar gangguan terencana terpisah dari unexpected failure. Browser queue/reconnect/IndexedDB diuji melalui suite17 checks, bukan diklaim oleh generator HTTP in-memory saja.

Isolation final PASS dijalankan sendiri setelah workload lain selesai. Kriteria Cloud tercapai: **READY FOR FINAL REVIEW**. Gate lokal tetap NOT RUN dan belum mengizinkan release V1.0/production GO. Tidak ada commit, push, merge, migration operasional atau deployment online yang dijalankan.

Final cleanup guard: **0 schema fixture tersisa**. git diff --check PASS. Total **23 file** berubah/baru, belum di-stage/commit. Source runtime tetap cocok dengan bukti capacity PASS setelah penulisan dokumentasi.

## Daftar file perubahan

- `apps/api/integration/https.integration.ts`
- `apps/api/integration/readiness-load.ts`
- `apps/api/integration/support/readiness-backup.ts`
- `apps/api/integration/support/readiness-grading.ts`
- `apps/api/test/deployment.test.ts`
- `deploy/Caddyfile.example`
- `deploy/online.env.example`
- `docs/BACKUP-RESTORE.md`
- `docs/DEPENDENCY-ADVISORIES.md`
- `docs/ONLINE-DEPLOYMENT.md`
- `docs/OPERATIONS.md`
- `docs/PHASE-9-STATUS.md`
- `docs/RELEASE-CHECKLIST.md`
- `apps/api/integration/monitoring-load.ts`
- `apps/api/integration/phase8.integration.ts`
- `apps/api/src/app.ts`
- `apps/api/src/config/env.ts`
- `docs/DATABASE.md`
- `docs/DEPLOYMENT.md`
- `docs/SRS.md`
- `docs/TESTING.md`
- `package-lock.json`
- `package.json`


## Finalisasi Git setelah refinement UI

Pengguna mengizinkan finalisasi FASE9 beserta refinement UI pada branch existing. Total35 file perubahan/baru ditinjau, termasuk file untracked. Source backend/dependency masih cocok dengan bukti readiness18/18; source web cocok dengan visual acceptance terakhir8/8 dan regresi terkait116 checks. Tidak ada perubahan source fungsional saat finalisasi, sehingga benchmark/suite tidak diulang; diff check kembali PASS.

Advisory produksi tetap 0 HIGH/CRITICAL dan5 laporan MODERATE dari satu advisory glob; relevansi/mitigasi/trigger peninjauan dicatat pada DEPENDENCY-ADVISORIES.md. Semua gate lokal pada RELEASE-CHECKLIST.md tetap wajib dan belum digantikan hasil Cloud. Integrasi Git/PR bukan izin release: Windows/Edge/perangkat/physical LAN, full DB restore/config/role/PUBLIC, certificate trust/renewal, firewall IPv4/IPv6, service restart/UPS serta signoff RPO/RTO masih gate NO-GO produksi.

Commit dan push tanpa force serta PR menuju main dilakukan sesuai persetujuan finalisasi. Tidak ada merge, release V1.0, migration operasional atau perubahan firewall/database sekolah. Lihat UI-REFINEMENT-STATUS.md untuk perubahan visual dan lokasi preview.

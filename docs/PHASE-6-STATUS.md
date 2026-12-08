# FASE 6 — Grading & Results

Approved baseline `73637830cc356d36c08243c0fbc6cc4091d9ad72`, branch `feature/phase-6-grading-results`. Cloud Linux/PostgreSQL disposable/Chromium. Finalisasi commit/push/PR dilakukan hanya sesuai persetujuan pengguna; tidak ada merge, migration operasional atau FASE 7.

## Eligibility dan sumber data

Hanya attempt SUBMITTED dengan reason MANUAL/DEADLINE dan participant sah dapat dinilai. IN_PROGRESS, LOCKED, CANCELLED dan belum start dibedakan dari hasil NOT_GRADED. Tidak memberi nol otomatis kepada absent/cancelled. Jawaban, immutable snapshot content/stable IDs dan receipt FASE 5 hanya dibaca, tidak disalin/diedit. Identitas rekap berasal dari exam_participants.identity saat publish, bukan nama/NIS/kelas akun saat ini. Exam cancelled mempertahankan histori admin; score siswa disembunyikan meskipun pernah released. Archived tidak menerima release baru dan tidak menampilkan score siswa pada policy MVP ini.

## Akurasi dan presisi

Bobot/skor disimpan integer perseribu, total memakai bigint PostgreSQL dengan rentang yang tetap aman untuk integer JS (maksimum 1000 soal × 10000 bobot). Nilai akhir perseratus dihitung BigInt sebagai earned/maximum ×100 dengan round-half-up; seluruh bobot snapshot masuk denominator, termasuk soal kosong. UI/API/Excel memakai angka yang sama, dua desimal untuk nilai dan maksimal tiga untuk poin. Input manual string desimal divalidasi ketat, tanpa negative/NaN/Infinity/overprecision atau silent truncation. Pending manual menyimpan earned/score null, bukan nol final. Automatic/manual contribution dipisah; override memindahkan kontribusi ke manual sehingga tidak dihitung dua kali; automatic awal per soal tetap tersedia untuk review.

MC/TF membandingkan stable option ID. MR exact set-match, order tidak berpengaruh, kurang/lebih pilihan nol, tanpa partial credit/negative marking. SHORT_ANSWER: trim luar → NFC → lowercase → NFC; bandingkan seluruh alternatif immutable. Tidak menghapus harakat, tanda baca, internal spaces atau menyamakan format angka. Raw answer tetap utuh. Esai nonblank pending manual, blank/whitespace otomatis nol; tidak ada keyword/AI grading. Doubtful dan reason DEADLINE tidak mengurangi nilai.

## Lifecycle, authorization dan concurrency

Result PENDING_MANUAL → READY_TO_FINALIZE → FINALIZED. Automatic grading satu attempt atau bounded 25 per call, setiap attempt transaksi terpisah dan retryable. Existing result selalu dipertahankan (termasuk override/finalized); lanjutkan batch untuk attempt baru. Manual hanya esai dan override SHORT_ANSWER. Override dan perubahan nilai existing membutuhkan alasan; revision result+question mencegah stale overwrite. History menyimpan actor/event/previous/new/reason/timestamp, tanpa menyalin jawaban atau kunci ke log.

Finalisasi memeriksa seluruh grade, jumlah snapshot, total dan eligibility; duplicate finalize idempotent. Reopen reason wajib, increment revision, status READY dan release dicabut dalam transaksi yang sama. Finalisasi ulang dan release ulang eksplisit. HIDDEN tidak bisa di-override. MANUAL_RELEASE hanya FINALIZED + exam PUBLISHED; revoke diaudit. Student projection hanya metadata/status dan score jika sah, tanpa keys/rubric/notes/other identity.

SUPER_ADMIN/ADMIN_UNIT sesuai scope; TEACHER ownership + active assignment di semua kelas target. Setiap endpoint, export dan gambar memeriksa ulang fresh actor/session/unit/membership/assignment. Teacher tidak mendapat akses melalui URL lama setelah pencabutan. Grading memakai transaksi langsung tanpa advisory lock global: exam SHARE → actor/unit/membership/session SHARE → active assignment/context SHARE → terminal attempt UPDATE → result UPDATE. Detail menahan result SHARE agar grade/result konsisten. Grading tidak mengunci active attempt peserta lain. Tidak ada grading di submit/autosave dan tidak ada trigger baru hot path. Batch finalize/release maksimum 25, per-result commit/outcome; bukan transaksi satu ujian yang panjang.

## Database

Migration `0006_nervous_black_bird.sql` menambah exam_results, exam_question_grades dan exam_grading_history. Unique result/attempt, unique result/snapshot, composite FK result/exam dan snapshot/exam, checks skor/status/revision/release, index scope/pending/history. Tidak menduplikasi jawaban atau grading keys. Migration 0000–0005 dan snapshots lama dipertahankan. Upgrade legacy diuji dengan data attempt aktif/submitted, response dan receipt.

## UI dan Excel

Menu Penilaian/Hasil Ujian admin/guru: list actual counts, rekap pencarian nama/NIS/filter kelas/status, otomatis/lanjutkan, finalisasi/release batch, workspace per siswa/per soal, pending filter, navigasi siswa, progress, unsaved confirmation, review objektif/isian, histori serta export. Smartphone workspace vertikal; branding tetap. Dashboard siswa hanya hasilnya sendiri yang policy-nya mengizinkan.

ExcelJS existing, workbook Rekap Nilai + Ringkasan, filter kelas/status. NIS/nama sebagai literal string (tidak memakai formula objects), leading zero dipertahankan; angka nilai numeric, pending/absent blank, tanpa password/token/hash/keys. Filename berbasis UUID, no-store, file tidak ditulis public, event export diaudit. Ringkasan workbook memakai statistik seluruh exam dengan filter ditulis terpisah; rekap rows mengikuti filter.

## Pengujian dan benchmark

Hasil aktual final tercatat di bagian hasil verifikasi di bawah. Target benchmark awal: 180 terminal attempts, 40 soal, 7200 grades, automatic ≤30 detik dan export ≤5 detik; bukan SLA. Skenario memeriksa rerun/manual preservation, seluruh known score, immutable data, result/grade uniqueness dan active HTTP autosave bersamaan. Engine/auth hot path tidak berubah; full sustained benchmark FASE 5 tidak diulang tanpa alasan.

## Kontrak FASE 7

Monitoring berikutnya dapat membaca exams.id dan exam_participants.identity; exam_attempts.id/status/started_at/deadline_at/submitted_at/reason/violation_count/LOCKED; exam_responses count/progress (hanya proyeksi berwenang, jangan kirim isi jawaban atau keys); exam_results.status/revision/finalized_at/released_at. NOT_GRADED diturunkan dari belum adanya result. Monitoring harus tetap memakai authorization/unit/ownership dan tidak mengubah attempt/grade melalui read paths. FASE 6 tidak mengimplementasikan monitoring penuh dan mempertahankan unlock minimal FASE 5.

## Keterbatasan

Windows, Edge aktual, LAN sekolah dan perangkat fisik NOT RUN. Tidak ada ranking/psikometri, AI grading, override MC/MR/TF atau perubahan published score policy. Teacher memerlukan assignment/context aktif seperti Exam Management; administrator berwenang dapat membaca histori. HTTPS tetap direkomendasikan. Finalisasi/release tindakan operator, bukan otomatis setiap submit. Tidak ada grading background queue tambahan.


## Hasil verifikasi akhir — 8 Desember 2026

**READY FOR FASE 6 REVIEW.** Tidak ada critical issue tersisa. Source hot path Exam Engine, password processing dan authentication service tidak berubah; benchmark sustained FASE 5 tetap relevan. Targeted grading/autosave concurrent dijalankan, tidak mengulang full engine load tanpa kebutuhan.

| Suite | Hasil aktual |
|---|---:|
| Unit/safety | 67/67 (60 historis + 7 kelompok pure grading baru) |
| Grading PostgreSQL | 22/22 skenario, 23 Node tests termasuk parent |
| Grading Chromium | 17/17 checks |
| Grading capacity | 7/7 kelompok, 180 submitted attempts × 40 soal |
| Engine PostgreSQL | 21/21 skenario, 22 Node tests termasuk parent |
| Exam / Question / Academic PostgreSQL | 24/24, 25/25, 21/21 skenario |
| Authentication PostgreSQL | 32/32 skenario |
| Engine / Exam / Question / Academic browser | 17/17, 16/16, 22/22, 16/16 |
| Authentication / system browser | 16/16 production, 7/7 |
| Database isolation | PASS; dijalankan sendiri setelah runner lain selesai |
| Typecheck / production build / git diff --check | PASS |

Integration coverage mencakup upgrade FASE 5 (attempt aktif/submitted, response dan receipt), eligibility, seluruh management path dan CSRF, rollback database failure, concurrent auto, manual stale write, score bounds/precision, override reason/history, pending finalize rejection, idempotent finalize, released reopen/revoke, concurrent lifecycle, HIDDEN, pencabutan assignment/membership, authorization gambar/export, historical identity setelah rename kelas/akun, grading sesudah source bank dihapus, Excel literal/formula/leading zero/pending blanks, DB constraints, active save bersamaan, expiry dan submission idempotence. Direct data assertions membuktikan original terminal responses, snapshots dan receipts tidak berubah.

Browser memverifikasi actual teacher/student flows, download workbook valid, Arabic/multiline, search/filter, manual score validation, explicit conflict reload tanpa silent overwrite, progress setelah refresh, finalize/reopen/release/revoke, own score visibility, student denial, empty state, viewport 390/768/1440 dan nol uncaught JS error. Conflict UI disimulasikan via controlled 409; concurrent real writes diuji PostgreSQL.

### Benchmark final

Fixture sintetis pada PostgreSQL disposable: 180 terminal attempts, 40 soal/lima tipe, 7200 grade, ditambah satu peserta aktif untuk coexistence. Terminal fixture di-seed melalui guard; ini bukan klaim login capacity. Login operator dan peserta aktif serta grading/autosave/export memakai real HTTP API production.

| Pengukuran | Hasil |
|---|---:|
| Automatic grading180 (detik) | 1.6466 |
| Re-run (detik) | 0.0079 |
| Batch finalize180 (detik) | 1.2599 |
| Export (detik) | 0.0463 |
| Results / question grades | 180 / 7200 |
| Esai manual dipertahankan saat re-run | 24 |
| Active autosaves acknowledged | 60 |
| Autosave p95 (ms) | 11.70 |
| Export participant rows / numeric final-score cells | 181 / 180 |
| Unexpected errors / duplicate result / duplicate grade / known-score error | 0 / 0 / 0 / 0 |

Seluruh hasil cocok dengan fixture: tiga peserta bernilai 100,00 setelah esai manual, 177 bernilai 80,00 dengan esai kosong otomatis nol; peserta aktif tidak memperoleh result/score. Semua terminal answers, snapshot dan receipt persis tetap. Seluruh benchmark awal terpenuhi (automatic ≤30 detik, export ≤5 detik). Workbook dibaca kembali dan jumlah row serta numeric score diverifikasi, bukan hanya ukuran file. Autosave berjalan selama grading; deadline tetap dan eventual submission tetap idempotent. Worker expiry juga diuji integrasi; seluruh regresi Engine lulus.

Resource sampled cgroup seluruh fixture/generator/API: peak observed memory 1.302 GiB, average CPU 1.250 core selama run; bukan profiler API terisolasi. Hasil Cloud bukan SLA atau bukti Windows/LAN/perangkat fisik.

Artefak sanitized terbaru: `.cache/verification/2026-12-08T06-10-27-047Z-52657ba31aaf1d5d/grading-metrics.json` (7/7 PASS, sourceStable true). Ringkasan angka ini dipertahankan dalam dokumentasi agar tidak hilang saat Cloud berakhir; raw fixtures, browser storage/trace/cookie dan artifacts tidak masuk Git.

### Perbaikan dalam scope

- Memperbaiki explicit reload form agar membuang input lokal setelah konfirmasi meskipun revision server tidak berubah; regression conflict/reload browser PASS.
- Menambahkan label aksesibilitas eksplisit pada filter kelas/status.
- Menguatkan check constraint nilai lengkap dan finalized metadata terhadap SQL NULL.
- Fixture upgrade mengisi config wajib FASE 5; seed penghapusan sumber membersihkan image sumber terlebih dahulu sesuai FK, tanpa menyentuh snapshot. Assertion teacher list sesuai policy empty list diperketat dengan items=[]; akses detail/export tetap 403.
- Tidak ada perubahan source engine, jawaban final atau receipt. Pemeriksaan cleanup akhir: nol schema fixture tersisa pada target disposable terverifikasi.

## Daftar file perubahan

29 file termasuk seluruh file baru; dependency dan lockfile tidak berubah.

- `apps/api/drizzle/meta/_journal.json`
- `apps/api/integration/engine-fixture.ts`
- `apps/api/integration/support/lifecycle.ts`
- `apps/api/src/app.ts`
- `apps/api/src/db/schema.ts`
- `apps/api/src/modules/auth/auth.routes.ts`
- `apps/web/src/components/auth-layout.tsx`
- `apps/web/src/main.tsx`
- `apps/web/src/pages/account-pages.tsx`
- `apps/web/src/styles.css`
- `docs/API.md`
- `docs/SRS.md`
- `docs/TESTING.md`
- `package.json`
- `packages/shared/src/index.ts`
- `apps/api/drizzle/0006_nervous_black_bird.sql`
- `apps/api/drizzle/meta/0006_snapshot.json`
- `apps/api/integration/grading-browser.ts`
- `apps/api/integration/grading-fixture.ts`
- `apps/api/integration/grading-load.ts`
- `apps/api/integration/grading.integration.ts`
- `apps/api/src/modules/grading/grading.excel.ts`
- `apps/api/src/modules/grading/grading.math.ts`
- `apps/api/src/modules/grading/grading.routes.ts`
- `apps/api/src/modules/grading/grading.service.ts`
- `apps/api/test/grading.test.ts`
- `apps/web/src/pages/grading-page.tsx`
- `docs/PHASE-6-STATUS.md`
- `packages/shared/src/grading.ts`

## Final implementation review dan integrasi Git

Review mencakup seluruh 29 file termasuk untracked. Migration 0006 hanya menambah tiga tabel; unique result/attempt dan grade/result/snapshot, composite FK cross-exam, score bounds, pending NULL, finalized metadata dan release checks konsisten dengan schema/snapshot/journal. Migration/snapshot 0000–0005, dependency/lockfile, Engine/auth hot path, immutable snapshots, final responses dan receipts tidak diubah.

Final review menambahkan indikator loading pada halaman Grading/hasil siswa, membedakan error dari empty state, membersihkan error lama saat unit berganti, serta link pemilihan unit existing. Grading memakai `selectedUnitId` dari auth state atau unit route yang tetap diverifikasi backend; tidak membuat dropdown/unit data sendiri. Laporan dropdown unit kosong di Windows tidak direproduksi di Cloud dan investigasinya tetap melalui Codex Local. Tidak ada perubahan spekulatif terhadap selector atau backend unit FASE 0–5. Browser targeted menguji request tertahan (loading tanpa empty palsu), 503 eksplisit dan recovery melalui reload.

| Requirement kritis | Bukti yang dipertahankan |
|---|---|
| Lima tipe, normalisasi, decimal/rounding/denominator | Tujuh pure grading unit groups; benchmark known scores dan total seluruh snapshot |
| Eligibility absent/active/locked/cancelled | Grading integration eligibility; participant tanpa result/score di workbook load |
| Idempotency/concurrent auto/rollback | Concurrent auto dan injected DB failure; unique/result/grade assertions |
| Manual override dan stale revision | Concurrent manual write, override reason/history, re-run preservation; browser conflict/reload |
| Pending/finalized dan reopen/release | Integration pending rejection, idempotent finalization, concurrent lifecycle, released reopen atomic |
| Visibility/ownership/unit/student isolation | Integration semua management routes/CSRF, revoked assignment/membership, HIDDEN dan own release projection |
| Excel safety/historical identity/statistics | Leading zero, literal formula string, pending blank, numeric cells; rename akun/kelas mempertahankan identity snapshot |
| Immutable source/terminal data | Source bank deletion dan direct assertions atas responses, snapshots, receipts |
| Engine coexistence | Held global advisory lock tidak memblokir grading/save; expiry dan idempotent submission; real HTTP concurrent autosave load |
| Capacity180 | 180 results, 7200 grades, 24 manual grades preserved, workbook dibaca ulang; angka benchmark final di atas |
| Unit loading/error/empty state | Targeted browser final review; shared unit selector FASE 0–5 tidak diubah |

Perubahan final review hanya frontend/loading dan tes browser, tidak memengaruhi grading correctness, persistence atau benchmark. Bukti backend/regresi/benchmark yang telah lulus tetap relevan, sehingga tidak mengulang full benchmark. Typecheck/build/browser targeted diperbarui setelah perubahan UI. Kontrak FASE 7 pada dokumen ini tetap read-only; monitoring penuh tidak diimplementasikan.


Hasil akhir finalisasi: **READY TO MERGE**. Typecheck/build dan `git diff --check` PASS; browser final **19/19 PASS** termasuk dua pemeriksaan loading/error/recovery tambahan. Report sanitized `.cache/verification/2026-12-08T06-30-23-787Z-dcdaca8e89bdbba3/report.json` PASS dan sourceStable true. Backend/grading/migration/Engine/auth tidak diubah pada final review, sehingga bukti unit67, integrasi22 dan benchmark180 di atas tetap dipertahankan. Cleanup akhir: nol schema fixture tersisa. Warning chunk >500 kB tidak menghambat production build dan dicatat sebagai optimasi FASE 8. Windows/Edge aktual/LAN tetap NOT RUN; unit dropdown Windows tetap ditangani Codex Local. Tidak ada critical issue tersisa.

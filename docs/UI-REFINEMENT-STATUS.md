# UI/UX Refinement — Reference Benchmark

## Komposisi dan perubahan

Kedua referensi digunakan untuk proporsi/struktur: rail ikon72px yang dapat diperluas226px, header62px, kanvas soft-gray, white modular panels, header panel abu tipis, border1px dan radius5–6px, grid16px. Bukan penambahan robot/warehouse feature atau sekadar perubahan warna. Brand/domain KANZUS CBT tetap dipertahankan dengan ikon existing dan tanpa dependency/font eksternal.

- Shared `Panel`, `Kpi`, `Progress`, `Donut` dan `BarChart` berada di components/ui/workspace.tsx; tokens dan responsive styles memperluas design system existing.
- Sidebar icon-first dengan label screen-reader dan native tooltip, toggle expanded, grouped navigation dan mobile menu. Header mempertahankan account identity/global unit switcher; pemilih unit berulang di monitoring dihapus. Tidak mengubah scope/session/authorization.
- Dashboard: KPI aktual, donut komposisi partisipasi, progress submission per ujian, tabel ujian scoped, quick access/identity serta akademik/checklist existing.
- Akademik memakai tabel/controls lebih padat; Bank Soal dan Ujian berubah dari katalog kartu panjang menjadi tabel. Wizard/edit/preview/import/token/actions tetap tersedia.
- Monitoring: KPI6, cakupan persisted responses, donut status, attention subset, baris peserta padat desktop/kartu mobile, histori modeless dalam side panel. Pending-finalization, doubtful, timestamp/deadline/submission/grading dan unlock/export tetap dapat diakses. Detail waktu dapat dibuka pada tiap baris.
- Grading: KPI, distribusi finalized, progress, dan rekap peserta tabel. Workspace koreksi tetap memakai immutable prompt/response/rubric, revision dan actions existing. Tidak ada kalkulasi ulang nilai pada frontend.
- Workspace ujian siswa tetap satu dokumen fokus dengan kontrol sentuh dan font jawaban yang lebih besar, tanpa rail/grafik pengelolaan.

## Data dan keamanan

Tidak ada data hardcoded/dummy dalam UI produk, seed produksi, endpoint baru, perubahan privilege/migration atau dependency baru. Grafik diturunkan dari response API existing yang telah authorized. Tidak mengarang tren waktu, ranking, delta persentase historis atau nilai kosong. Denominator partisipasi per ujian dijelaskan; hanya finalized yang masuk distribusi nilai. Progress denominator0 menampilkan — dengan bar kosong.

Monitoring hooks/security guard 401/403/5xx, generation/scope/abort handling tidak diubah. Grafik/rows tetap berada di dalam gate snapshot data existing sehingga denial menghapusnya bersama data peserta/histori. Semua23 file perubahan FASE9 yang telah ada dibandingkan dengan manifest awal dan tetap byte-identik; tidak di-reset atau ditimpa. Backend Engine, grading, database/migration dan safety guard tidak diubah oleh refinement ini.

## Acceptance aktual

| Suite | Hasil |
|---|---:|
| Visual/browser refinement | 8/8 PASS |
| Akademik | 16/16 PASS |
| Bank Soal | 22/22 PASS |
| Ujian/wizard | 16/16 PASS |
| Grading | 19/19 PASS |
| Monitoring termasuk authorization denial regression | 25/25 PASS |
| E2E SMP/token/unit switch/submission/grading/export | 10/10 PASS |
| Typecheck / production build / git diff --check | PASS |

Total116 browser checks pada suite terarah. Viewport390/768/1440, sidebar collapse/expand, global unit, real API totals vs chart, grade distribution denominator, participant detail/Escape, mobile navigation dan focused student workspace diverifikasi. Tidak ada document overflow atau uncaught JS error. Tabel lebar sengaja menggunakan horizontal scroll di dalam panel mobile.

Satu benturan label accessibility link Siswa vs form Siswa ditemukan oleh regresi akademik dan diperbaiki dengan visually-hidden nav text, bukan menghapus nama link screen-reader. Regresi akademik/visual diulang dan PASS. Monitoring unit-switch regression diperbarui untuk global switcher; assertion isolasi scope tetap berlaku.

Benchmark180 dan audit dependency tidak diulang karena tidak ada perubahan backend hot path/dependency. Hasil FASE9 tetap menjadi bukti kapasitas, bukan klaim exact frontend snapshot setelah refinement. Windows/Edge aktual/physical LAN tetap NOT RUN.

## Preview aktual

Fixture sintetis disimpan melalui Academic/Exam/Engine/Grading services dan PostgreSQL testing guard; nilai preview berasal dari actual submitted responses/finalized grades, bukan angka dalam komponen. Tidak ada data sekolah nyata, credential atau token pada preview yang diserahkan. Artefak di-ignore dan bukan isi Git.

Folder final: `.cache/verification/2026-12-08T16-17-34-408Z-b8234d99104bae06/`.

- dashboard-overview.png dan dashboard-desktop.png
- dashboard-mobile.png
- academic-desktop.png, question-banks-desktop.png, exams-desktop.png
- monitoring-desktop.png dan monitoring-mobile.png
- grading-overview.png, grading-desktop.png dan grading-mobile.png
- student-mobile.png
- report.json PASS/sourceStable true, visual-summary.json

Perintah ulang terarah: `npx --no-install tsx apps/api/integration/ui-refinement-browser.ts` dengan koneksi testing/allowlist dan Chromium existing. Tidak ada audit/benchmark atau migration operasional yang diperlukan untuk preview ini.

Siap untuk review visual pengguna. Pada acceptance visual belum ada commit/push; finalisasi Git kemudian diizinkan bersama FASE9. Tidak ada merge atau release.

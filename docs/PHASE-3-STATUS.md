# FASE 3 — Question Bank

## Baseline dan scope

Approved main `f0e92403ab601f1a5e3e0ae5aafc061bc2e30f26`; branch `feature/phase-3-question-bank`. Implementasi Cloud Linux/Chromium, PostgreSQL disposable melalui safety guard existing. Tidak mengakses database sekolah/Windows dan tidak membangun FASE 4. Implementasi awal diselesaikan tanpa commit/push; finalisasi Git kemudian diizinkan pengguna, tanpa merge.

## Fitur dan penggunaan

1. Guru/admin membuka **Bank Soal** dari sidebar. Pilih unit, buat judul/deskripsi dan tahun, semester, mapel serta satu kelas sasaran. Guru hanya dapat memakai konteks assignment eksplisit aktif. Daftar menyediakan pencarian dan filter konteks/status, pembuat, waktu update, jumlah soal aktif dan total bobot.
2. **Buka Soal** menampilkan metadata, soal, jumlah/bobot dan status. Tambah/edit soal melalui editor teks biasa, atur arah otomatis/LTR/RTL, bobot dan pembahasan. Simpan menghasilkan feedback jelas. Navigasi/logout saat form berubah meminta konfirmasi; refresh/tutup memakai peringatan browser.
3. Jenis soal: MULTIPLE_CHOICE (2–6 opsi, satu kunci), MULTIPLE_RESPONSE (2–6 opsi, minimal dua kunci), TRUE_FALSE (Benar/Salah tetap), SHORT_ANSWER (alternatif dengan `||`), ESSAY (pedoman opsional). Default empat opsi dan bobot 1; bobot positif, maksimum 10000, tiga desimal. Opsi diberi UUID, kunci merujuk UUID, label A–F hanya tampilan. Duplikasi membuat UUID baru dan memetakan kunci.
4. Duplikasi soal/bank mencakup gambar; bank salinan DRAFT milik actor. Tombol naik/turun menyimpan urutan. Penghapusan permanen memerlukan konfirmasi; belum ada penggunaan soal dalam ujian pada fase ini. FASE 4 harus membuat snapshot independen sehingga sumber tidak mengubah ujian berjalan.
5. Preview per soal/editor/seluruh bank menampilkan radio, checkbox, input atau textarea dan gambar responsif. Checkbox **Tampilkan kunci dan pembahasan (khusus guru)** memisahkan tampilan kunci. Teks HTML ditampilkan sebagai teks aman. Tidak menyimpan jawaban/nilai.
6. READY memerlukan soal aktif dan seluruh payload/relasi valid. Edit metadata/soal, gambar, urutan, import, duplikasi soal atau penghapusan soal mengembalikan bank ke DRAFT. ARCHIVED mempertahankan histori, memblokir mutation isi dan belum menjadi pilihan aktif ujian; kembalikan DRAFT untuk edit. READY belum berarti ujian dipublikasikan.

## Database, hak akses dan gambar

Migration baru `0003_fluffy_dragon_lord.sql`, snapshot 0003 dan journal Drizzle konsisten. Tiga tabel aditif: `question_banks` (FK gabungan ke kelas/semester/mapel dengan scope unit/tahun), `bank_questions` (position unik per bank, JSONB kontrak soal tervalidasi dengan bobot angka), `question_images` (binary bytea, satu gambar per soal, UUID server). Index mendukung unit/owner/status dan konteks. Migration 0000–0002 tidak berubah; data FASE 2 diuji tetap tersedia setelah upgrade.

SUPER_ADMIN semua unit aktif; ADMIN_UNIT hanya unit aktif keanggotaannya. TEACHER hanya bank milik sendiri serta assignment aktif tepat pada unit/tahun/semester/mapel/kelas, dengan membership/konteks aktif. Pencabutan langsung menolak request baru lewat URL lama; admin berwenang tetap mengelola histori. STUDENT tidak mendapat menu dan ditolak pada seluruh endpoint, termasuk gambar/template/import. Session, CSRF, Origin, logger aman dan audit memakai FASE 1 existing. Mutasi recheck izin dalam transaksi/advisory lock yang sama dengan perubahan auth/akademik.

Upload menerima JPEG/PNG/WebP berdasarkan hasil decode **Sharp 0.35.6**, bukan ekstensi/MIME browser. Maksimum 2 MiB, 16 megapiksel, satu frame; gambar dikonversi WebP untuk membuang metadata dan memvalidasi isi. SVG/format asing/rusak/terlalu besar ditolak. Upload/ganti/hapus lewat daftar soal sesudah soal disimpan. Gambar dibaca melalui API bank berwenang, no-store, bukan public URL; tidak ada CDN. Backup/restore database PostgreSQL mencakup metadata dan binary sekaligus. Lockfile menyertakan binary Sharp lintas platform; jalankan `npm ci` pada target Windows, jangan menyalin node_modules Linux.

## Import Excel

Pilih bank tujuan → unduh template → ganti/hapus lima contoh → upload → preview → perbaiki baris error → konfirmasi atomik. Tidak menimpa soal existing, hanya append. Maksimum 250 soal/512 KiB/satu sheet; bank maksimum 1000 soal. Formula, objek/rich text, header/kolom asing dan file non-XLSX ditolak. Gambar Excel tidak diimpor; tambahkan melalui editor sesudahnya.

Kolom tepat: `TIPE, PERTANYAAN, OPSI_A, OPSI_B, OPSI_C, OPSI_D, OPSI_E, OPSI_F, KUNCI, BOBOT, PEMBAHASAN, PEDOMAN`.

| Tipe | Opsi dan KUNCI |
| --- | --- |
| MULTIPLE_CHOICE | Opsi berurutan A–F; KUNCI satu huruf, misalnya B |
| MULTIPLE_RESPONSE | Opsi berurutan A–F; KUNCI beberapa huruf unik, misalnya A,C,D |
| TRUE_FALSE | Kosongkan kolom OPSI; KUNCI BENAR atau SALAH |
| SHORT_ANSWER | Kosongkan OPSI; KUNCI `jawaban || alternatif lain` |
| ESSAY | Kosongkan OPSI dan KUNCI; PEDOMAN opsional |

BOBOT angka positif (maksimum tiga desimal), kosong memakai 1. PEMBAHASAN opsional semua tipe, PEDOMAN hanya esai. Label kunci dikonversi menjadi UUID sebelum persist. Konfirmasi membaca/validasi ulang dan mengulang authorization dalam transaksi; kegagalan setelah INSERT awal juga rollback seluruhnya dan status bank sebelumnya. Tidak ada overwrite diam-diam.

## Pengujian

Hasil Cloud Linux/Chromium, 8 Desember 2026 (UTC+7):

| Pemeriksaan | Hasil aktual |
| --- | --- |
| npm test | PASS 50/50; 41 existing + 9 tes baru FASE 3 |
| npm run typecheck | PASS |
| npm run build | PASS; warning ukuran chunk React, bukan error |
| npm run db:generate | Tidak ada selisih schema/snapshot setelah 0003 |
| npm run test:isolation-db | PASS 1 composite test |
| npm run test:questions | PASS 25 skenario / 26 tests termasuk parent |
| npm run test:questions-browser | PASS 22 checks Chromium |
| npm run test:integration | PASS 32 skenario auth / 33 tests termasuk parent |
| npm run test:academic | PASS 21 skenario / 22 tests termasuk parent |
| npm run test:auth-browser | PASS 16 checks Chromium |
| npm run test:academic-browser | PASS 16 checks Chromium |
| npm run test:browser | PASS 7 checks FASE 0 Chromium |
| git diff --check | PASS |
| Schema fixture tersisa | 0, diperiksa melalui pool testing terverifikasi |
| Windows / Edge aktual / LAN | NOT RUN |

Semua suite integrasi/browser final selesai dengan sourceStable=true. Sesudahnya hanya dokumentasi hasil ini diperbarui. Test isolation sempat gagal karena dijalankan bersamaan dengan suite lain yang mengubah daftar schema fixture; dijalankan ulang sendirian dan PASS, tanpa perubahan assertion/guard. Tidak ada schema fixture tersisa.

Bukti utama: penolakan siswa pada 17 variasi endpoint termasuk gambar/template/import, penolakan peer guru dan kelas/mapel/unit asing, revokasi assignment/membership/konteks, retensi histori admin, lima tipe soal, stable UUID saat opsi berubah urutan, duplikasi soal/bank/gambar, Arabic RTL dan HTML sebagai teks, READY menolak payload invalid, import valid/invalid dan rollback sesudah INSERT awal. Skenario capacity rollback memverifikasi 998 soal tetap 998 dan status READY tetap READY setelah file lima soal gagal di batas 1000.

Browser memverifikasi kelima editor/preview, cancel navigasi dan logout dengan form belum disimpan, gambar valid/invalid, urutan, READY/DRAFT/ARCHIVED, template/import, pencarian/filter/duplikasi, larangan siswa dan lebar 390/768/1440. Semua alur tanpa uncaught JavaScript error.

Perintah dan aturan keselamatan: [TESTING.md](TESTING.md). Report JSON tersanitasi per run ada di `.cache/verification` dan diabaikan Git; tidak membuat ZIP, trace, HAR atau artefak berkredensial. Ringkasan ini dipertahankan dalam dokumen review supaya tidak bergantung pada umur Cloud workspace.

## Keterbatasan dan integrasi

- Windows, Microsoft Edge aktual dan LAN: NOT RUN di Cloud, perlu verifikasi Codex Local setelah integrasi.
- Tidak ada exam delivery, snapshot ujian aktual, timer, autosave, submission, token, jadwal atau grading. MULTIPLE_RESPONSE dirancang exact-match; SHORT_ANSWER menyimpan alternatif dengan trim tepi tanpa case folding/normalisasi angka/Arab berlebihan. Grading manual esai dan evaluasi objektif dikerjakan fase berikutnya.
- Editor teks biasa tanpa rich text/LaTeX engine; simbol Unicode didukung. Satu kelas sasaran per bank; duplikasi bila butuh varian kelas. Gambar satu per pertanyaan; tidak ada import gambar Excel atau export bank umum.
- Listing/filter di client dan maksimal 1000 soal/bank sesuai skala sekolah; pagination/server filtering ditambahkan bila kebutuhan nyata meningkat. Bundle router React saat ini dapat memunculkan peringatan ukuran chunk Vite; build tetap berhasil. Optimasi chunk dicatat untuk FASE 8.
- Review source/migration dan hasil tes terlebih dahulu. Setelah persetujuan, integrasikan branch melalui commit/PR terpisah, lalu operator melakukan backup dan migration 0003 pada deployment target; jangan menjalankan testing pada DATABASE_URL operasional. Tidak ada migration otomatis saat server startup.

## Perbaikan selama implementasi

- Proyeksi field input metadata bank dilakukan eksplisit sebelum edit, agar response-only field tidak ditolak oleh shared strict schema.
- Label aksesibel select/textarea dibuat eksplisit sehingga nilai existing tidak mengaburkan nama field saat edit.
- Proteksi form belum disimpan mencakup router navigation, refresh/tutup dan logout; preview radio mempunyai grup per soal.
- Allowlist fixture hanya ditambah tiga nama tabel baru untuk ekspresi constraint migration 0003. Target, privilege, koneksi terverifikasi dan cleanup tidak dilemahkan.

Tidak ada critical issue tersisa yang diketahui. Verdict implementasi awal: **READY FOR FASE 3 REVIEW**. Finalisasi Git dilaksanakan setelah persetujuan pengguna; PR tidak di-merge.


## Daftar file perubahan

Total **26 file**: 15 tracked berubah dan 11 file baru (termasuk untracked). Tidak ada .env, dump, credential, node_modules atau artefak testing dalam daftar perubahan Git. Migration historis 0000–0002, auth service dan business logic akademik tidak diubah.

| File | Fungsi |
| --- | --- |
| `apps/api/drizzle/0003_fluffy_dragon_lord.sql` | Migration aditif tiga tabel Question Bank. |
| `apps/api/drizzle/meta/0003_snapshot.json` | Snapshot Drizzle 0003. |
| `apps/api/drizzle/meta/_journal.json` | Journal migration 0003. |
| `apps/api/integration/questions-browser.ts` | 22 checks Chromium Question Bank. |
| `apps/api/integration/questions.integration.ts` | 25 skenario PostgreSQL, authorization dan rollback. |
| `apps/api/integration/support/lifecycle.ts` | Allowlist ekspresi constraint tabel baru dalam fixture. |
| `apps/api/package.json` | Dependency Sharp versi tetap. |
| `apps/api/src/app.ts` | Route frontend produksi Question Bank. |
| `apps/api/src/db/schema.ts` | Tiga definisi tabel baru dan constraints/index. |
| `apps/api/src/modules/auth/auth.routes.ts` | Registrasi modul Question Bank di bawah guard auth existing. |
| `apps/api/src/modules/questions/questions.excel.ts` | Template, parser, preview dan import atomik. |
| `apps/api/src/modules/questions/questions.routes.ts` | Endpoint bank, soal, status, gambar, urutan dan import. |
| `apps/api/src/modules/questions/questions.service.ts` | Authorization per resource, transaksi, CRUD, readiness, image decoding. |
| `apps/api/test/questions.test.ts` | Sembilan tes kontrak, stable keys, Excel dan gambar. |
| `apps/web/src/components/auth-layout.tsx` | Menu role-aware dan konfirmasi logout form belum disimpan. |
| `apps/web/src/main.tsx` | Route Question Bank dan data router untuk navigation blocker. |
| `apps/web/src/pages/question-bank-page.tsx` | Daftar/filter, metadata, lima editor, preview, import dan gambar. |
| `apps/web/src/styles.css` | Tampilan responsif bank/editor/RTL/gambar. |
| `docs/API.md` | Dokumentasi endpoint dan payload FASE 3. |
| `docs/PHASE-3-STATUS.md` | Panduan praktis, bukti tes, batas, daftar perubahan dan verdict. |
| `docs/SRS.md` | Requirement FASE 3 ditambahkan tanpa menghapus fase sebelumnya. |
| `docs/TESTING.md` | Perintah suite dan cakupan pengujian FASE 3. |
| `package-lock.json` | Lockfile Sharp serta binary optional lintas platform. |
| `package.json` | Script test:questions dan test:questions-browser. |
| `packages/shared/src/index.ts` | Ekspor kontrak Question Bank. |
| `packages/shared/src/questions.ts` | Shared Zod schema, validasi lima tipe dan response contracts. |


## Final review dan dependency advisory — 8 Desember 2026 (UTC+7)

Seluruh 26 file ditinjau termasuk 11 file baru. Scope terbatas Question Bank dan integrasinya dengan layout/auth/testing. Migration 0003 hanya CREATE tabel, FK dan index baru; snapshot mempertahankan definisi tabel/enum historis dan prevId 0002; journal menambahkan entry 0003. Tidak ada perubahan migration 0000–0002 atau business logic auth/akademik. Gambar bytea merupakan row biasa: backup PostgreSQL penuh termasuk data `question_images` mencakup gambar tanpa direktori attachment tambahan; jangan memakai schema-only atau mengecualikan tabel tersebut.

`npm audit --omit=dev --json` menemukan Sharp 0.34.5 high melalui libvips/libheif/librsvg. Upload mengirim bytes ke decoder sebelum menolak format, sehingga batas MIME setelah metadata bukan mitigasi cukup untuk library yang rentan. Dilakukan pembaruan terfokus **Sharp 0.35.6**, tanpa audit fix/force atau upgrade massal. Manifest dan lockfile memuat optional binary Linux x64 dan Windows x64 0.35.6, Node >=20.9 kompatibel dengan Node 24 proyek. Linux diuji aktual; Windows/Edge/LAN tetap NOT RUN dan wajib `npm ci` native pada target.

Audit production sesudah pembaruan: **8 package findings, 2 high, 6 moderate, 0 critical**. Jumlah ini termasuk propagasi dependency, bukan delapan advisory independen. Sharp tidak lagi dilaporkan.

| Package terpasang | Severity npm | Relevansi dan mitigasi |
| --- | --- | --- |
| exceljs 4.4.0 | High (turunan) | Dependency runtime existing; memakai jalur Workbook.xlsx.load/writeBuffer. Pertahankan pemeriksaan ZIP/ukuran/baris dan izin upload; evaluasi patch upstream terpisah, bukan downgrade otomatis yang ditawarkan audit. |
| unzipper 0.10.14 | High | [GHSA-2756-j7rr-9464](https://github.com/advisories/GHSA-2756-j7rr-9464), Zip Slip pada ekstraksi filesystem. Import aktual menggunakan JSZip.loadAsync dalam memori; tidak memanggil unzipper.Extract/Open.extract. Jangan menambahkan ekstraksi filesystem; patch/upstream harus ditinjau sebelum jalur tersebut digunakan. |
| uuid 8.3.2 | Moderate | [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq), buffer bounds v3/v5/v6. ExcelJS memakai v4 tanpa buffer pemanggil; UUID soal memakai node:crypto.randomUUID. Jalur rentan tidak ditemukan pada fitur ini; tindak lanjut patch transitive. |
| glob 7.2.3 | Moderate | [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g), bypass absolute ignore dengan braces pada root/cwd. Tidak ada pola/root/path browser yang diberikan ke glob; fitur memakai buffer. Pertahankan jalur buffer dan evaluasi patch dependency. |
| archiver 5.3.2 | Moderate (turunan) | Propagasi glob melalui archiver-utils/zip-stream; fitur tidak memakai glob/arsip filesystem. |
| archiver-utils 2.1.0 dan 3.0.4 | Moderate (turunan) | Propagasi glob, bukan advisory root terpisah; mitigasi sama. |
| zip-stream 4.1.1 | Moderate (turunan) | Propagasi archiver-utils/glob; mitigasi sama. |
| rimraf 2.7.1 | Moderate (turunan) | Propagasi glob; kode aplikasi tidak menyerahkan path pengguna ke rimraf. |

Advisory tersebut tetap tercatat sebagai tindak lanjut dependency, tetapi jalur eksploit yang disebut tidak ditemukan pada runtime Question Bank yang ditinjau. Tidak ada critical issue yang diketahui menghalangi integrasi. Warning ukuran chunk merupakan optimasi FASE 8. Verifikasi terarah sesudah update Sharp 0.35.6: npm test PASS 50/50, test:questions PASS 25 skenario (26 tests termasuk parent), test:questions-browser PASS 22 checks, typecheck dan production build PASS. git diff --check PASS. Regresi auth/akademik dan isolation sebelumnya tetap berlaku; tidak diulang seluruhnya karena perubahan final hanya dependency Sharp dan dokumentasi. Verdict final: **READY TO MERGE**, dengan tindak lanjut dependency yang telah dinilai di atas; Windows/Edge/LAN tetap NOT RUN.

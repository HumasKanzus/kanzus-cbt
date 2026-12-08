# Dependency Advisory — FASE 9

Pemeriksaan `npm audit --omit=dev` pada dependency produksi, 8 Desember 2026. Tidak menjalankan audit fix --force atau upgrade langsung secara massal.

| Advisory | Sebelum | Tindakan / relevansi |
|---|---|---|
| [GHSA-2756-j7rr-9464](https://github.com/advisories/GHSA-2756-j7rr-9464), unzipper Zip Slip sibling-prefix bypass | HIGH, unzipper 0.10.14; severity juga dipropagasikan ke ExcelJS | Override transitif ExcelJS ke unzipper 0.12.5. Aplikasi memakai workbook in-memory, bukan extract ke direktori, namun parser archive diperbarui tetap untuk menutup dependency berisiko. |
| [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq), uuid buffer bounds | MODERATE, uuid 8.3.2 | Override khusus ExcelJS ke uuid 11.1.1 yang masih menyediakan require()/v4; tidak memakai uuid major ESM-only. ExcelJS menggunakan v4 tanpa supplied buffer. Import/export aktual tetap diuji. |
| [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g), glob ignore bypass ketika root/cwd mengandung braces | MODERATE; tetap tercatat | Satu advisory menghasilkan 5 laporan propagated: glob, archiver-utils, archiver, zip-stream, ExcelJS. Jalur aplikasi tidak memakai archiver.glob/directory atau path/pattern filesystem dari pengguna; export append workbook XML di memori dan import menerima bytes, bukan path. Ukuran/upload, authorization dan format guard existing tetap berlaku. Tidak memaksa glob lama ke major 15 karena API callback dan kontrak modul berbeda. |

Hasil setelah pembaruan: **0 CRITICAL, 0 HIGH, 5 MODERATE** (satu unique advisory residual). Ini bukan klaim seluruh dependency bebas advisory. Residual glob dinilai tidak reachable pada workflow MVP saat ini; tinjau kembali jika fitur filesystem glob/directory ditambahkan, upstream ExcelJS/archiver menyediakan upgrade kompatibel, atau advisory berubah. Tetap jalankan audit sebelum integrasi/deploy bila lockfile berubah.

Hanya override transitif unzipper/uuid dan dependency turunannya berubah. Direct ExcelJS 4.4.0, Fastify, React, Drizzle dan Sharp tidak diganti. Lockfile diregenerasi terarah dan npm ci berhasil. Regresi Academic/Question imports, grading/export, browser end-to-end serta readiness export 180 hasil adalah acceptance kompatibilitas pada Cloud Linux/Node 24. Windows/Edge aktual tetap perlu verifikasi lokal.

Raw audit JSON tetap berada di luar repository; ringkasan sanitized ini menjadi bukti persisten.

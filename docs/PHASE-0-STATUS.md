# Laporan validasi akhir FASE 0

Tanggal: **7 Desember 2026** (Asia/Bangkok). Windows, Node.js 24.21.0, npm 11.19.0. Laporan ini menggantikan status awal sebelum PostgreSQL tersedia.

## Status: SELESAI — dikonfirmasi pengguna sebelum FASE 1

Catatan penutupan: pengguna secara eksplisit menyatakan seluruh verifikasi FASE 0, termasuk LAN dan proteksi database, telah selesai ketika memerintahkan implementasi FASE 1. Output mentah tes TCP perangkat kedua terakhir tidak diberikan kepada agen; pernyataan penutupan tersebut dicatat sebagai konfirmasi pengguna, bukan klaim agen menjalankan tes itu sendiri. Bagian-bagian berikut dipertahankan sebagai histori pengujian sebelum konfirmasi tersebut.

Koneksi PostgreSQL nyata, migration, struktur database, typecheck, tes API, build dan browser production sudah lolos. Akses aplikasi dari perangkat kedua pada pengujian sebelumnya telah dibuktikan. Audit Administrator terbaru 14:03–14:07 WIB telah memverifikasi kedua rule firewall di PersistentStore dan ActiveStore serta koneksi backend tetap sehat. **Yang masih wajib dibuktikan adalah uji TCP port 5432 dari perangkat kedua pada alamat server yang sekarang 192.168.0.185.** Keberadaan rule saja tidak dianggap bukti efektivitas ujung-ke-ujung.

Tidak ada fitur atau implementasi FASE 1. Arsitektur tetap. Source diubah hanya untuk konfigurasi eksplisit HTTP_LAN_MODE dan tes regresinya setelah kegagalan pemuatan aset lewat IP LAN ditemukan. Dokumentasi, bukti pengujian dan script firewall operator juga ditambahkan.

## Kriteria penutupan

| Kriteria | Status | Bukti |
| --- | --- | --- |
| DATABASE_URL dibaca dengan benar | Lolos | Root .env terbaca dari loader; schema seluruh environment valid; tidak ada apps/api/.env atau assignment ganda |
| PostgreSQL terhubung | Lolos | npm run db:check exit 0, SELECT 1 nyata melalui Drizzle |
| Migration berhasil | Lolos | npm run db:migrate dijalankan dua kali, keduanya exit 0 |
| Struktur database terverifikasi | Lolos | Dua tabel sesuai lingkup, kolom/default/PK/unique/index cocok; hash migration cocok |
| Typecheck | Lolos | Seluruh workspace, test TS dan konfigurasi Drizzle tanpa error |
| Tes API | Lolos | 9/9 tes |
| Build production | Lolos | Shared, API, web berhasil |
| Browser production | Lolos | 7/7 pemeriksaan; PostgreSQL connected secara nyata |
| Health dan readiness | Lolos | Keduanya 200 pada database sehat; kegagalan koneksi nyata memberikan ready 503, health tetap 200 |
| Bind dan akses IP server | Lolos pada server | 0.0.0.0:3001; HTML/API 200 lewat 192.168.100.194 dari server sendiri |
| Firewall aplikasi | Rule existing terdeteksi | Node TCP diizinkan pada profil Private/Public; profil Wi-Fi saat audit Public |
| Perlindungan port PostgreSQL | Server lolos; klien belum diuji | Administrator exit 0; block 5432 aktif di kedua store; localhost tetap terhubung; hasil TCP dari perangkat kedua masih ditunggu |
| Akses dari perangkat berbeda | Lolos | Source IP 192.168.100.184 mengambil HTML/aset/health/ready; pengguna mengonfirmasi halaman dan readiness berhasil |
| Dokumentasi | Diperbarui | Laporan, deployment, database, versi, bukti JSON |

## Verifikasi firewall terbaru — 14:03–14:07 WIB

Bagian ini menggantikan status firewall pada catatan historis 13:25 di bawah. IP Wi-Fi server berubah dari 192.168.100.194 menjadi **192.168.0.185/24**. Timeout pada IP lama tidak dianggap bukti firewall memblokir database.

1. Isi scripts/Configure-LanFirewall.ps1 diaudit sebelum eksekusi. Script hanya New/Set dua nama rule milik KANZUS, tidak mempunyai Remove-NetFirewallRule, tidak menonaktifkan firewall, dan tidak memodifikasi rule aplikasi lain. Rule block dibatasi TCP 5432 pada interface fisik Wi-Fi/Ethernet; loopback tidak termasuk daftar interface. Rule aplikasi dibatasi TCP 3001, executable Node dan LocalSubnet. Rule untuk virtual/VPN adapter baru tidak otomatis tercakup.
2. Sesi utama bukan Administrator. Proses Windows PowerShell 5.1 diluncurkan melalui RunAs, token Administrator pada proses tersebut **true**, bukan sekadar sandbox escalation. Wrapper scripts/Invoke-FirewallVerification.ps1 mencatat audit penuh sebelum dan setelah script, menangkap exit code, dan berhenti sebelum perubahan bila mendeteksi authenticated bypass atau koneksi database non-loopback aktif. Keduanya tidak ditemukan pada preflight ini.
3. Eksekusi Configure-LanFirewall.ps1 tanpa -WhatIf selesai **exit code 0**, wrapper juga **0**, status AppliedAndAudited. Pada snapshot Administrator sebelum eksekusi, dua rule KANZUS sudah ada; eksekusi ini merupakan verifikasi/update idempoten, bukan klaim baru pertama dibuat.
4. Audit scripts/Audit-PostgresFirewall.ps1 memeriksa **614 rule pada setiap store**, tidak hanya nama KANZUS. Kandidat inbound TCP/Any yang port-nya Any, 5432, rentang mencakup 5432, atau simbolik yang memerlukan tinjauan: **140 kandidat, 88 enabled** per store. Filter program, package, service, alamat, interface, profil, authentication dan OverrideBlockRules direkam. Audit awal tanpa token Administrator menghasilkan access denied pada beberapa filter dan tidak dipakai sebagai bukti lengkap; snapshot yang digunakan berasal dari proses Administrator tanpa error.
5. Tidak ada kandidat enabled dengan OverrideBlockRules=True. Satu-satunya kandidat enabled yang tidak dibatasi program/package/service adalah block KANZUS TCP 5432. Kandidat umum lainnya meliputi program tertentu atau package Windows tertentu; inventori lengkap disimpan, bukan diasumsikan tidak relevan hanya dari display name. Tidak ditemukan inbound allow PostgreSQL spesifik atau authenticated bypass yang perlu diubah. Block non-KANZUS untuk Adobe teridentifikasi sebagai program Illustrator, bukan PostgreSQL, dan tidak disentuh.
6. PersistentStore dan ActiveStore keduanya memuat block Enabled=True, Profile=Any, TCP LocalPort=5432, RemoteAddress=Any, Program=Any, InterfaceAlias Wi-Fi/Ethernet. Rule allow aplikasi memuat TCP LocalPort=3001, Program C:/Program Files/nodejs/node.exe, RemoteAddress=LocalSubnet, interface fisik yang sama. Semua profil firewall aktif. Perbandingan fingerprint seluruh rule yang direkam sebelum/sesudah mendeteksi **0 perubahan rule non-KANZUS**; jumlah rule tetap 614 pada masing-masing store.
7. Sesudah eksekusi, SELECT 1 dengan koneksi PostgreSQL nyata melalui **localhost** dan **127.0.0.1** berhasil. npm run db:check exit 0. HTML, health dan readiness melalui loopback serta IP LAN baru seluruhnya HTTP 200; readiness database connected. Server PostgreSQL tetap listen 0.0.0.0 dan ::; proteksi jaringan saat ini mengandalkan firewall, bukan listener loopback-only.
8. **Uji perangkat kedua masih menunggu hasil aktual.** Pengguna menyatakan tersedia PC/laptop Windows dengan PowerShell. Diminta Test-NetConnection ke 192.168.0.185 port 3001 (kontrol positif harus True), port 5432 (harus False), serta Invoke-RestMethod /api/ready (ready/connected). Kedua port False tidak cukup membuktikan firewall karena bisa berarti jalur jaringan gagal. Hasil dari server sendiri tidak dipakai sebagai pengganti.

Bukti: [hasil Administrator dan exit code](verification/firewall-admin-result.json), [snapshot sebelum](verification/firewall-before.json), [snapshot sesudah](verification/firewall-after.json), [analisis semua kandidat](verification/firewall-analysis.json), [localhost/database dan HTTP server](verification/firewall-server-checks.json). Log proses Administrator lokal ada di .cache/firewall-admin.log tanpa kredensial database.

## Environment dan database

- Environment diambil dari root monorepo secara eksplisit melalui path relatif import.meta.url, bukan cwd npm.
- DATABASE_URL efektif sama dengan hasil parsing root .env. Password dan connection string tidak dicatat dalam laporan maupun bukti.
- URL PostgreSQL valid, host database loopback, port 5432. HOST aplikasi 0.0.0.0, PORT 3001. NODE_ENV file tetap development; proses production memakai override environment tanpa mengubah .env.
- PostgreSQL aktual **19.0**, service postgresql-x64-19 Running. Versi ini sudah dipasang operator; validasi tidak menginstal, mengganti, atau menurunkan versi server.
- Role aplikasi bukan superuser, tidak memiliki CREATEDB atau CREATEROLE.
- PostgreSQL saat audit listen_addresses=*; ini berarti binding database belum loopback-only meskipun backend memakai loopback. Tidak ada rule Allow PostgreSQL yang dibuat pada pekerjaan ini. Perlindungan LAN perlu dibuktikan setelah operator menerapkan block rule atau membatasi listener melalui administrasi PostgreSQL.

## Struktur terverifikasi

Tabel aplikasi hanya public.education_units:

| Kolom | Tipe | Null | Default / constraint |
| --- | --- | --- | --- |
| id | uuid | Tidak | gen_random_uuid(), primary key |
| code | varchar(32) | Tidak | unique |
| name | varchar(160) | Tidak | — |
| active | boolean | Tidak | true |
| created_at | timestamptz | Tidak | now() |

Dua index aplikasi: education_units_pkey dan education_units_code_unique. Tidak ada tabel akun, siswa, ujian, atau data contoh yang ditambahkan. Tabel metadata drizzle.__drizzle_migrations berisi id integer primary key dengan sequence default, hash text NOT NULL, created_at bigint. Tepat satu row migration tercatat setelah dua eksekusi. SHA-256 SQL dan timestamp cocok dengan file 0000_keen_ultimo.sql serta jurnal lokal. Audit struktur memakai transaksi read-only; tidak menulis data aplikasi.

Bukti rinci: [database dan HTTP](verification/2026-12-07-database-and-http.json).

## Pengujian aplikasi

- npm run db:check: exit 0.
- npm run db:migrate: dua kali exit 0; jurnal tetap satu entry.
- npm run typecheck: exit 0.
- npm test: exit 0; 9/9 tes kontrak, CORS, error, validasi dan status sistem.
- npm run build: exit 0; shared → API → web.
- npm run test:browser: exit 0; 7/7 pemeriksaan dengan DB connected. Browser Edge headless memeriksa render, refresh, mobile/tablet, network outage/recovery, kontrak invalid, dan nol uncaught JavaScript errors. [Bukti browser](verification/2026-12-07-browser-smoke.json).
- Development: Vite 5173 dan API 3001 berhasil start. Melalui loopback dan IP Wi-Fi server, halaman 200, health 200, ready 200/database connected; proxy frontend bekerja. Development kemudian dihentikan agar port 3001 digunakan production.
- Production: npm start dengan NODE_ENV=production, default port 3001, bind 0.0.0.0. Melalui loopback dan IP server: /, /api/health dan /api/ready menghasilkan 200; /.env dan /api/missing menghasilkan 404.
- Negative readiness probe: instance uji terpisah menggunakan driver PostgreSQL nyata diarahkan ke port loopback tidak aktif. Health 200, readiness 503/database unavailable. Service PostgreSQL utama tidak dihentikan. Dependensi eksternal wajib FASE 0 hanya PostgreSQL; storage belum diakses aplikasi. Probe readiness memeriksa koneksi/query DB, sedangkan kesesuaian schema dan migration diverifikasi terpisah.

## Temuan HTTP LAN yang diperbaiki

Browser pada IP LAN awalnya gagal memuat JS/CSS karena CSP bawaan Helmet upgrade-insecure-requests memaksa URL aset menjadi https://192.168.100.194:3001, sedangkan server hanya HTTP. Kesalahan ERR_SSL_PROTOCOL_ERROR direproduksi; pengujian localhost sebelumnya tidak mendeteksinya. Perbaikan dibatasi ke opt-in HTTP_LAN_MODE=true pada .env, schema default false. Mode false tetap mengirim CSP upgrade dan HSTS; mode true hanya menonaktifkan dua pengaturan tersebut untuk HTTP LAN dan mempertahankan CSP lainnya. Tidak ada perubahan kredensial. Satu tes API memverifikasi kedua mode. Tes browser 7/7 diulang pada localhost dan alamat LAN setelah build ulang; keduanya lolos, aset/API memakai origin HTTP server tanpa localhost klien. [Bukti browser alamat LAN](verification/2026-12-07-browser-lan-address.json). Tes ini berjalan di komputer server, bukan perangkat kedua.

Review persetujuan otomatis menolak rancangan awal yang menonaktifkan header HTTPS secara global. Rancangan tersebut tidak diterapkan; alternatif eksplisit per-konfigurasi di atas diterima dan diuji.

## LAN dan firewall

Alamat Wi-Fi aktif saat audit **192.168.100.194**, profil jaringan Public. Alamat Ethernet 192.168.0.11 terdeteksi tetapi tidak digunakan sebagai bukti jalur klien. Jangan menganggap alamat tersebut permanen.

Frontend menggunakan URL relatif /api. Development proxy menuju loopback dilakukan oleh proses Vite di server; browser klien tidak diminta mengakses localhost miliknya. Production menyajikan web dan API dari origin sama; tidak memerlukan perubahan CORS menjadi wildcard.

Sesi agen bukan Windows Administrator. Rule firewall sistem tidak dapat diterapkan otomatis dari sesi ini. scripts/Configure-LanFirewall.ps1 sudah lolos dry run -WhatIf: izinkan TCP 3001 untuk executable Node dari LocalSubnet, dan blokir inbound TCP 5432 pada interface fisik Wi-Fi/Ethernet, semua profil. Script tidak mematikan firewall, mengubah network category, membuka database, atau mengubah rule aplikasi lain. Rule Node existing lebih luas tetap ada dan tidak diubah; penambahan allow rule terbatas tidak mempersempit rule existing tersebut.

Pengguna mengonfirmasi halaman serta readiness berhasil dari perangkat kedua. Log source IP 192.168.100.184 pada 13:18 dan 13:20 WIB mencatat HTML, JS/CSS, health dan readiness berhasil, termasuk request manual /api/ready HTTP 200. Jenis perangkat tidak disebutkan. [Bukti perangkat kedua](verification/2026-12-07-second-device.json).

Pengguna juga melaporkan script firewall berhasil, tetapi audit setelah konfirmasi tidak menemukan dua rule bernama proyek di PersistentStore maupun ActiveStore. Pemeriksaan ulang terakhir pukul 13:25:57 WIB tetap menghasilkan daftar kosong pada kedua store. Jadi konfigurasi perlindungan database tetap belum terverifikasi; output eksekusi administrator diminta, tanpa meminta kredensial. Firewall bawaan aktif dan Node TCP memiliki rule allow existing, sehingga keberhasilan akses aplikasi tidak membuktikan block PostgreSQL sudah dipasang. [Snapshot jaringan](verification/2026-12-07-network.json), [audit setelah konfirmasi pengguna](verification/2026-12-07-firewall-recheck.json).

Development akhir diuji ulang dengan API sementara port 3002 dan Vite 5173 untuk tidak mengganggu production; enam request HTTP serta browser dua status Terhubung lolos, proxy tetap server-side. [Bukti development](verification/2026-12-07-development.json). Proses development dihentikan setelah tes. Production tetap berjalan untuk pengujian operator pada http://192.168.100.194:3001; ini proses validasi sementara, bukan service autostart.

## Syarat penutupan yang masih harus dibuktikan

1. Dari PC/laptop kedua pada LAN saat ini, TCP 3001 ke 192.168.0.185 berhasil dan TCP 5432 gagal; catat SourceAddress, RemoteAddress, RemotePort dan TcpTestSucceeded. Perangkat sumber harus berbeda dari server.
2. Dari perangkat yang sama, API readiness menghasilkan ready/connected setelah rule diterapkan. Tes aplikasi terdahulu pada alamat lama bukan pengganti tes proteksi port sekarang.
3. Simpan hasil aktual perangkat kedua. Baru setelah kontrol positif aplikasi dan kontrol negatif database tersebut lolos, ubah status FASE 0 menjadi SELESAI. Tidak memulai FASE 1 tanpa persetujuan terpisah.

Backup restore, TLS, benchmark peserta, autostart dan browser/OS lain belum diuji pada validasi ini.

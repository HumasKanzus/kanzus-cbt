# Menjalankan Windows dan LAN

## Instalasi bersih

1. Instal Node.js 24 LTS dan PostgreSQL (lihat DATABASE.md).
2. Salin repository ke direktori server. Buka PowerShell pada root proyek.
3. Jalankan `npm ci`. Lockfile mengunci versi dependency. Jika kebijakan PowerShell menolak npm.ps1, gunakan `npm.cmd` untuk seluruh perintah npm.
4. Salin `.env.example` ke `.env` hanya jika belum ada, lalu isi kredensial DB yang benar.
5. Tinjau/backup target sebelum migration yang telah disetujui, lalu jalankan `npm run db:check`, `npm run db:migrate`, `npm run typecheck`, `npm test` dan `npm run build`. Integration/browser yang memerlukan database harus memakai PostgreSQL testing disposable dan guard sesuai TESTING.md, tidak boleh memakai database operasional. Buat Super Admin pertama melalui `npm run admin:bootstrap` pada terminal interaktif, bukan melalui password di argumen/env.
6. Set `NODE_ENV=production` di `.env`, jalankan `npm start`.
7. Buka `http://localhost:3001` dan lakukan Periksa ulang. Semua layanan harus terhubung sebelum menyatakan fondasi selesai.

## Variabel root .env

| Variabel | Default/contoh | Keterangan |
| --- | --- | --- |
| NODE_ENV | development | production menyajikan web dari hasil build |
| HTTP_LAN_MODE | true pada contoh .env | Opt-in HTTP LAN: jangan upgrade aset ke HTTPS atau kirim HSTS; default schema false mempertahankan header HTTPS |
| SESSION_COOKIE_SECURE | false pada contoh HTTP LAN, true default schema | false hanya diterima dengan HTTP_LAN_MODE=true; gunakan true untuk HTTPS |
| SESSION_HOURS | 8 | Batas session absolut, 1–24 jam |
| HOST | 0.0.0.0 | Bind seluruh IPv4 untuk LAN, 127.0.0.1 untuk lokal saja |
| PORT | 3001 | Port API dan web produksi |
| LOG_LEVEL | info | fatal/error/warn/info/debug/trace/silent |
| DATABASE_URL | URL PostgreSQL | Wajib; tidak punya default runtime |
| CORS_ORIGINS | http://localhost:5173,http://127.0.0.1:5173 | Daftar origin persis, pisahkan koma, tanpa slash akhir |
| API_PROXY_TARGET | http://127.0.0.1:3001 | Hanya konfigurasi Vite development; sesuaikan bila PORT diganti |

Shell environment yang sudah disetel mengalahkan dotenv. Jangan mendefinisikan DATABASE_URL sebagai VITE_*. Produksi memakai origin yang sama sehingga tidak perlu membuka wildcard CORS. Konfigurasi dibaca ulang setelah restart proses; Vite perlu restart setelah env proxy berubah.

HTTP LAN membutuhkan `HTTP_LAN_MODE=true` secara eksplisit, baik development maupun production HTTP. Tanpa opt-in tersebut, CSP bawaan Helmet `upgrade-insecure-requests` mengalihkan aset IP LAN ke HTTPS dan dapat menghasilkan halaman kosong karena listener sekarang HTTP. Header CSP lain dan security headers tetap aktif. Setelah TLS dikonfigurasi, set `HTTP_LAN_MODE=false` dan restart; header HTTPS kembali aktif. Mode LAN ini tidak menambahkan listener HTTPS.

## Development

Gunakan NODE_ENV=development. `npm run dev` membuka Vite pada 0.0.0.0:5173 dan API pada HOST:PORT; Ctrl+C menghentikan grup proses. Build shared dijalankan dulu; shared watcher menyediakan kontrak terbaru. Dev server untuk development, bukan untuk sesi ujian produksi.

## Akses LAN

1. Periksa IPv4 server dengan `ipconfig`, misalnya `192.168.1.10`. Gunakan DHCP reservation atau IP tetap sesuai administrasi jaringan.
2. Pastikan klien dan server satu LAN/VLAN yang diizinkan; nonaktifkan AP/client isolation hanya sesuai kebijakan jaringan.
3. Administrator membuka inbound TCP 3001 pada profil Private dan subnet lokal. Contoh PowerShell elevated (ganti path Node bila berbeda):

```powershell
New-NetFirewallRule -DisplayName 'KANZUS CBT LAN' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3001 -Profile Private -RemoteAddress LocalSubnet -Program 'C:\Program Files\nodejs\node.exe'
```

4. Klien mengakses `http://192.168.1.10:3001`, bukan localhost dan bukan 0.0.0.0. Development memakai port 5173 bila memang perlu diuji dari perangkat lain; buat rule terpisah sementara untuk 5173.
5. Tidak perlu membagikan port PostgreSQL 5432. Jangan membuat port-forward router ke internet.

Rule firewall di atas adalah instruksi operator; tidak diterapkan otomatis oleh proyek. Pengujian satu mesin tidak membuktikan akses dari perangkat Wi-Fi lain. Verifikasi klien nyata, subnet, firewall, dan isolasi AP sebelum dipakai.

Pada validasi 7 Desember 2026, Wi-Fi server beralamat `192.168.100.194` dengan profil **Public**; contoh rule Private saja tidak cocok dengan profil ini. Tidak perlu mengganti kategori jaringan secara otomatis. Script berikut mendukung profil saat ini sambil membatasi rule aplikasi ke executable Node, port 3001, interface fisik, dan LocalSubnet:

```powershell
# Tinjau tanpa perubahan, dari root proyek:
& .\scripts\Configure-LanFirewall.ps1 -WhatIf
# Terapkan dari PowerShell Administrator:
& .\scripts\Configure-LanFirewall.ps1
```

Script membuat/memperbarui dua rule bernama khusus proyek: `Kanzus-CBT-Application-LAN-Allow` dan `Kanzus-CBT-Database-Network-Block`. Rule kedua memblokir inbound TCP 5432 dari interface jaringan fisik, termasuk Wi-Fi/Ethernet, semua profil. Akses backend ke loopback tidak melalui interface fisik tersebut. Rule aplikasi lain tidak disentuh; allow Node existing yang lebih luas tidak otomatis dipersempit oleh rule proyek ini. Script memerlukan Windows Administrator dan tidak dijalankan oleh aplikasi pada startup. Dry run telah diuji; penerapan dan akses dari perangkat kedua harus diverifikasi terpisah.

PostgreSQL aktual saat audit mendengarkan `*`, jadi jangan menyebutnya loopback-only hanya karena DATABASE_URL berisi 127.0.0.1. Selain block firewall, operator dapat membatasi `listen_addresses='localhost'` di konfigurasi PostgreSQL lalu restart service pada waktu yang sesuai. Jangan membuka 5432 untuk siswa atau mengubah pg_hba.conf menjadi trust.

Dari perangkat kedua pada Wi-Fi yang sama, buka `http://192.168.100.194:3001`, `/api/health`, dan `/api/ready`; kedua status UI harus Terhubung dan endpoint status HTTP 200. Catat perangkat, waktu, dan IP sumber. Jika perangkat kedua Windows, `Test-NetConnection 192.168.100.194 -Port 5432` harus menghasilkan `TcpTestSucceeded: False`, sementara port 3001 berhasil. HTTP ke IP server dari komputer server sendiri bukan bukti pengujian lintas perangkat.

## Tes browser yang dapat diulang

`npm run test:browser` memerlukan hasil `npm run build`, `.env`, dan Microsoft Edge terinstal. Script memulai server production sendiri pada loopback port 3101, menjalankan Playwright headless, dan menghentikan proses miliknya setelah selesai. Screenshot desktop/mobile/tablet dan laporan JSON disimpan ke `.cache/browser` (diabaikan Git). PostgreSQL boleh unavailable untuk memverifikasi tampilan kegagalan nyata; tes ini tidak menggantikan gate koneksi database.

Jika port 3101 dipakai, set `$env:BROWSER_TEST_PORT='3103'`. Jika memakai Chrome terinstal, set `$env:BROWSER_CHANNEL='chrome'`. Tidak ada browser binary yang diunduh otomatis saat instalasi dependency. Tes menguji jaringan terputus dan respons schema tidak valid melalui intersepsi browser yang hanya berlaku selama tes; aplikasi runtime tetap mengambil status API nyata.

Tes regresi browser melalui IP LAN dari server sendiri (tetap bukan perangkat kedua):

```powershell
$env:BROWSER_TEST_HOST='0.0.0.0'
$env:BROWSER_TEST_ORIGIN='http://192.168.100.194:3101'
npm run test:browser
Remove-Item Env:BROWSER_TEST_HOST
Remove-Item Env:BROWSER_TEST_ORIGIN
```

Port 3101 adalah server uji sementara milik script dan ditutup otomatis. Script juga memastikan request awal aset/API tetap same-origin, sehingga regresi HTTPS upgrade atau hardcode localhost klien terdeteksi.

## Operasional

Fastify menyajikan static asset `apps/web/dist` dan API pada satu port di production. Tidak ada CDN/font remote. Log JSON dikirim ke stdout; pengelolaan rotasi log dan autostart service melalui Windows Task Scheduler/service wrapper menjadi tugas operator. Saat berjalan via Task Scheduler, set working directory root dan executable npm.cmd yang benar. Jangan menjalankan server aplikasi sebagai administrator.

Untuk penghentian, Ctrl+C/SIGINT atau SIGTERM menutup HTTP server dan pool. HTTP awal hanya untuk pengujian fondasi LAN; sebelum autentikasi dan data riil, siapkan TLS dengan sertifikat yang dipercaya klien, backup/restore teruji, role runtime minimum, dan kebijakan akses operator. FASE 0 bukan izin operasional ujian.

Troubleshooting: EADDRINUSE berarti port sudah dipakai, jangan mematikan proses milik aplikasi lain; ubah PORT dan API_PROXY_TARGET. Web produksi kosong/404 berarti belum build atau NODE_ENV salah. Status API gagal di development: cek API berjalan dan target proxy. Ready 503: cek DB sesuai DATABASE.md.

## Operasi authentication FASE 1

Migration 0001 menambah auth tables dan enum. Setelah upgrade, restart server hasil build; perubahan file dist tidak memperbarui modul yang sudah ada di memori proses Node. Tidak ada akun bawaan. Gunakan bootstrap interaktif untuk Super Admin pertama, lalu UI untuk akun/unit berikutnya. Role/user/session selalu dibaca dari PostgreSQL, sehingga edit/nonaktif/reset akun mencabut sesi tanpa restart server.

Untuk HTTPS: akhiri TLS pada endpoint yang dipercaya perangkat, pertahankan Host/Origin, set HTTP_LAN_MODE=false dan SESSION_COOKIE_SECURE=true. Cookie Secure pada HTTP biasa tidak akan dikirim browser dan login tidak dapat dipakai; jangan menyelesaikannya dengan mematikan CSRF atau menyimpan token di localStorage. Deployment HTTP LAN yang masih digunakan hanya mempunyai pengamanan aplikasi/cookie sesuai mode, bukan kerahasiaan transport jaringan. Lihat AUTHENTICATION.md.

Tes autentikasi terbaru menjalankan browser otomatis pada server, bukan perangkat LAN kedua. Pengujian LAN FASE 0 dikonfirmasi pengguna sebelum FASE 1; hasil autentikasi lintas perangkat/HTTPS fisik tidak diklaim telah diuji.

## Pembaruan testing FASE 1.7

Jangan menjalankan integration/browser dengan koneksi database operasional. Runner membutuhkan TEST_DATABASE_URL, allowlist target, dan privilege testing terpisah. Persiapkan melalui [TESTING.md](TESTING.md); panduan [Windows testing database](WINDOWS-TEST-DATABASE.md) harus ditinjau operator. Deployment aplikasi normal tidak berubah.


## Final readiness FASE 9

Untuk deployment HTTPS/online ikuti [ONLINE-DEPLOYMENT.md](ONLINE-DEPLOYMENT.md), contoh Caddy dan online.env di deploy/. TRUST_PROXY_LOOPBACK default false; opt-in true hanya dengan bind loopback, HTTP_LAN_MODE=false dan Secure cookie true. Tidak ada firewall/DNS/PG yang diubah oleh Cloud.

Sebelum penggunaan riil, selesaikan [RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md), [BACKUP-RESTORE.md](BACKUP-RESTORE.md) dan briefing empat role pada [OPERATIONS.md](OPERATIONS.md). Hasil Cloud tidak menggantikan Windows/Edge/perangkat/LAN/restore operasional. Belum ada release V1.0 atau izin GO produksi.

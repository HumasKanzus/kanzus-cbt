# KANZUS CBT

Computer Based Test untuk lingkungan pendidikan Kanzus Sholawat. Modular monolith React/TypeScript/Vite + Fastify + PostgreSQL/Drizzle, deployment Windows/LAN, npm workspaces. FASE 1 menyediakan authentication, role management, multi-unit authorization dan audit. FASE 2 belum dikerjakan.

## Instalasi Windows

Prasyarat: Node.js 24 LTS, npm 11+, PostgreSQL. Server aktual teruji PostgreSQL 19.0. Instal dependency memerlukan internet; runtime tidak memakai CDN/cloud. Jalankan dari root proyek:

```powershell
npm ci
# Hanya jika .env belum ada; jangan timpa konfigurasi yang telah diisi:
Copy-Item .env.example .env
```

Buat role/database mengikuti DATABASE.md, lalu isi DATABASE_URL pada .env. Jangan kirim password/connection string ke browser, Git atau log. Untuk HTTP LAN eksplisit, HTTP_LAN_MODE=true dan SESSION_COOKIE_SECURE=false; untuk HTTPS, false/true. Password dan cookie pada HTTP LAN tidak terenkripsi di jaringan, jadi siapkan HTTPS yang dipercaya sebelum kredensial/data riil dipakai pada jaringan yang dapat disadap.

```powershell
npm run db:check
npm run db:migrate
npm run admin:bootstrap
npm run dev
```

Bootstrap memakai terminal interaktif dengan password masked minimal 15 karakter; menolak jika Super Admin aktif sudah ada. **Tidak ada akun atau password default.** Buka http://localhost:5173/login. Setelah login Super Admin, daftarkan unit melalui Manajemen akun, lalu buat Admin Unit/Guru/Siswa. Password sementara wajib diganti sebelum akses lain.

## Build dan production lokal

```powershell
npm run typecheck
npm test
npm run test:integration
npm run build
npm run test:auth-browser
npm run test:browser
```

Set NODE_ENV=production pada .env atau sebagai environment proses, lalu `npm start`. Backend menyajikan web dan API pada satu origin, default http://localhost:3001/login. LAN memakai IP komputer server, **bukan localhost klien**. Alamat Wi-Fi saat validasi akhir 192.168.0.185 dapat berubah; lihat ipconfig. Firewall hanya mengizinkan aplikasi dan memblokir akses langsung PostgreSQL sesuai DEPLOYMENT.md.

Mode development memakai Vite 5173 dengan /api proxy ke API 3001. API_PROXY_TARGET loopback digunakan oleh proses server, bukan browser klien. Kembalikan NODE_ENV=development saat development. Di PowerShell yang memblokir npm.ps1, gunakan npm.cmd.

## Scripts

| Script | Fungsi |
| --- | --- |
| npm run dev | Build/watch shared, API dan Vite |
| npm run build | Build shared → API → web |
| npm run typecheck | Seluruh workspace, test TS dan Drizzle config |
| npm test | Unit/security tests dan regresi FASE 0 |
| npm run test:integration | PostgreSQL nyata, schema fixture terisolasi |
| npm run test:auth-browser | Edge: alur akun, empat role, admin/reset/profil/mobile; jalankan setelah build |
| npm run test:browser | Regresi status sistem FASE 0 |
| npm run db:generate | Generate SQL migration dari schema |
| npm run db:migrate | Terapkan migration tersimpan, tanpa auto-run saat startup |
| npm run db:check | SELECT 1 PostgreSQL nyata melalui Drizzle |
| npm run admin:bootstrap | Super Admin pertama, interaktif tanpa password di argumen/env |
| npm start | API hasil build; NODE_ENV=production menyajikan web |

## Struktur

```text
apps/web/          pages, components/ui, AuthProvider, API clients, styling
apps/api/src/      config, modules/system, modules/auth, db, lib, cli
apps/api/drizzle/  SQL migration + snapshot/jurnal
apps/api/test/     unit/security/regression tests
apps/api/integration/  PostgreSQL dan browser fixture terisolasi
packages/shared/  Zod schemas, types, kontrak HTTP/akun
storage/          imports, exports, reports, backups (tidak disajikan ke browser)
scripts/          browser smoke dan audit/konfigurasi firewall
```

Dokumentasi: [SRS](docs/SRS.md), [arsitektur](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [API](docs/API.md), [authentication/security](docs/AUTHENTICATION.md), [deployment](docs/DEPLOYMENT.md), [versi](docs/VERSIONS.md), [hasil FASE 1](docs/PHASE-1-STATUS.md), [histori FASE 0](docs/PHASE-0-STATUS.md).

## Testing terisolasi (FASE 1.7)

Pengujian database/browser wajib menggunakan `TEST_DATABASE_URL` dan allowlist identitas/privilege terverifikasi, tanpa fallback ke database aplikasi. Hasil baru berada di `.cache/verification/<run-id>/`; bukti historis tidak ditimpa. Baca [panduan testing](docs/TESTING.md) sebelum menjalankan perintah pengujian lama. [Provisioning database testing Windows](docs/WINDOWS-TEST-DATABASE.md) disediakan untuk review operator, bukan dijalankan otomatis.

## FASE 2 — Academic Master Data

Menu akademik menyediakan tahun ajaran/semester, kelas, siswa dan histori penempatan, guru, mata pelajaran, penugasan eksplisit, serta import .xlsx dengan preview dan password awal unik. Gunakan unit aktif dari sidebar. [Panduan praktis dan batas](docs/PHASE-2-STATUS.md).

Tes tambahan: `npm run test:academic` dan `npm run test:academic-browser`, menggunakan database testing terpisah/safety guard existing. Migration 0002 hanya diterapkan ke operasional setelah review dan backup; tidak dijalankan otomatis saat startup.

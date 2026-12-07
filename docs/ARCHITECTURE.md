# Arsitektur

## Keputusan

Modular monolith dengan npm workspaces; folder workspace saat ini adalah root `kanzus-cbt`, tanpa direktori pembungkus tambahan. Satu proses API untuk semua modul. Database hanya diakses backend. Tidak ada Redis, cloud, Docker wajib, atau microservices.

```text
Browser LAN
  development → Vite :5173 → /api proxy → Fastify :3001
  production  → Fastify :3001 → static web + /api
                                          ↓
                                   Drizzle → PostgreSQL
```

Satu origin di produksi menyederhanakan LAN dan mencegah hardcode IP di bundle. `.env` server berada di root dan tidak pernah dikirim ke browser. Hanya variabel `VITE_*` boleh menjadi konfigurasi publik di masa depan; tidak ada secret memakai prefix tersebut.

## Batas tanggung jawab

| Lokasi | Tanggung jawab |
| --- | --- |
| `apps/api/src/config` | Load `.env`, validasi konfigurasi startup |
| `apps/api/src/app.ts` | Komposisi Fastify, CORS, security headers, modul, static production |
| `apps/api/src/server.ts` | Lifecycle listen/shutdown dan koneksi pool |
| `apps/api/src/modules/system` | Route HTTP dan service liveness/readiness |
| `apps/api/src/db` | Client/pool Drizzle, schema, migration/check CLI |
| `apps/api/src/lib` | Error handling lintas modul |
| `apps/api/drizzle` | SQL migration dan snapshot hasil generator |
| `apps/web/src/pages` | Komposisi halaman |
| `apps/web/src/hooks` | Lifecycle pemeriksaan status, timeout, cancellation |
| `apps/web/src/lib` | API client, schema parsing, utilitas styling |
| `apps/web/src/components/ui` | Komponen shadcn/ui yang dimiliki source repo |
| `packages/shared/src` | Kontrak Zod, type inference; tanpa akses database |
| `storage/*` | Lokasi file runtime masa depan; tidak disajikan sebagai static web |

Business logic system tidak terikat HTTP; akses DB diinjeksi ke service. Modul bisnis baru kelak memisahkan routes/service/repository, menggunakan transaksi dan tenant scope eksplisit. FASE 0 menyediakan registry unit; FASE 1 menambahkan user, membership, session, limiter dan audit. Scope tenant diperiksa AuthService dari role/keanggotaan database, bukan input role client.

## Keamanan dan operasi

CORS menggunakan origin eksplisit tanpa credentials lintas origin, dengan method GET/POST/PUT/PATCH. Cookie auth tetap same-origin. CORS bukan autentikasi atau pembatas jaringan. Helmet, payload limit 1 MiB, logging JSON Pino bawaan Fastify, error sanitization, query timeout 2 detik dan pool maksimum 10 tersedia. Endpoint sistem menolak query parameter tidak dikenal melalui Zod. Header cache API `no-store`. Token/cookie di header direduksi dari log. Request body dan connection string tidak dicatat aplikasi.

Mode transport dinyatakan eksplisit melalui `HTTP_LAN_MODE` (schema default false). Opt-in true dipakai untuk server HTTP LAN fase ini agar CSP tidak mengalihkan aset IP lokal ke HTTPS yang belum disediakan; hanya upgrade-insecure-requests dan HSTS yang diubah dalam mode tersebut. Mode false mempertahankan header HTTPS bawaan. Ini tidak mengubah batas web/API/database dan harus dikembalikan false saat TLS diterapkan.

Readiness boleh gagal tanpa menghentikan liveness, sehingga UI tetap dapat menerangkan kondisi database. Tidak ada auto-migration pada startup atau auto-restart tanpa batas. Default request ID dihasilkan Fastify, dikembalikan pada error untuk korelasi log.

FASE 1 menyajikan SPA entry untuk path frontend yang dikenal: /login, /units, /dashboard, /profile, /settings, /accounts, /audit. Route API/aset tidak dikenal tetap 404 JSON; tidak ada wildcard fallback yang menyamarkan error API. React Router memberi guard tambahan; otorisasi sesungguhnya tetap backend.

UI memakai font sistem agar offline. Tailwind v4 menggunakan plugin Vite dan token CSS; `components.json`, alias `@/`, utilitas `cn`, dan Button pola shadcn/ui disiapkan manual mengikuti panduan resmi. Tidak perlu instal seluruh katalog komponen.

Rujukan resmi: [Fastify](https://fastify.dev/docs/latest/Guides/Getting-Started/), [Tailwind/Vite](https://tailwindcss.com/docs/installation/using-vite), [shadcn/Vite](https://ui.shadcn.com/docs/installation/vite), [Drizzle](https://orm.drizzle.team/docs/get-started/postgresql-new).

## Modul authentication FASE 1

apps/api/src/modules/auth memisahkan routes (HTTP, cookie/Origin/CSRF guards), service (policy, scope, lifecycle), repository (Drizzle/query/transaksi), dan password (scrypt bounded concurrency). Middleware scoped memuat session tiap request; service guards menegakkan identitas, kewajiban ganti password, role dan unit. Database menjadi satu-satunya sumber otoritas. Mutasi security-sensitive memakai transaksi dan advisory lock untuk konsistensi lintas proses.

AuthProvider frontend menyimpan identitas/CSRF hanya di memori, mengambil status dari server, dan mendeduplikasi refresh session. Tidak ada auth token di localStorage. Identitas di UI bukan sumber authorization. Rincian security dan tradeoff HTTP LAN ada di AUTHENTICATION.md.

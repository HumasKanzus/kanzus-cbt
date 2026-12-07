# Teknologi dan versi

Diperiksa melalui `npm view <paket> version` pada 7 Desember 2026 sebelum instalasi. Hasil registry awal disimpan di REGISTRY-VERSIONS.json (latest yang tersedia saat audit, bukan daftar versi terpilih). Versi dipin tepat di package.json, resolusi transitif direkam package-lock.json. Node runtime teruji 24.21.0 dan npm 11.19.0. @types/node sengaja mengikuti major runtime 24, bukan latest major 26.

| Paket | Versi terpilih |
| --- | --- |
| `@fastify/cors` | 11.4.3 |
| `@fastify/helmet` | 13.2.1 |
| `@fastify/static` | 11.0.0 |
| `@radix-ui/react-slot` | 1.5.2 |
| `@tailwindcss/vite` | 4.3.5 |
| `@types/node` | 24.19.4 |
| `@types/pg` | 8.23.1 |
| `@types/react` | 19.3.3 |
| `@types/react-dom` | 19.3.0 |
| `@vitejs/plugin-react` | 6.3.1 |
| `class-variance-authority` | 0.7.1 |
| `clsx` | 2.1.1 |
| `concurrently` | 10.1.0 |
| `dotenv` | 18.0.10 |
| `drizzle-kit` | 0.31.11 |
| `drizzle-orm` | 0.45.4 |
| `fastify` | 5.12.8 |
| `lucide-react` | 1.88.0 |
| `pg` | 8.23.1 |
| `react` | 19.3.1 |
| `react-dom` | 19.3.1 |
| `react-router-dom` | 7.18.7 |
| `tailwind-merge` | 3.7.3 |
| `tailwindcss` | 4.3.5 |
| `tsx` | 4.23.15 |
| `tw-animate-css` | 1.4.0 |
| `typescript` | 7.0.2 |
| `vite` | 8.4.1 |
| `zod` | 4.6.7 |

Playwright **1.65.2** ditambahkan sebagai devDependency untuk browser smoke test, setelah diperiksa melalui registry. Browser test memakai Microsoft Edge terpasang, tidak mengunduh Chromium otomatis.

PostgreSQL aktual saat validasi akhir 7 Desember 2026: **19.0**, terpasang oleh operator, koneksi/migration/struktur berhasil diuji. Panduan awal menggunakan baseline 17/18; validasi ini tidak mengganti versi server. shadcn/ui adalah source komponen Button + components.json, bukan library runtime versi monolitik. Implementasi manual berbasis panduan resmi Vite/new-york dan Radix Slot.

Kompatibilitas diperiksa melalui engines/peerDependencies registry: Vite 8 + plugin React 6; Fastify 5 + plugin official kompatibel; Node 24 memenuhi engines Vite. TypeScript strict seluruh workspace dan build menjadi bukti kompatibilitas source.

Override terarah `@esbuild-kit/core-utils → esbuild 0.25.12` mengatasi GHSA-67mh-4wv8-2f99 pada dependensi transitif drizzle-kit stable; bukan downgrade Drizzle atau upgrade beta. Migration generator dan tes dijalankan ulang setelah override. Jangan hapus override sebelum upstream memperbaiki rantai dependency dan audit diperiksa ulang.

Sumber: [npm registry](https://registry.npmjs.org/), [Fastify static compatibility](https://github.com/fastify/fastify-static#compatibility), [advisory esbuild](https://github.com/advisories/GHSA-67mh-4wv8-2f99), [PostgreSQL Windows](https://www.postgresql.org/download/windows/).

## Tambahan FASE 1

@fastify/cookie **11.1.5** diperiksa melalui registry dan matriks kompatibilitas resmi (>=10 mendukung Fastify 5), dipin di workspace API dan lockfile. Hashing menggunakan crypto.scrypt bawaan Node 24; tidak menambah native hashing dependency atau Redis. React/Vite/Drizzle/Zod dan arsitektur tetap. Audit npm setelah instalasi melaporkan 0 kerentanan pada saat validasi; bukan jaminan semua risiko aplikasi.

# Software Requirements Specification — FASE 0 dan FASE 1

## Tujuan dan batas

KANZUS CBT mendukung unit pendidikan Kanzus Sholawat melalui browser komputer, laptop, tablet, dan smartphone di LAN/Wi-Fi. Server target Windows, Core i9, RAM 16 GB, SSD 1 TB. GPU tidak dibutuhkan runtime aplikasi.

Role: SUPER_ADMIN, ADMIN_UNIT, TEACHER, STUDENT. FASE 0 ditutup berdasarkan konfirmasi pengguna pada instruksi FASE 1. Implementasi authentication dan role management dijelaskan di AUTHENTICATION.md. Tidak ada fitur FASE 2.

## Kebutuhan fase ini

- Monorepo npm workspaces: web, API, shared.
- React/TypeScript/Vite, Tailwind, komponen sumber shadcn/ui, React Router.
- Fastify REST API, Zod, logging terstruktur dan error handler terpusat.
- PostgreSQL terpusat diakses hanya API menggunakan Drizzle.
- Environment tervalidasi, migration berversi, dokumentasi Windows/LAN.
- UI navy/putih: halaman awal dan konektivitas nyata; pemeriksaan ulang berfungsi.
- Liveness HTTP 200 terpisah dari readiness database HTTP 200/503.
- Status sistem tetap publik dan nyata. FASE 1 menambahkan login serta dashboard identitas/scope yang mengambil data backend, tanpa statistik ujian rekaan.

## Kebutuhan nonfungsional

- TypeScript strict, kontrak bersama tervalidasi pada konsumen web.
- Tidak mengirim secret atau error driver ke browser. Tidak menyimpan password pengguna.
- Runtime tidak memerlukan internet, font eksternal, Redis, microservices, atau cloud.
- Status sistem punya batas waktu; database pool dibatasi dan ditutup saat shutdown.
- UI responsif, keyboard focus terlihat, label pemeriksaan memakai live region, animasi menghormati reduced motion.
- Belum ada SLA atau jaminan jumlah peserta serentak; benchmark beban ujian berada di fase implementasi ujian.

## Acceptance gate

Struktur, development web/API, koneksi PostgreSQL nyata, konfigurasi dan penerapan Drizzle migration, health, web→API, typecheck, build, serta langkah instalasi harus lolos sebelum FASE 0 SELESAI. Tes dengan database stub tidak memenuhi gate koneksi nyata. Bukti dan kendala dicatat di PHASE-0-STATUS.md.

## Kebutuhan FASE 1

Login/logout, hashing scrypt, session server PostgreSQL dengan cookie HttpOnly/SameSite dan Secure sesuai deployment, identitas aktif, backend guards, RBAC, keanggotaan multi-unit, NIS unik per unit, CRUD akun tanpa penghapusan akun, aktivasi/nonaktivasi, ganti/reset password, CSRF, limiter login, dan audit. Halaman login, pemilihan unit, dashboard empat role, profil, pengaturan, manajemen akun serta audit tersedia. Batas dan matriks kewenangan ada di AUTHENTICATION.md.

Acceptance: login/logout dan rotasi/revokasi session, empat role, penolakan lintas unit, anti-escalation, reset/ganti password, audit, typecheck, test dan build harus terbukti. Pengujian memakai PostgreSQL nyata dalam schema fixture terisolasi. Tidak ada auto-account lemah di produksi. Status dan batas bukti ada di PHASE-1-STATUS.md.

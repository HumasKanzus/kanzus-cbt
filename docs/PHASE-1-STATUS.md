# Laporan FASE 1 — Authentication & Role Management

## Validasi MVP terbaru — 8 Desember 2026

**READY FOR FASE 2 REVIEW.** Fungsi utama FASE 1 dan pengujian kritis lolos; integrasi Git dan dimulainya FASE 2 tetap menunggu persetujuan pengguna. Hasil historis di bawah dipertahankan sebagai catatan, bukan jumlah test terbaru.

- Perbaikan Windows ESM sudah diterapkan: dua preload pada `apps/api/integration/support/server.ts` memakai file URL `.href`. Database safety guard, identity nonce, dan cleanup tetap aktif. Tiga regression test tambahan berada di `apps/api/test/remediation.test.ts`.
- Pengujian ulang aktual pada Windows, Node 24.21.0, PostgreSQL testing 19.0 dan Microsoft Edge 158.0.4370.61, pukul 05:14–05:15 WIB (UTC+07): unit/safety **37/37**, database isolation **1/1 composite**, integration **33/33 termasuk parent (32 skenario)**, Edge production **16/16**, Edge development **16/16**, regresi browser FASE 0 **7/7**. Typecheck, production build, dan diff check seluruhnya exit 0.
- Authentication, session, empat role, manajemen akun, aktivasi/nonaktivasi, reset/ganti password, audit, penolakan privilege escalation, CSRF, limiter login, NIS per unit, dan isolasi lintas unit tercakup dalam suite yang lolos.
- Dedicated cluster yang sudah tersedia digunakan: `kanzus_cbt_test`, runner `kanzus_test`, loopback port 55432. Guard memverifikasi identitas dan privilege sebelum query testing. Tidak ada provisioning ulang atau automated testing ke database operasional. Fixture schema dan tabel aplikasi testing sebelum/sesudah masing-masing **0**. `.env` operasional tidak berubah; kredensial testing hanya berada di environment proses dan telah dibersihkan.
- Ringkasan/log lokal: `.cache/mvp-phase1-20261208-051441/summary.json` dan log suite dalam direktori yang sama. Artefak ini diabaikan Git; tidak dibuat ZIP atau audit tambahan. Tidak ditemukan critical bug yang menghalangi fitur FASE 1 dalam pengujian tersebut. Bug ESM sebelumnya sudah diperbaiki; tidak diperlukan perubahan business logic baru.
- Hasil ini bukan uji 180 peserta serentak atau uji autentikasi pada perangkat LAN fisik kedua. Uji beban, autosave/recovery jawaban, timer server, submission idempotent, grading, kompatibilitas smartphone nyata, backup/restore dan simulasi ujian menjadi prioritas fase ujian sebelum penggunaan ujian riil. Panduan backup dasar tetap di `DATABASE.md`; restore belum diuji pada run ini. Deployment tetap LAN; jangan membuka aplikasi ke internet tanpa pengamanan deployment yang memadai.
- Branch lokal `fix/windows-esm-preload`; patch belum di-commit. Tidak melakukan commit, push, merge, atau memulai FASE 2.

## Status: SELESAI — implementasi dan pengujian, menunggu persetujuan pengguna

Tanggal: **7 Desember 2026**, Windows, Node.js 24.21.0, PostgreSQL 19.0. FASE 0 ditutup berdasarkan konfirmasi eksplisit pengguna saat memulai fase ini. FASE 2 tidak dikerjakan.

## Hasil

| Kriteria | Hasil dan bukti |
| --- | --- |
| Login/logout | Lolos API dan browser; login merotasi session, logout mencabut record server dan clear cookie |
| Hashing | Scrypt N=131072/r=8/p=1, salt acak, verifikasi timing-safe; dua salt untuk password sama diuji |
| Session server | Cookie opaque HttpOnly/Lax; hash token pada PostgreSQL; expiry, forged token, session lama dan cookie Secure diuji |
| Empat role | SUPER_ADMIN, ADMIN_UNIT, TEACHER, STUDENT diuji pada API dan dashboard browser |
| RBAC | Guru/siswa ditolak dari akun/audit; payload/header role client tidak memberi akses |
| Isolasi unit | Scope dibaca dari keanggotaan DB; request dan reset lintas unit ditolak; Super Admin dapat lintas unit |
| Identitas siswa/guru | Siswa hanya mendapatkan NIS sendiri pada unitnya; guru daftar penugasan sendiri; belum ada resource akademik FASE 2 |
| NIS | Duplicate dalam unit 409; NIS yang sama pada unit berbeda diperbolehkan dan diuji |
| Manajemen akun | Buat/edit/aktif/nonaktif/reset; seluruhnya divalidasi backend dan diuji API/browser |
| Anti-escalation | Admin Unit tidak bisa membuat admin, mengubah hak sendiri, atau mengelola akun bersama di luar cakupan; perubahan dua Super Admin bersamaan tetap menyisakan satu aktif |
| Reset/ganti password | Reset hanya pengelola berwenang; wajib ganti sebelum fitur lain; current password diverifikasi; sesi lama dicabut; password lama ditolak |
| CSRF/Origin | Wajib untuk semua mutation termasuk login/logout; missing token/origin salah ditolak; mutation terautentikasi juga diuji |
| Login limiter | UPSERT PostgreSQL; 10 percobaan per username dan 50 per IP/15 menit, persist lintas session; penolakan dan audit diuji |
| Audit | Login, logout, gagal login, rate limit, perubahan akun/profil/password/unit/bootstrap; scope Admin Unit diuji |
| Typecheck/build | Lolos seluruh workspace, konfigurasi Drizzle dan integration tests; build web/API/shared berhasil |

## Pengujian aktual

- `npm run db:migrate`: migration 0001 berhasil; dijalankan kedua kali tetap berhasil, jurnal menjadi dua entry total bersama migration FASE 0.
- Audit SQL: migration baru hanya menambah enum/tabel/constraint/index. Tidak menghapus education_units atau data lama.
- `npm run typecheck`: exit 0.
- `npm test`: **11/11** unit/security/regression tests lolos.
- `npm run test:integration`: **32 skenario** terhadap PostgreSQL nyata lolos (output Node menghitung **33 tests** termasuk parent test). Mencakup bootstrap policy, concurrency dua Super Admin, session/cookie/CSRF, role, unit, NIS, reset/password dan audit. [Bukti integrasi](verification/phase1-integration.json).
- `npm run build`: exit 0; bundle validation/runtime dipisah, tanpa warning chunk >500 kB pada build final.
- `npm run test:auth-browser`: **16/16 pemeriksaan production** lolos. Alur nyata login, unit, buat/edit aktif/nonaktif, reset, audit, password sementara, profil, route guard, empat role, logout, mobile/tablet/desktop dan localStorage kosong. [Bukti production browser](verification/phase1-browser.json).
- Mode development Vite proxy/API: **16/16 pemeriksaan browser** lolos, termasuk login/CSRF/reset/password. Setelah satu timeout navigasi awal, helper tes disinkronkan terhadap respons login serta diberi diagnosis kode error tanpa kredensial; alur development diulang **tiga kali berturut-turut**, semua lolos. Ini bukti pengulangan, bukan jaminan semua kondisi jaringan/browser. [Bukti development browser terakhir](verification/phase1-browser-development.json).
- `npm run test:browser`: **7/7 regresi status sistem FASE 0** lolos.
- `npm audit`: **0 vulnerabilities** pada dependency saat diperiksa; bukan audit keamanan menyeluruh atau penetration test.
- Struktur database utama terverifikasi: education_units, auth_users, auth_memberships, auth_sessions, auth_throttle, auth_audit_logs, enum user_role, FK/index/unique constraints. Jumlah unit produksi tetap **0** sebelum/sesudah migration; akun produksi **0**, karena tidak dibuat akun bawaan. Jurnal Drizzle **2**. Schema fixture tersisa **0** setelah tes. [Bukti database](verification/phase1-database.json).

Test integrasi dan browser membuat schema phase1_test_<acak> tersendiri memakai migration yang sama dengan enum/FK diarahkan ke schema fixture; semua akun/password test acak hanya berada di schema tersebut. Cleanup menghapus hanya schema milik test, tidak menghapus tabel/data produksi.

## Perubahan source dan keputusan

- `packages/shared/src/auth.ts`: kontrak Zod input/output dan role.
- `apps/api/src/modules/auth`: middleware scoped pada routes, service policy/session, repository Drizzle, hashing dan bootstrap service.
- `apps/api/src/db/schema.ts` dan `apps/api/drizzle/0001_mysterious_liz_osborn.sql`: persistence tambahan tanpa mengubah migration awal.
- `apps/api/src/cli/bootstrap-admin.ts`: bootstrap operator interaktif dengan input masked, tanpa password argumen/environment.
- `apps/web/src/hooks/use-auth.tsx`: session/CSRF di memori, request same-origin, deduplikasi refresh.
- `apps/web/src/pages`: login, unit, dashboard, profil, settings, accounts, audit. Guard frontend melengkapi backend; tidak menjadi sumber izin.
- Role tunggal per akun dengan banyak membership; username unik global, NIS unik per unit. Admin Unit tidak mengubah akun bersama yang menyentuh unit di luar seluruh cakupannya.
- Penugasan guru pada fase ini adalah metadata identitas per membership. Tidak ada fitur kelas/ujian/nilai FASE 2 yang dibuat atau diklaim teruji.
- Password recovery berupa reset administrator berwenang, tanpa email/cloud/link palsu. Minimal password 15 karakter, session default 8 jam.
- Dependency baru hanya @fastify/cookie 11.1.5. Tidak ada Redis, JWT/localStorage, microservices, atau perubahan arsitektur utama.

## Aplikasi yang dijalankan

Proses production lama direstart dengan backend hasil build FASE 1, NODE_ENV=production, HOST=0.0.0.0, port 3001. Saat validasi, alamat Wi-Fi **192.168.0.185**. Dari komputer server melalui alamat tersebut: /login dan SPA /accounts HTML 200; health/readiness 200, database connected; session anonim 200 dengan cookie HttpOnly/Lax dan CSRF; API me/accounts/audit tanpa login 401. HTML shell boleh publik; data dan tindakan akun tetap dilindungi API. [Bukti smoke production](verification/phase1-production-smoke.json).

Server production dibiarkan aktif untuk review pengguna. Proses development/browser/fixture sementara dihentikan. Alamat DHCP dapat berubah. Tidak ada perubahan firewall atau pembukaan port database pada FASE 1.

## Inisialisasi dan batas verifikasi

1. Operator perlu menjalankan **npm run admin:bootstrap** pada PowerShell interaktif untuk membuat Super Admin produksi pertama. Password ditentukan operator sendiri dan tidak dicatat. Policy/bootstrap hashing/transaksi/audit diuji terhadap PostgreSQL fixture; input terminal masked ditinjau source, bukan diklaim telah diuji manusia pada terminal produksi. Tidak ada akun default yang dapat diberikan untuk login.
2. Deployment saat ini **HTTP LAN eksplisit**: HTTP_LAN_MODE=true dan SESSION_COOKIE_SECURE=false. Flag Secure untuk konfigurasi HTTPS diuji pada header, tetapi TLS/proxy/certificate fisik belum disiapkan atau diuji end-to-end. HTTP tidak mengenkripsi password/cookie di jaringan. Gunakan HTTPS tepercaya sebelum kredensial/data riil di jaringan yang dapat disadap; panduan ada di AUTHENTICATION.md.
3. Browser auth diuji otomatis pada komputer server, bukan login dari perangkat LAN fisik kedua. Pengujian LAN/firewall FASE 0 dikonfirmasi selesai oleh pengguna; tidak diklaim sebagai uji autentikasi lintas perangkat FASE 1.
4. Belum dilakukan penetration test independen, uji beban peserta, backup/restore, MFA, password reset email, autostart service atau otorisasi resource akademik yang belum ada. Hal-hal tersebut tidak dibuat sebagai fitur palsu.

FASE 1 memenuhi kriteria fungsi dan pengujian yang diminta. Langkah berikutnya adalah bootstrap operator dan review/persetujuan pengguna; **jangan mulai FASE 2 tanpa persetujuan**.

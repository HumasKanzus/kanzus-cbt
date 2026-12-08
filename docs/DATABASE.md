# PostgreSQL dan Drizzle

Validasi aktual 7 Desember 2026 menggunakan PostgreSQL **19.0** yang telah dipasang operator (service postgresql-x64-19). db:check dan migration dua kali berhasil; struktur tabel, constraint, index dan hash jurnal cocok. Role aplikasi bukan superuser dan tidak memiliki CREATEDB/CREATEROLE. Tidak ada perubahan versi server oleh aplikasi. Petunjuk instalasi 17/18 di bawah adalah panduan awal, bukan klaim versi server saat ini.

Temuan jaringan: konfigurasi aktual listen_addresses=* dan listener port 5432 pada 0.0.0.0/::. DATABASE_URL backend memakai loopback, tetapi itu tidak membatasi listener PostgreSQL. Terapkan pembatasan melalui administrasi PostgreSQL atau block firewall sesuai DEPLOYMENT.md dan buktikan port 5432 tidak dapat diakses dari perangkat siswa.

## Persiapan Windows

Gunakan PostgreSQL 18.x atau 17.x dengan patch terbaru yang didukung lingkungan Windows Anda. Unduh melalui [halaman resmi Windows](https://www.postgresql.org/download/windows/). Installer mencakup server dan alat administrasi. Instalasi service sistem memerlukan hak administrator; dependency npm tidak memasang server PostgreSQL.

Pilih port 5432, simpan password administrator sendiri. Untuk server satu mesin, biarkan PostgreSQL mendengarkan loopback saja; jangan buka 5432 ke LAN. Start service PostgreSQL melalui Services Windows. Lokasi umum psql: `C:\Program Files\PostgreSQL\18\bin\psql.exe`.

Masuk melalui SQL Shell (psql) atau executable dengan `-U postgres`, lalu jalankan sebagai administrator database:

```sql
CREATE ROLE kanzus_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password kanzus_app
CREATE DATABASE kanzus_cbt OWNER kanzus_app;
REVOKE ALL ON DATABASE kanzus_cbt FROM PUBLIC;
GRANT CONNECT ON DATABASE kanzus_cbt TO kanzus_app;
\connect kanzus_cbt
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO kanzus_app;
```

`\password` dan `\connect` adalah perintah psql; bila menggunakan pgAdmin, set password melalui dialog role dan pindah database melalui koneksi UI. Role pemilik DB dipakai untuk migration dan runtime fase fondasi; sebelum menyimpan data riil, pisahkan role migrator dengan DDL dan role runtime dengan DML minimum.

## Environment

Salin `.env.example` menjadi `.env` di root. Isi:

```dotenv
DATABASE_URL=postgresql://kanzus_app:YOUR_URL_ENCODED_PASSWORD@127.0.0.1:5432/kanzus_cbt
```

Password harus di-percent-encode bila memiliki `@`, `:`, `/`, `#`, `%`, dan karakter khusus URL lain. Jangan kirim `.env` ke Git atau pengguna browser. Aplikasi tidak mempunyai password bawaan untuk akun pengguna.

```powershell
npm run db:check
npm run db:migrate
```

`db:check` benar-benar menjalankan SELECT 1 melalui Drizzle; kegagalan menghasilkan exit code 1. `db:migrate` menerapkan SQL berversi dan menyimpan jurnal di schema `drizzle`. Menjalankannya lagi tidak mengulang migration yang telah diterapkan. Jangan mengedit migration yang sudah pernah diterapkan pada lingkungan bersama.

## Schema awal

`education_units`: UUID primary key, code unik varchar(32), name varchar(160), active boolean default true, created_at timestamptz. Tidak ada seed atau data sekolah rekaan. UUID menggunakan fungsi PostgreSQL `gen_random_uuid()`; PostgreSQL 17/18 menyediakannya tanpa extension tambahan.

FASE 1 menambah tabel authentication di bawah. Belum ada tabel soal, jawaban, kelas atau ujian.

## Perubahan schema

Ubah `apps/api/src/db/schema.ts`, jalankan `npm run db:generate`, tinjau SQL dan snapshot di `apps/api/drizzle`, backup DB sebelum menerapkan ke lingkungan bersama, lalu `npm run db:migrate`. Dilarang memakai schema push tanpa peninjauan sebagai pengganti migration produksi. Rollback dilakukan melalui migration perbaikan atau restore backup yang sudah diuji, bukan menghapus jurnal.

## Troubleshooting

- `psql` tidak dikenali: gunakan path absolut executable atau tambah folder bin ke PATH.
- Connection refused: service belum aktif, host/port berbeda, atau koneksi diblokir.
- Authentication failed: periksa role, password URL encoding dan metode `pg_hba.conf`.
- Permission denied saat migrate: pastikan role memiliki database dan CREATE pada schema terkait.
- API health 200 tetapi ready 503: API hidup, PostgreSQL gagal probe. Jangan menganggap health membuktikan koneksi DB.

Backup/restore sebelum penggunaan data riil: `pg_dump -Fc -U kanzus_app -h 127.0.0.1 -d kanzus_cbt -f storage/backups/kanzus-cbt.dump`; simpan salinan di media terpisah. Uji restore ke database terpisah dengan `pg_restore`. Script backup otomatis, kebijakan retensi, dan uji restore belum termasuk implementasi FASE 0.

## Schema FASE 1

Migration 0001_mysterious_liz_osborn.sql hanya menambah enum/tabel/constraint/index, tanpa DROP atau penghapusan data pendidikan.

| Tabel | Fungsi dan constraint |
| --- | --- |
| auth_users | UUID, username unique lowercase, display_name, scrypt password_hash, enum role, active, must_change_password, timestamps |
| auth_memberships | PK user_id/unit_id, FK user/unit, NIS nullable, assignments JSON string array, active |
| auth_sessions | SHA-256 token PK, FK user nullable (anonymous), FK selected_unit nullable, expiry/created_at; index user/expiry |
| auth_throttle | Hash key PK, attempts, window_end; UPSERT atomik |
| auth_audit_logs | UUID, FK actor/target/unit, event/outcome/IP/request_id/time; index unit/time |

Index unique auth_memberships_unit_nis_unique adalah (unit_id, nis) WHERE nis IS NOT NULL. NIS siswa wajib pada service/schema input dan dapat sama di unit berbeda. NIS yang tersimpan pada membership nonaktif tetap dicadangkan; tidak otomatis dilepas agar identitas lama tidak diambil akun lain. Assignment hanya label penugasan guru, bukan resource kelas/ujian FASE 2.

Penghapusan akun/unit tidak disediakan. Menghapus keanggotaan lewat form menonaktifkan row lama; upsert mengaktifkan/memperbarui pasangan yang sama. Session boleh dihapus saat logout/revokasi/expired. Audit tetap disimpan. FK memakai NO ACTION; tidak ada cascade penghapusan data produksi.

Role superuser PostgreSQL tidak diperlukan aplikasi. Bootstrap memakai role aplikasi dan transaksi; perintah npm run admin:bootstrap dijalankan operator lokal dengan password masked. Tes membuat dan menghapus hanya schema phase1_test_<acak> milik pengujian. Bukti migration aktual dan row count ada di PHASE-1-STATUS.md.


## Final readiness FASE 9

Tidak ada migration atau perubahan schema baru. Panduan backup/restore lengkap tersedia di [BACKUP-RESTORE.md](BACKUP-RESTORE.md); Cloud melakukan pg_dump/pg_restore custom pada schema disposable dan membandingkan seluruh31 tabel, bukan mengakses DB sekolah. Full database/roles/ACL/config restore tetap perlu dilakukan pada instance validation lokal. Pemisahan role runtime/migrator dan privilege efektif termasuk PUBLIC dijelaskan pada [ONLINE-DEPLOYMENT.md](ONLINE-DEPLOYMENT.md); tidak ada privilege operasional yang diubah.

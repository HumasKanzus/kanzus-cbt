# PostgreSQL 19 testing cluster dedicated — Windows

**Status seluruh prosedur Windows: NOT RUN.** Dokumen untuk review operator; tidak dijalankan dari Cloud. Cluster operasional port 5432 tidak diubah. Jangan membuka port testing ke LAN/internet, memakai trust, mengubah firewall, atau menjalankan migration di cluster operasional.

## 1. Identifikasi dan hak akses

Gunakan binary PostgreSQL 19 yang sudah tersedia. Proses testing manual dapat berjalan sebagai akun Windows biasa yang memiliki hak tulis direktori testing. Administrator PostgreSQL khusus cluster testing diperlukan untuk SQL provisioning. Administrator Windows diperlukan hanya bila membuat service Windows, mengatur ACL/direktori terlindungi, atau memenuhi kebijakan OS. Tidak perlu menggunakan Administrator Windows untuk mengubah cluster operasional.

Contoh PowerShell; sesuaikan path setelah review. Variabel sengaja membedakan binary bersama dan data testing:

```powershell
$testPgBin = 'C:\Program Files\PostgreSQL\19\bin'
$testRoot = 'C:\KanzusTesting\PG19'
$testData = Join-Path $testRoot 'data'
$testLog = Join-Path $testRoot 'postgres-testing.log'
$testPort = 55432
& (Join-Path $testPgBin 'postgres.exe') --version
& (Join-Path $testPgBin 'initdb.exe') --version
& (Join-Path $testPgBin 'pg_ctl.exe') --version
```

Pastikan versi 19 dan executable berasal dari instalasi tepercaya. Jangan menunjuk data directory service operasional. Catat path/service/data directory operasional secara read-only agar tidak tertukar; jangan menampilkan password/connection string.

## 2. Konflik port, direktori dan ACL

```powershell
Get-NetTCPConnection -LocalPort $testPort -ErrorAction SilentlyContinue
Test-Path $testRoot
Test-Path $testData
```

Jika port dipakai atau direktori target sudah ada, STOP dan identifikasi pemiliknya. Jangan menghentikan listener lain atau menghapus direktori. Pastikan path testing berbeda dari data directory operasional. Pilih akun OS khusus bila kebijakan mengharuskan; batasi akses direktori hanya operator/akun proses testing dan administrator sesuai kebijakan, bukan Everyone. Review ACL sebelum menyimpan data maupun password.

Setelah dipastikan belum ada dan disetujui, buat direktori root testing:

```powershell
New-Item -ItemType Directory -Path $testRoot -ErrorAction Stop
```

## 3. Inisialisasi cluster testing saja

```powershell
& (Join-Path $testPgBin 'initdb.exe') -D $testData -U kanzus_test_admin --encoding=UTF8 --auth-local=scram-sha-256 --auth-host=scram-sha-256 --pwprompt
if ($LASTEXITCODE -ne 0) { throw 'Inisialisasi testing gagal; jangan lanjut.' }
```

Password admin dimasukkan pada prompt tersembunyi, bukan argumen atau file repository. Jangan memakai --auth=trust. Tinjau pg_hba.conf cluster TESTING yang baru: autentikasi TCP loopback memakai SCRAM, tidak ada rule trust atau akses jaringan luas. Jangan menyunting pg_hba.conf operasional. Akun ini administrator cluster testing, bukan role runner.

## 4. Startup/shutdown proses terpisah

```powershell
& (Join-Path $testPgBin 'pg_ctl.exe') -D $testData -l $testLog -o "-h 127.0.0.1 -p $testPort" -w start
if ($LASTEXITCODE -ne 0) { throw 'Startup testing gagal; tinjau log lokal secara aman.' }
Get-NetTCPConnection -LocalPort $testPort -State Listen
& (Join-Path $testPgBin 'pg_ctl.exe') -D $testData status
```

Listener harus 127.0.0.1:55432, bukan 0.0.0.0, ::, atau alamat LAN. Jika tidak cocok, hentikan hanya cluster testing dan investigasi. Proses operasional 5432 tetap berjalan terpisah. Jangan memakai net stop PostgreSQL generik.

Untuk shutdown testing:

```powershell
& (Join-Path $testPgBin 'pg_ctl.exe') -D $testData -m fast -w stop
```

Bila autostart service diperlukan, administrator Windows harus meninjau pemasangan service baru dengan nama/data directory/port testing yang jelas dan akun OS minimum. Tidak ada service yang dipasang otomatis oleh panduan ini; jangan memakai nama service operasional.

## 5. Verifikasi identitas SEBELUM provisioning SQL

```powershell
& (Join-Path $testPgBin 'psql.exe') -X -h 127.0.0.1 -p $testPort -U kanzus_test_admin -d postgres -W
```

Dalam sesi tersebut:

```sql
BEGIN READ ONLY;
SELECT version(), current_database(), current_user,
       host(inet_server_addr()), inet_server_port(),
       current_setting('data_directory');
ROLLBACK;
```

Harus cocok dengan PostgreSQL 19, admin testing, alamat loopback, port 55432, dan $testData yang baru. Jika salah satu tidak cocok, keluar tanpa SQL provisioning. Output data directory adalah metadata lokal; jangan membagikan log atau konfigurasi mentah tanpa review.

## 6. Database dan role testing minimum

HANYA setelah identitas cluster dedicated cocok, dalam sesi psql yang sama:

```sql
CREATE ROLE kanzus_test LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
\password kanzus_test
CREATE DATABASE kanzus_cbt_test OWNER kanzus_test_admin;
REVOKE ALL ON DATABASE kanzus_cbt_test FROM PUBLIC;
GRANT CONNECT, CREATE ON DATABASE kanzus_cbt_test TO kanzus_test;
-- Berlaku hanya di cluster testing dedicated yang baru dibuat:
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
\connect kanzus_cbt_test
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
```

Jangan menjadikan runner pemilik database, anggota role administratif, predefined pg_*, atau role aplikasi. Database aplikasi kanzus_cbt tidak dibuat/disalin di cluster ini. Jika ada database non-template lain, STOP dan review ulang identitas serta ACL: role runner tidak boleh CONNECT atau memiliki database lain. Template database tetap dikelola administrator.

Perubahan PUBLIC di atas hanya memengaruhi cluster testing dedicated. **Tidak ada perubahan privilege database operasional yang diperlukan.** Jangan menyalin REVOKE tersebut ke instance operasional.

## 7. Verifikasi privilege sebagai role runner

Keluar admin, masuk dengan target testing eksplisit dan password prompt:

```powershell
& (Join-Path $testPgBin 'psql.exe') -X -h 127.0.0.1 -p $testPort -U kanzus_test -d kanzus_cbt_test -W
```

```sql
BEGIN READ ONLY;
SELECT current_database(), current_user, session_user,
       host(inet_server_addr()), inet_server_port();
SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
FROM pg_roles WHERE rolname=current_user;
SELECT rolname FROM pg_roles WHERE pg_has_role(current_user,oid,'MEMBER');
SELECT datname, has_database_privilege(current_user,oid,'CONNECT') AS can_connect
FROM pg_database WHERE NOT datistemplate;
SELECT has_database_privilege(current_user,current_database(),'CREATE') AS can_create_fixture,
       has_schema_privilege(current_user,'public','CREATE') AS can_create_public;
ROLLBACK;
```

Harapan: seluruh flag administratif false; tidak ada membership administratif/predefined; CONNECT hanya kanzus_cbt_test; CREATE database true; CREATE public false. Runner akan mengulangi pemeriksaan pada SETIAP koneksi fisik sebelum koneksi dapat dipakai.

## 8. Konfigurasi rahasia untuk sesi testing

Jangan mengubah .env operasional. Aplikasi normal tetap memakai cluster 5432. Runner membaca DATABASE_URL aplikasi hanya untuk deny-name/role, tanpa menghubunginya. Set variabel testing pada sesi PowerShell operator atau secret store yang disetujui:

```powershell
$testPassword = Read-Host 'Password kanzus_test' -AsSecureString
$testPlain = [System.Net.NetworkCredential]::new('', $testPassword).Password
$env:TEST_DATABASE_URL = 'postgresql://kanzus_test:' + [Uri]::EscapeDataString($testPlain) + '@127.0.0.1:55432/kanzus_cbt_test'
$testPlain = $null
$testPassword = $null
$env:TEST_DATABASE_ALLOWED_TARGETS = '[{"host":"127.0.0.1","port":55432,"database":"kanzus_cbt_test","role":"kanzus_test","serverAddress":"127.0.0.1","serverPort":55432}]'
$env:BROWSER_CHANNEL = 'msedge'
```

Allowlist harus memakai hasil identitas yang benar-benar diperiksa. Tidak ada password nyata dalam contoh. Environment proses tetap mengandung kredensial dalam memori: batasi akses akun OS, jangan dump environment/transcript, jangan mencetak URL. Hapus variabel sesi setelah selesai:

```powershell
Remove-Item Env:TEST_DATABASE_URL, Env:TEST_DATABASE_ALLOWED_TARGETS -ErrorAction SilentlyContinue
```

Chromium juga didukung jika sudah terpasang. Browser tidak dipasang otomatis. Jalankan perintah TESTING.md dari checkout/commit yang sudah disetujui; jangan jalankan test mutatif sebelum guard lulus.

## 9. Backup dan recovery testing

Sebelum maintenance testing, hentikan test run aktif dan gunakan target testing eksplisit. Pilih direktori backup terbatas di luar Git:

```powershell
$testBackup = Join-Path $testRoot ('testing-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
& (Join-Path $testPgBin 'pg_dump.exe') -h 127.0.0.1 -p $testPort -U kanzus_test_admin -W -Fc -f $testBackup kanzus_cbt_test
```

Backup dapat memuat data fixture; jangan unggah tanpa review. Restore hanya ke database disposable lain di cluster testing setelah nama/identitas target ditinjau. Jangan restore ke kanzus_cbt atau port 5432. Backup role/ACL bila diperlukan harus disimpan aman; jangan membagikan dump role yang memuat hash password.

Untuk schema tertinggal, gunakan ownership.json dan report run, pastikan run tidak aktif, periksa nama tepat/owner/relasi. Hapus hanya resource tersebut melalui prosedur administrator testing yang ditinjau. Jangan bulk DROP berdasarkan prefix. Bila guard cleanup menolak koneksi, jangan memaksanya memakai URL aplikasi.

## 10. Rollback cluster dedicated

Hentikan seluruh run testing. Cocokkan lagi path/data directory/port testing. Gunakan pg_ctl -D $testData untuk shutdown; jangan menghentikan service operasional. Pertahankan data directory dan backup untuk investigasi sebelum penghapusan manual yang disetujui. Jika service testing pernah dipasang, hapus hanya service testing melalui administrasi Windows yang ditinjau. Tidak perlu memulihkan ACL/schema cluster operasional karena tidak diubah. Jangan menghapus binary PostgreSQL bersama, mengubah firewall, atau menggunakan GRANT PUBLIC luas sebagai rollback.

Semua langkah di dokumen ini tetap **NOT RUN di Windows** sampai operator melaksanakannya dan mencatat bukti aktual.

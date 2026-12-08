# Backup, Restore & Recovery

Backup database mencakup seluruh data aplikasi: auth/session/audit, akademik, bank soal dan gambar bytea, immutable published snapshots/gambar, peserta/identity, attempts/responses/mutation dedup/receipt, activity, grading/history/release. Konfigurasi privat .env, sertifikat/CA, konfigurasi proxy, service/firewall dan build SHA harus dicadangkan terpisah dengan akses terbatas. Jangan menaruhnya di Git/public directory.

## Kebijakan minimum yang disepakati sekolah

- Backup sebelum ujian dan setelah penutupan; untuk ujian panjang jadwalkan backup periodik sesuai dampak CPU/disk yang sudah diuji. Usulan awal RPO maksimal 60 menit, RTO maksimal 60 menit; bukan SLA atau hasil Windows aktual. Sekolah harus menerima angka yang benar-benar dibuktikan latihan lokal.
- Retensi usulan: 7 harian + 4 mingguan + arsip ujian semester sesuai kebijakan data sekolah. Simpan satu salinan encrypted pada media/host terpisah dan uji keterbacaan.
- Keberhasilan pg_dump saja belum membuktikan recovery. Wajib latihan pg_restore dan verifikasi aplikasi pada target baru sebelum GO.
- Restart API yang masih memakai database sehat mempertahankan acknowledged answers. Kerusakan media/database yang memerlukan backup lama dapat kehilangan transaksi setelah waktu backup. Zero-RPO tidak dijanjikan; jika wajib, NO-GO sampai DBA menyiapkan dan menguji WAL/PITR sesuai keputusan sekolah.

## Backup Windows (operator, tidak dijalankan oleh Cloud)

Gunakan client PostgreSQL dengan major yang sama atau mendukung versi server; pg_dump lama tidak dapat membaca server lebih baru. Ganti placeholder major/path/database sesuai instalasi yang ditinjau. Role backup memerlukan CONNECT, USAGE dan SELECT seluruh data yang akan dibackup, tanpa menjadi runtime atau PostgreSQL superuser. Role/privilege dipersiapkan DBA; jangan mengubah privilege database operasional secara spontan.

Password disediakan melalui private PGPASSFILE atau interactive prompt. Jangan menaruh password di argumen command, log, screenshot atau repository. PGPASSFILE harus dibatasi ACL dan path-nya di luar repository.

```powershell
$PgBin = 'C:\Program Files\PostgreSQL\<MAJOR>\bin'
$env:PGPASSFILE = 'C:\KANZUS-private\pgpass.conf'
$BackupDir = 'D:\KANZUS-backups'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupFile = Join-Path $BackupDir "kanzus-$Stamp.dump"
& "$PgBin\pg_dump.exe" --host=127.0.0.1 --port=5432 --username=kanzus_backup --dbname=kanzus_cbt --format=custom --no-owner --no-privileges --file=$BackupFile
if ($LASTEXITCODE -ne 0) { throw 'Backup gagal; jangan tandai sukses atau hapus backup lama.' }
Get-FileHash -Algorithm SHA256 $BackupFile
& "$PgBin\pg_restore.exe" --list $BackupFile
if ($LASTEXITCODE -ne 0) { throw 'Archive tidak dapat dibaca.' }
```

Simpan timestamp, build SHA, versi server/client, ukuran dan checksum backup pada catatan restricted. Jangan mencetak isi dump. Validasi hash lagi setelah transfer. Batasi akses folder dan credential file ke service/administrator terkait. Jadwalkan task hanya setelah command diuji dan exit code nonzero benar-benar memberi alert.

## Latihan restore (target terpisah)

DBA membuat database baru dari template0 pada instance validation yang terisolasi, misalnya `kanzus_restore_validation_YYYYMMDD`; pastikan host/port/DB tidak sama dengan operasional. Gunakan account restore berwenang pada target baru. Template berikut tidak boleh diarahkan ke `kanzus_cbt`.

```powershell
$RestoreDatabase = 'kanzus_restore_validation_YYYYMMDD'
# Database baru telah dibuat DBA pada instance validation yang disetujui.
& "$PgBin\pg_restore.exe" --host=127.0.0.1 --port=<VALIDATION_PORT> --username=kanzus_restore --dbname=$RestoreDatabase --no-owner --no-privileges --exit-on-error --single-transaction $BackupFile
if ($LASTEXITCODE -ne 0) { throw 'Restore gagal; target belum boleh digunakan.' }
```

Restore dari backup tepercaya saja: archive PostgreSQL mengandung SQL. Jangan memakai --clean/--create terhadap database operasional. Tidak ada script yang otomatis menimpa database produksi.

Verifikasi target: migration/journal, jumlah dan sample hash tabel sesuai snapshot backup, bytea gambar, identitas peserta, jawaban/revision/dedup, deadline/order, receipt unik, nilai/history/release. Jalankan build yang sesuai backup terhadap DATABASE_URL validation, lalu cek readiness, login, recovery attempt, receipt, grading summary, gambar dan Excel export. Jangan mengirim traffic siswa ke validation. Karena full DB restore menyertakan drizzle journal, jangan menerapkan migration historis secara manual atau menghapus journal.

Bandingkan dengan titik waktu backup yang konsisten, bukan row count database live beberapa menit kemudian. Ukur durasi restore dan startup sampai aplikasi siap; catat kehilangan data yang mungkin sesuai RPO. Latihan konfigurasi role, HBA, sertifikat, firewall dan autostart juga harus dilakukan lokal.

## Cutover insiden

Hentikan semua penulis aplikasi sebelum switch database; pertahankan database lama untuk investigasi. Verifikasi restored target, credential/role dan konfigurasi, lalu rencanakan cutover DNS/connection sesuai maintenance. Jangan menjalankan dua server yang menerima jawaban ke database berbeda. Rekonsiliasi transaksi pasca-backup dengan bukti sekolah; jangan mengubah terminal answer atau mengarang receipt. Cabut sesi bila kebijakan insiden mengharuskan dan minta login ulang. Catat persetujuan operator dan rollback connection/build yang masih kompatibel.

## Bukti Cloud

Readiness memakai pg_dump format custom dan pg_restore nyata pada schema fixture milik run, dalam PostgreSQL disposable terverifikasi. Seluruh tabel dibandingkan count+SHA256 sebelum/sesudah; API direstart dan receipt/nilai kembali terbaca. Dump privat dihapus setelah tes. Test ini tidak mengklaim full database Windows, PostgreSQL globals/role/ACL, sertifikat, media offsite atau RTO sekolah sudah diuji. Full database restore ke instance terpisah tetap gate lokal.

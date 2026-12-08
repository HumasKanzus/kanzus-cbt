# Panduan Operasional Ujian

Panduan ringkas KANZUS CBT untuk SMP/MA. Gunakan unit pendidikan yang benar pada header. Pengujian Windows/Edge, perangkat siswa dan Wi-Fi sekolah wajib dilakukan lokal; hasil Cloud tidak menggantikannya.

## Admin

1. Sebelum hari ujian: tinjau checklist GO/NO-GO, kapasitas Wi-Fi/perangkat, jam server/NTP, listrik/UPS, ruang disk dan media backup. Tetapkan penanggung jawab server dan daftar kontak bantuan.
2. Periksa tahun/semester aktif, kelas/penempatan, membership, assignment guru dan akun siswa. Jangan mengganti data identitas/unit saat ujian berlangsung.
3. Verifikasi backup terakhir dan latihan restore ke database/instance terpisah. Jangan restore di atas database operasional yang sedang menerima jawaban.
4. Mulai proses production dari folder build yang disetujui, cek `/api/health` dan `/api/ready`. Pastikan administrator tidak menjalankan aplikasi dengan privilege Windows Administrator/PostgreSQL superuser.
5. Setelah ujian: rekonsiliasi 180 peserta (atau roster aktual), status submitted, receipts, hasil pending/finalized/released; simpan backup pascaujian. Jangan memberi nol otomatis kepada peserta belum mengikuti.

## Guru

1. Pilih unit, periksa bank READY, kunci/bobot/rubrik, peserta eligible dan jadwal WIB. Validasi dan publish snapshot; perubahan bank berikutnya tidak mengubah published exam.
2. Simpan token privat; bagikan hanya kepada peserta berwenang menjelang mulai. Bila bocor, regenerasi dengan alasan dan konfirmasi. Token lama ditolak untuk attempt baru; attempt aktif dan deadline tidak berubah. Token terbaru dari rotasi yang terakhir committed berlaku.
3. Sesudah submission: koreksi otomatis/lanjutkan, selesaikan esai, review isian dan isi alasan override. Finalisasi hanya hasil lengkap; release eksplisit hanya bila policy MANUAL_RELEASE. HIDDEN tidak dapat dibuka lewat frontend.
4. Reopen harus beralasan; release dicabut otomatis. Koreksi, finalisasi ulang, release ulang secara eksplisit. Export Excel berdasarkan unit/kelas berwenang; NIS tetap teks. Jangan menyebarkan workbook kepada pihak yang tidak berwenang.

## Pengawas

1. Gunakan akun sendiri dengan ownership/assignment aktif; buka Pengawasan dan periksa roster snapshot. Status utama berjumlah sama dengan total peserta.
2. LATE_ACTIVITY >90 detik adalah indikator tambahan, bukan bukti putus koneksi/kecurangan. Periksa perangkat/jaringan secara langsung. Progress adalah jawaban yang sudah persisted, bukan sekadar terisi di layar.
3. Unlock hanya attempt LOCKED yang masih eligible, dengan alasan dan konfirmasi. Unlock tidak menambah deadline atau menghapus jawaban/violation. Jangan reset attempt, memodifikasi jawaban, atau memaksa submit melalui SQL.
4. Snapshot gagal 5xx/network: angka lama ditandai stale. Refresh manual setelah jaringan pulih. 401/403: data harus hilang; login/otorisasi diperbaiki sebelum memuat ulang. Jangan mempertahankan akses lewat URL lama.

## Siswa

1. Periksa akun, kelas/unit, perangkat, baterai dan Wi-Fi. Login memakai akun sendiri, ganti password sementara sebelum hari ujian. Masukkan token terbaru saat mulai.
2. Perhatikan indikator jawaban tersimpan/pending. Koneksi putus tidak otomatis mengirim semua perubahan ke server. Tetap pada akun, browser dan perangkat yang sama agar antrean lokal dapat dipulihkan; jangan hapus browser storage/cache atau memakai mode privat baru saat ada pending answer.
3. Deadline memakai jam server dan tetap berjalan saat offline/restart. Jawaban yang tiba setelah deadline dapat ditolak. Laporkan gangguan kepada pengawas segera; jangan mengubah jam perangkat atau menganggap offline memperpanjang waktu.
4. Kumpulkan dan tunggu receipt server. Klik ulang aman/idempotent bila belum ada konfirmasi; screenshot status/receipt untuk referensi bila perlu, bukan bukti bahwa pending lokal sudah diterima. Nilai tampil hanya setelah finalized/released sesuai policy.

## Insiden server/jaringan

- Bedakan Wi-Fi/client terputus, API mati, dan database tidak siap (ready 503). Jangan menyuruh seluruh siswa refresh serentak berulang kali. Catat waktu server dan cakupan insiden tanpa menyalin jawaban/cookie/token ke log.
- Restart hanya proses aplikasi milik KANZUS CBT dengan konfigurasi/build sama. PostgreSQL tetap menjadi sumber durable untuk jawaban acknowledged, receipt dan grading. Antrean belum acknowledged tetap menjadi tanggung jawab browser sampai server menerima sebelum deadline.
- Jangan restart/reconfigure PostgreSQL atau menjalankan migration ketika ujian aktif. Setelah API pulih cek ready, sesi/attempt, deadline, progress dan duplicate receipt. Worker existing memfinalisasi deadline; monitoring expired yang belum finalized tidak boleh dianggap sudah submitted.
- Bila DB gagal/corrupt: hentikan penerimaan ujian, simpan kondisi dan WAL/backup sesuai DBA, eskalasi. Restore hanya ke target terpisah dan verifikasi, baru rencanakan cutover saat semua penulis dihentikan. Jangan menggabungkan dua database jawaban yang sudah bercabang secara manual.
- Keputusan kompensasi waktu/ujian pengganti adalah keputusan sekolah; MVP tidak menyediakan perubahan deadline secara diam-diam.

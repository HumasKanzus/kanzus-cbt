# Authentication dan role management — FASE 1

## Model akses

Identitas pengguna berasal dari auth_users di PostgreSQL, bukan payload role, header, URL frontend atau isi cookie. Satu akun mempunyai satu role global dan beberapa keanggotaan unit. Username dinormalisasi lowercase dan unik global. NIS adalah atribut keanggotaan siswa, **unik per unit**, bukan username dan bukan unik global.

| Role | Kewenangan FASE 1 |
| --- | --- |
| SUPER_ADMIN | Semua unit aktif, membuat unit, membuat/mengubah/reset akun lain, audit seluruh sistem |
| ADMIN_UNIT | Unit aktif yang ditugaskan; membuat/mengubah/reset TEACHER/STUDENT jika seluruh keanggotaan target berada dalam unit kewenangannya; audit perubahan akun pada unit tersebut |
| TEACHER | Profil sendiri, unit yang ditugaskan, daftar penugasan miliknya sendiri |
| STUDENT | Profil sendiri, unit keanggotaan, NIS/identitas akademik miliknya sendiri |

Admin Unit tidak dapat membuat ADMIN_UNIT/SUPER_ADMIN, mengubah akun admin, menaikkan hak sendiri, atau mengubah akun bersama yang mempunyai unit di luar kewenangannya. Akun bersama lintas batas admin harus dikelola Super Admin. Akun sendiri diubah melalui profil/ganti password, bukan endpoint manajemen akun.

Penugasan guru pada fase ini berupa daftar label penugasan dalam keanggotaan (maksimal 30 label, masing-masing 160 karakter) yang diisi administrator dan hanya dibaca guru pemilik. Belum ada resource kelas, materi, soal atau ujian. FASE 2 harus memetakan resource akademik ke keanggotaan/penugasan eksplisit dan menerapkan pemeriksaan backend pada resource tersebut; pengujian fase ini tidak mengklaim otorisasi resource yang belum dibangun.

## Session dan cookie

- Token opaque 32 byte acak kriptografis; cookie host-only `kanzus_session`, Path=/, HttpOnly, SameSite=Lax. Tidak ada role di dalam token dan tidak ada token autentikasi di localStorage.
- Database hanya menyimpan SHA-256 token, bukan nilai cookie mentah. Tiap request membaca session, expiry, status akun dan role dari server. Unit diambil dari keanggotaan aktif dan unit aktif setiap kali diperiksa.
- Session anonim berlaku 15 menit untuk token CSRF pra-login; session pengguna berlaku absolut SESSION_HOURS (default 8, rentang 1–24). Tidak ada sliding renewal tanpa batas.
- Login mengganti token dan mencabut session anonim lama. Logout menghapus session server dan cookie. Nonaktifkan/edit akun/reset password mencabut seluruh session akun. Ganti password mencabut semua session dan membuat session baru hanya untuk pemohon.
- Database tidak tersedia berarti akses gagal; tidak ada fallback token client atau role cache yang memberi akses.

`SESSION_COOKIE_SECURE=true` adalah default schema untuk deployment HTTPS. HTTP LAN harus memilih **HTTP_LAN_MODE=true dan SESSION_COOKIE_SECURE=false** secara eksplisit. Kombinasi cookie non-Secure tanpa mode HTTP LAN ditolak saat startup. Pada HTTPS, set HTTP_LAN_MODE=false dan SESSION_COOKIE_SECURE=true; pertahankan host/origin saat memakai TLS proxy. Jangan mengaktifkan trustProxy sembarangan. Transport HTTP LAN tidak mengenkripsi password atau cookie di jaringan; gunakan HTTPS yang dipercaya perangkat sebelum menggunakan kredensial/data riil di jaringan yang dapat disadap.

## CSRF

GET /api/auth/session membuat/membaca session dan mengirim token CSRF (HMAC dengan token session sebagai key) dalam JSON no-store. Frontend menyimpannya hanya di memori. Semua POST/PUT/PATCH di modul auth, akun, unit memerlukan:

1. Cookie session yang masih valid, termasuk session anonim untuk login.
2. Header X-CSRF-Token yang cocok, dibandingkan timing-safe.
3. Origin sama persis dengan scheme deployment dan Host request.
4. Content-Type application/json dan body tervalidasi Zod strict.

SameSite adalah lapisan tambahan, bukan satu-satunya perlindungan. Tidak ada state-changing GET yang memberi kewenangan. Endpoint logout pun memerlukan CSRF. Frontend memakai same-origin /api; CORS tidak diberi credentials lintas origin. Dalam development, Vite meneruskan host/origin ke API dan semua alur POST telah diuji melalui proxy tersebut.

## Password dan percobaan login

Password baru minimal 15, maksimal 128 karakter; tidak ada password akun bawaan. Scrypt async bawaan Node memakai N=131072, r=8, p=1, salt acak 16 byte, hasil 64 byte. Hash menyimpan algoritma/parameter/salt; parameter asing ditolak saat verifikasi agar hash rusak tidak memicu biaya tak terbatas. Pembandingan hasil timing-safe. Pekerjaan hashing dibatasi dua sekaligus dan antrean maksimal 20 (kelebihan mendapat 503).

Limiter PostgreSQL memakai operasi UPSERT atomik dengan jendela 15 menit: maksimal 10 percobaan per username dan 50 per IP. Berlaku lintas session/proses dan tetap tersimpan setelah restart. Tidak mempercayai X-Forwarded-For. Semua percobaan login, termasuk yang sukses, dihitung; shared NAT dapat mencapai batas lebih cepat. Penerbitan session anonim baru dibatasi 120 per IP/jendela. Perubahan password dibatasi 10 per akun/jendela. Pesan login untuk username tak dikenal, password salah dan akun nonaktif sama. Hash dummy digunakan untuk jalur akun tak dikenal.

Reset dilakukan Super Admin/Admin Unit yang berwenang dengan password sementara minimal 15 karakter; password hanya diinput pada field password, tidak dicatat atau ditampilkan kembali. Pengguna wajib menggantinya sebelum akses unit/manajemen. Tidak ada reset melalui email, token URL, cloud atau pertanyaan keamanan. Password sementara disampaikan operator melalui jalur pribadi; reset tidak melewati limiter login.

## Konsistensi dan audit

Mutasi akun, password, bootstrap, serta login final memakai transaksi PostgreSQL dan advisory transaction lock yang sama. Identitas actor diperiksa ulang di dalam transaksi; reset yang bersamaan dengan verifikasi password tidak boleh menghidupkan password/session lama. Percobaan dua Super Admin saling menurunkan role diuji: satu ditolak dan tetap ada satu Super Admin aktif. Pengguna tidak boleh mengubah role/aktivasi akun sendiri melalui endpoint admin.

Audit berada di auth_audit_logs: actor/target ID, unit, event, outcome, source IP, request ID dan waktu. Event: BOOTSTRAP_ADMIN, LOGIN, LOGIN_FAILED, LOGIN_RATE_LIMITED, LOGOUT, ACCOUNT_CREATED, ACCOUNT_UPDATED, PROFILE_CHANGED, PASSWORD_CHANGED, PASSWORD_RESET, UNIT_CREATED. Perubahan keanggotaan lintas unit menghasilkan event per unit terkait. Login/failure/logout/profil pribadi mempunyai scope sistem (unit NULL), hanya terlihat Super Admin. Admin Unit hanya melihat event unit kewenangannya. Antarmuka menampilkan 100 event terbaru; seluruh event tersimpan, tidak dihapus otomatis.

Body request, password, cookie, token, hash password dan connection string tidak dicatat. Serializer logger membuang query string dari URL request dan hanya mencatat method/path/hostname/IP. Respons akun memproyeksikan field publik secara eksplisit. Error SQL tidak dikirim ke browser; konflik unique mendapat 409 generik.

## Menyiapkan Super Admin pertama

Setelah migration, jalankan pada terminal PowerShell interaktif dari root:

```powershell
npm run admin:bootstrap
```

Isi username, nama, password kuat dan konfirmasinya. Password dimask dan tidak diterima sebagai argumen/environment supaya tidak masuk shell history. CLI menolak jika sudah ada Super Admin aktif dan mengulang pemeriksaan dalam transaksi untuk mencegah bootstrap bersamaan. Tidak ada akun/password default, auto-seed, maupun akun fixture pada tabel produksi. Setelah bootstrap, login /login dan daftarkan unit lalu akun sesuai kewenangan. CLI bukan endpoint jaringan; akses OS/DB operator harus dibatasi.

## Pengujian dan operasi

```powershell
npm run typecheck
npm test
npm run test:integration
npm run build
npm run test:auth-browser
npm run test:browser
```

Tes integrasi/browser auth membuat schema `phase1_test_<acak>` pada PostgreSQL yang sama menggunakan migration berversi (enum/FK dialihkan ke schema fixture), lalu menghapus **hanya schema test miliknya** setelah selesai. Role test memerlukan CREATE SCHEMA; bila role runtime nanti dipersempit, gunakan database pengujian terpisah melalui environment DATABASE_URL untuk tes, tanpa mengubah .env produksi. Test tidak boleh dijalankan dengan sembarang schema user. Jangan menghapus tabel produksi untuk mereset fixture.

Tes browser memakai Edge terpasang, server sementara 3201 dan schema fixture. Untuk development proxy:

```powershell
$env:PHASE1_BROWSER_MODE='development'
npm run test:auth-browser
Remove-Item Env:PHASE1_BROWSER_MODE
```

Mode development pengujian memakai Vite 3201/API 3202; production memakai API/static 3201. Server sementara ditutup otomatis. Bukti JSON di docs/verification; screenshot tanpa kredensial di .cache/phase1-browser. Tes browser otomatis dari server bukan pengganti pengujian fisik perangkat LAN kedua.

Session kedaluwarsa dibersihkan saat menerbitkan session baru; limiter expired dapat dibersihkan operator melalui SQL `DELETE FROM auth_throttle WHERE window_end < now()` pada masa maintenance. Audit dipertahankan; kebijakan retensi/backup harus ditetapkan operator. Pisahkan akun migrator (DDL) dan runtime (DML minimum) saat mengeraskan deployment; role fondasi saat ini bukan superuser tetapi masih pemilik DB untuk migrations.

Rujukan: [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), [plugin cookie Fastify](https://github.com/fastify/fastify-cookie).

## Perubahan runner FASE 1.7

Petunjuk testing schema pada DATABASE_URL di atas adalah perilaku historis FASE 1. Runner sekarang wajib memakai database terpisah melalui TEST_DATABASE_URL dan allowlist live. Tidak ada fallback ke DATABASE_URL aplikasi. Browser dapat memakai Chromium atau Edge terpasang, dan hasil tidak lagi menimpa docs/verification. Ikuti [TESTING.md](TESTING.md) dan [panduan Windows](WINDOWS-TEST-DATABASE.md).

## Penyesuaian kapasitas FASE 5 (menggantikan default shared-IP lama)

Baseline real HTTP 180 akun sintetis dari satu IP, concurrency 12, hanya meloloskan 50 akun; 130 terkena 429 (termasuk issuance session anonim). Default `AUTH_LOGIN_IP_LIMIT=600` dan `AUTH_SESSION_IP_LIMIT=600` per 15 menit kini configurable dan bounded. Perlindungan username tetap 10/15 menit. Scrypt N=131072, dua job, queue 20 tetap; tidak ada hashing bypass atau trust X-Forwarded-For. Budget 600 memberi ruang tiga gelombang 180 login plus operator, dengan tradeoff budget percobaan lintas username per IP lebih besar. Monitor dan sesuaikan untuk proxy/NAT aktual.

Saturasi hashing mengembalikan 503 AUTH_BUSY dengan Retry-After 2; frontend hanya me-retry login 503 maksimal tiga kali dengan jitter. Rate limit 429 tetap ditampilkan, bukan di-retry otomatis. Hasil kapasitas setelah perubahan dicatat dalam PHASE-5-STATUS.

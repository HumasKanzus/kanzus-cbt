# REST API — FASE 0 dan FASE 1

Base path `/api`. Semua kontrak status didefinisikan dalam `packages/shared/src/index.ts`. Kontrak authentication dibagikan melalui packages/shared/src/auth.ts.

| Method | Endpoint | Respons |
| --- | --- | --- |
| GET | `/api/health` | 200 jika proses API dapat melayani request |
| GET | `/api/ready` | 200 jika SELECT 1 lewat Drizzle lolos; 503 jika koneksi/query gagal |

Kedua endpoint tidak menerima query parameter. Query tidak dikenal menghasilkan 400. Endpoint status bersifat publik di LAN dan tidak mengekspos connection string atau detail driver.

```json
{"service":"kanzus-api","status":"ok","timestamp":"2026-12-07T00:00:00.000Z"}
```

```json
{"service":"kanzus-api","status":"ready","database":"connected","timestamp":"2026-12-07T00:00:00.000Z"}
```

```json
{"service":"kanzus-api","status":"not_ready","database":"unavailable","timestamp":"2026-12-07T00:00:00.000Z"}
```

Error terpusat:

```json
{"error":{"code":"VALIDATION_ERROR","message":"Permintaan tidak valid.","requestId":"req-1"}}
```

Kode lain: `NOT_FOUND` (404), `REQUEST_ERROR` (4xx Fastify), `INTERNAL_ERROR` (500, pesan generik). Body error tidak menyertakan stack trace. Koneksi DB yang gagal pada readiness memakai kontrak readiness, bukan error envelope.

API menggunakan `Cache-Control: no-store`, Helmet dan CORS origin eksplisit. CORS tidak mencegah alat CLI atau request server lain; firewall dan autentikasi kelak tetap diperlukan sesuai scope.

Untuk HTTP LAN, `HTTP_LAN_MODE=true` secara eksplisit menonaktifkan hanya directive CSP upgrade-insecure-requests serta HSTS. CSP lainnya tetap aktif. Default konfigurasi false mempertahankan kedua header HTTPS. Pengujian regresi memeriksa kedua mode. Readiness FASE 0 memeriksa dependensi eksternal wajib PostgreSQL melalui SELECT 1 nyata; validitas migration/schema diuji terpisah, bukan setiap request readiness.

Pengujian manual PowerShell:

```powershell
Invoke-RestMethod http://localhost:3001/api/health
Invoke-RestMethod http://localhost:3001/api/ready
```

Jika DB belum siap, PowerShell akan melempar error HTTP 503 pada perintah kedua; lihat body respons untuk status database. Frontend menangani 503 tersebut dan menampilkan status belum terhubung. Tombol Periksa ulang menjalankan probe baru, tanpa polling berkala.

## Endpoint FASE 1

| Method | Path | Kewenangan |
| --- | --- | --- |
| GET | /api/auth/session | Publik; session anonim + CSRF atau identitas session aktif |
| POST | /api/auth/login | Session anonim + CSRF/Origin, username/password |
| POST | /api/auth/logout | Session + CSRF/Origin; 204, revoke dan clear cookie |
| GET | /api/auth/me | Akun aktif, termasuk yang wajib ganti password |
| POST | /api/auth/select-unit | Akun aktif dengan unit server-authorized |
| PATCH | /api/auth/profile | Profil sendiri; hanya displayName |
| POST | /api/auth/change-password | Akun aktif; currentPassword/newPassword; rotasi session |
| GET | /api/units | Daftar unit aktif sesuai kewenangan |
| POST | /api/units | Super Admin; code/name, 201 |
| GET | /api/units/:unitId/me | Identitas sendiri dalam unit yang diizinkan; NIS/penugasan milik sendiri |
| GET | /api/accounts?after=username | Super Admin/Admin Unit, 50 row dipindai per page; accounts + nextCursor |
| GET | /api/accounts/:id | Target harus seluruhnya dalam lingkup pengelola |
| POST | /api/accounts | Buat akun berwenang; temporaryPassword kuat; 201 |
| PUT | /api/accounts/:id | Ganti field akun dan membership berwenang, revoke semua session target |
| POST | /api/accounts/:id/reset-password | Pengelola berwenang; temporaryPassword; wajib ganti dan revoke |
| GET | /api/audit?before=ISO | Super Admin semua; Admin Unit hanya unit sendiri; maksimal 100 event |

Semua mutation memerlukan cookie, Origin tepat, X-CSRF-Token dan application/json. GET session mengembalikan user (nullable), units, selectedUnitId, csrfToken dan expiresAt; token cookie mentah tidak dikembalikan. GET me sama, tetapi mensyaratkan identitas login. Login/change-password/select-unit mengembalikan state session terbaru; frontend harus memakai csrfToken baru setelah rotasi. Tidak ada token localStorage.

Body create akun: username, displayName, role, active, memberships [{unitId, nis, assignments}], temporaryPassword. PUT sama tanpa temporaryPassword. Body strict menolak field client tak dikenal (termasuk role pada profil/login). SUPER_ADMIN boleh memberships kosong; role lain wajib minimal satu unit; STUDENT wajib NIS, TEACHER boleh assignments; role lain tidak boleh mengisi atribut tersebut.

Kode auth: UNAUTHENTICATED 401, INVALID_CREDENTIALS 401 (pesan sama untuk akun tak dikenal/password salah/nonaktif), FORBIDDEN 403, PASSWORD_CHANGE_REQUIRED 403, CSRF_INVALID 403, ORIGIN_INVALID 403, RATE_LIMITED 429, CONFLICT 409, AUTH_BUSY 503. Query/body/password/hash/cookie tidak masuk log. Cookie Secure mengikuti konfigurasi eksplisit deployment; lihat AUTHENTICATION.md.

Dashboard belum mempunyai endpoint ujian, daftar nilai atau CRUD kelas. /units/:unitId/me tidak menerima userId target dan selalu membaca identitas pemohon sendiri.

## FASE 2 — Akademik

Seluruh resource berada di `/api/academic/:unitId`. Session/Origin/CSRF dan pembatasan unit berlaku seperti FASE 1. `years`, `semesters`, `classes`, `subjects`, `placements`, `assignments`: GET list, POST create/transfer, PUT `/:id` edit/status. Penempatan yang pindah kelas menghasilkan histori baru; tidak ada DELETE.

`students` dan `teachers`: GET list; POST mode `create` dengan password awal atau `link` username existing; PUT `/:id` mode `edit`. Reset memakai `/api/accounts/:id/reset-password` existing. GET `summary` khusus pengelola; GET `me` identitas akademik sendiri. Guru hanya dapat membaca data yang ditugaskan, siswa hanya penempatan sendiri.

GET `import/template/students|teachers` mengunduh .xlsx. POST `import/preview` dan `import/confirm` menerima JSON `{kind,year_id,file}` (file base64 .xlsx, maksimum 512 KiB/250 baris). Konfirmasi memvalidasi ulang dan menghasilkan `{count,credentials,message}` sekali untuk pengelola. Response no-store; jangan mencatat credentials. Preview mengembalikan rows/errors bernomor baris. Tidak ada overwrite akun existing.

## FASE 3 — Bank Soal

Base `/api/question-banks/:unitId` (`B` di tabel). Semua endpoint, termasuk gambar/template, memerlukan akun aktif, password sudah diganti, dan unit berwenang. Mutasi menggunakan JSON + Origin + CSRF existing; penghapusan memakai POST agar mengikuti kebijakan mutation existing. Respons API/gambar `Cache-Control: no-store`.

| Method | Path setelah B | Fungsi |
| --- | --- | --- |
| GET / POST | kosong | List bank / buat DRAFT |
| GET / PUT | /:bankId | Detail termasuk soal/kunci / edit metadata, kembali DRAFT |
| POST | /:bankId/status | `{status: DRAFT\|READY\|ARCHIVED}` |
| POST | /:bankId/duplicate | `{}`; salinan DRAFT milik actor, termasuk soal/gambar |
| POST | /:bankId/delete | `{}`; hapus bank beserta soal/gambar dalam transaksi |
| POST | /:bankId/reorder | `{ids: [UUID semua soal tepat sekali]}` |
| POST | /:bankId/questions | Tambah soal |
| PUT | /:bankId/questions/:questionId | Edit soal |
| POST | /:bankId/questions/:questionId/duplicate | `{}`; ID soal dan opsi baru, kunci dipetakan ulang |
| POST | /:bankId/questions/:questionId/delete | `{}`; hapus soal/gambar |
| GET / POST | /:bankId/questions/:questionId/image | Binary privat / `{file: base64 atau null}` untuk upload/ganti/hapus |
| GET | /:bankId/import/template | Unduh .xlsx dengan lima contoh |
| POST | /:bankId/import/preview | `{file: base64}` → `{valid, rows:[{row,content}], errors:[{row,message}]}` |
| POST | /:bankId/import/confirm | File yang sama, divalidasi ulang → `{count}`; append atomik |

Kontrak strict bersama: `packages/shared/src/questions.ts`. Metadata bank: `year_id, semester_id, subject_id, class_id, title, description` (opsional). `owner_id` dibuat server, tidak dapat ditetapkan client. Listing mencakup nama konteks/pembuat, jumlah soal aktif, total bobot aktif dan waktu update; filter/pencarian skala sekolah dilakukan UI.

Payload soal: `type, prompt, direction (auto/ltr/rtl), options:[{id:UUID,text}], correct_ids:UUID[], answers:string[], weight:number, explanation, rubric, status (ACTIVE/ARCHIVED)`. Default bobot 1, opsi/kunci/alternatif kosong, arah auto, status ACTIVE. Validasi lintas tipe menolak field yang tidak relevan. Kunci bukan indeks/huruf opsi. Isi disimpan sebagai JSONB tervalidasi; PostgreSQL menghitung bobot dengan numeric sebelum mengirim angka JSON. Daftar soal memiliki ID, bank_id, position, content, image_id dan timestamp. Tidak ada respons soal untuk siswa.

Kewenangan diperiksa backend untuk setiap resource dan diulang di dalam transaksi saat mutasi. Guru harus pemilik serta mempunyai assignment aktif dengan konteks tepat; metadata akademik dan membership juga aktif. Admin tetap dapat mengelola histori di unit berwenang tanpa membutuhkan assignment guru. ARCHIVED hanya dapat dibaca, diduplikasi atau diubah status; pulihkan ke DRAFT untuk edit/hapus. Tidak ada endpoint delivery ujian atau export soal umum pada fase ini.

Gambar tidak menerima filename/path dari client. API mendekode JPEG/PNG/WebP satu frame (maks. 16 MP dan 2 MiB input), membuang metadata melalui re-encode WebP dan membatasi hasil 2 MiB. Request JSON gambar dibatasi 2.9 MB agar base64 tidak terkena batas default API. MIME hasil `image/webp` dengan nosniff; UUID server diganti saat replace. Seluruh image data termasuk backup database.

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

## FASE 4 — Exam Management

Management base `E=/api/exams/:unitId`, session/Origin/CSRF/JSON dan no-store existing. STUDENT ditolak semua endpoint di bawah E. SUPER_ADMIN seluruh unit aktif, ADMIN_UNIT unit kewenangannya, TEACHER hanya pemilik + assignment eksplisit aktif untuk seluruh kelas/konteks. Tidak ada endpoint DELETE ujian.

| Method | Path setelah E | Fungsi |
| --- | --- | --- |
| GET / POST | kosong | Daftar / buat DRAFT |
| GET / PUT | /:id | Detail berwenang / simpan metadata, kelas, peserta DRAFT |
| GET | /:id/roster | Kandidat eligible/ineligible dan alasan, dari kelas/tahun tersimpan |
| GET | /:id/banks | Bank READY dalam konteks, termasuk allowed_class_ids |
| POST | /:id/bank-scope | `{bank_id}`; izin reuse bank untuk seluruh kelas target, perlu izin bank + assignment target |
| POST | /:id/questions | `{question_ids:[UUID]}` urutan unik, replace/sinkronkan pilihan DRAFT secara eksplisit |
| GET | /:id/review | `{valid,errors:string[]}` validasi publish |
| POST | /:id/token | `{reason?: string}`; alasan 5–500 karakter wajib untuk token existing/PUBLISHED; `{token,message}` sekali, hash tersimpan; maksimal 10/actor/ujian/15 menit |
| POST | /:id/publish | `{}`; transaksi snapshot atomik, idempotent bila sudah PUBLISHED |
| POST | /:id/cancel | `{}`; PUBLISHED → CANCELLED, snapshot dipertahankan |
| POST | /:id/archive | `{}`; simpan histori, hide dari jadwal siswa |
| POST | /:id/duplicate | `{}`; `{id,skipped_sources,message}`, DRAFT baru, tanpa token |
| GET | /:id/images/:snapshotId | Binary snapshot privat untuk operator berwenang, no-store |

Kontrak bersama: `packages/shared/src/exams.ts`. Metadata/input strict: `year_id,semester_id,subject_id,title,description,instructions,class_ids,participant_ids,starts_at,ends_at,duration_minutes,config`. Timestamp input wajib ISO dengan offset; response dinormalkan UTC ISO. Draft boleh jadwal null dan roster/soal kosong untuk dilanjutkan. Simpan draft menolak jadwal/durasi yang bertentangan bila keduanya diisi; publish juga menolak jadwal berakhir berdasarkan clock PostgreSQL.

Config: `shuffleQuestions,shuffleOptions,tokenRequired,scoreVisibility,violationPolicy,violationLimit`, default sesuai SRS. Token tidak diterima sebagai metadata input, tidak dikembalikan oleh detail/list/review. Token regenerate tersedia untuk DRAFT/PUBLISHED yang belum berakhir, termasuk selama ujian berlangsung. Alasan wajib saat mengganti token existing atau pada PUBLISHED, dicatat bersama exam ID di audit metadata. Lock exam UPDATE diserialisasikan dengan Engine exam SHARE: start yang mendahului rotasi dapat selesai memakai token lama, start setelah commit wajib token baru. Attempt existing tidak memerlukan token ulang. Core config, jawaban, deadline, snapshot dan receipt tidak diubah. Plaintext token hanya respons no-store, tidak ditulis pada audit/log.

Detail manajemen mengembalikan `{exam,classes,participants,questions,warnings}`. DRAFT menampilkan sumber live berwenang dan peringatan bila isi/image/konteks sumber berbeda dari versi pilihan. Publish menolak perubahan tersebut sampai POST questions eksplisit. Published detail memakai snapshot rahasia operator, bukan sumber; jangan memakai respons ini untuk delivery peserta. Bank reuse scope tambahan tidak mengubah izin baca bank/ownership; guru tetap perlu ownership dan assignment bank asli serta seluruh kelas ujian.

GET `/api/my-exams/:unitId` khusus STUDENT aktif dengan membership/unit aktif. Response `{items:[{id,title,subject_name,class_name,starts_at,ends_at,duration_minutes,question_count,instructions,schedule_status,server_now}]}` diproyeksikan eksplisit dari published participant snapshot. Tidak ada content soal/image/kunci/token/answers/rubric/explanation/roster. Placement baru tidak mengubah daftar peserta published, tetapi status akun/role/membership diperiksa pada akses baru. CANCELLED/ARCHIVED/DRAFT tidak ditampilkan. Tidak ada tombol/endpoint mulai ujian pada FASE 4.

Snapshot question ID dan source UUID terpisah; source_id hanya traceability tanpa FK. Gambar snapshot disalin bytea/MIME ke tabel sendiri. Atomic publication mengunci perubahan auth/akademik/Question Bank menggunakan advisory transaction lock existing, memvalidasi konflik overlap peserta lalu menyalin soal/gambar, memperbarui identitas peserta/konteks, dan terakhir status/timestamp. Trigger failure dalam fixture membuktikan rollback setelah INSERT awal; unique constraint dan serialisasi mencegah snapshot ganda.

## Exam Engine — FASE 5

Semua endpoint di bawah `/api/engine/:unitId`, memakai session existing, unit scope, CSRF/Origin untuk mutation, dan `Cache-Control: no-store`. Siswa hanya dapat mengakses attempt sendiri dengan eligibility aktif. Tidak ada key/rubric/explanation dalam projection siswa.

| Method | Path | Kontrak |
|---|---|---|
| GET | `/lobby` | Metadata jadwal milik siswa, server time, status attempt/token-required; tanpa soal |
| POST | `/exams/:examId/start` | `{token?: string}`; start idempotent atau resume attempt sah |
| GET | `/attempts/:id` | State authoritative, order tetap, responses sendiri; soal hanya IN_PROGRESS |
| POST | `/attempts/:id/save` | `{changes: AnswerMutation[]}` atomik maksimum 20 |
| POST | `/attempts/:id/submit` | Final batch format sama; receipt persisten setelah commit |
| POST | `/attempts/:id/violation` | Event UUID dan tipe visibility/fullscreen; dedup/debounce |
| GET | `/attempts/:id/images/:snapshotId` | Binary gambar snapshot privat untuk attempt aktif |
| GET | `/exams/:examId/attempts` | Operator berwenang: status peserta untuk pengawasan |
| POST | `/exams/:examId/attempts/:id/unlock` | `{reason: string}`; alasan diaudit, deadline tidak berubah |

`AnswerMutation`: `snapshot_id`, `answer` (stable option ID, array ID, string, atau null), `is_doubtful`, `expected_revision`, `mutation_id` UUID. Payload strict; body maksimal 128 KiB; SHORT_ANSWER maksimal 4000 karakter dan ESSAY 20000, tanpa silent truncation. MULTIPLE_RESPONSE menerima pilihan salah/tidak lengkap asalkan unik dan milik soal.

State mengandung `server_now`, `deadline_at`, `status`, `responses`, `accepted_mutation_ids` dan receipt apabila terminal. HTTP 409 untuk revision stale atau mutation ID sama dengan payload berbeda; seluruh batch rollback. Client harus mengambil state terbaru dan memilih ulang secara sadar. Mutation ID yang sudah committed aman di-retry lintas restart. Terminal save tidak mengakui mutation baru. Token salah dibatasi lima kegagalan per siswa/ujian/lima menit; 429 dengan Retry-After 300. Resume attempt sah tidak memerlukan token ulang.

Kontrak internal grading berikutnya dijelaskan di PHASE-5-STATUS; tidak diekspos sebagai API siswa.

Jika deadline terlewati di tengah batch, API dapat merespons 409 `DEADLINE_REACHED`: seluruh batch rollback dan finalisasi DEADLINE di-commit secara terpisah sebelum rejection dikirim. Ambil state authoritative untuk receipt; jangan menganggap perubahan batch tersebut diterima. Finalisasi tidak memerlukan browser tetap terbuka.

## FASE 6 — Grading & Results

Prefix management `/api/grading/:unitId`, session/CSRF/Origin existing dan no-store. Semua management endpoint termasuk export/gambar memeriksa fresh actor, unit, ownership dan assignment seluruh kelas. STUDENT ditolak. Body strict; actor selalu dari session.

| Method | Suffix | Fungsi |
|---|---|---|
| GET | `/` | Daftar ujian berwenang dan counts aktual |
| GET | `/exams/:examId` | Rekap participant snapshot, attempt/result status, statistik finalized |
| POST | `/exams/:examId/auto` | `{}`; maksimal 25 attempt belum dinilai per call, `{processed,created,more}` |
| POST | `/exams/:examId/attempts/:attemptId/auto` | `{}`; grading satu attempt, idempotent |
| GET | `/exams/:examId/results/:id` | Workspace berwenang: snapshot, raw response, kunci, grade dan history |
| POST | `/exams/:examId/results/:id/questions/:snapshotId` | `expected_revision`, `question_revision`, `points` string desimal, `note`, `reason` |
| POST | `/exams/:examId/results/:id/finalize` | `expected_revision`; hanya grading lengkap |
| POST | `/exams/:examId/results/:id/reopen` | Revision + reason minimal 5; cabut release atomik |
| POST | `/exams/:examId/results/:id/release` | Revision; FINALIZED + MANUAL_RELEASE + PUBLISHED |
| POST | `/exams/:examId/results/:id/revoke` | Revision + reason minimal 5 |
| POST | `/exams/:examId/batch/finalize` atau `/batch/release` | `{items:[{id,expected_revision}]}` maksimal 25 unik; per-result transaction, outcome per item |
| GET | `/exams/:examId/results/:id/images/:snapshotId` | Gambar snapshot private dengan authorization management |
| GET | `/exams/:examId/export?class_id=...&status=...` | Workbook on-demand, no-store, filename UUID aman, tidak disimpan public |

`GET /api/my-results/:unitId` hanya own participant/session. Score hanya muncul bila exam PUBLISHED, config MANUAL_RELEASE, result FINALIZED dan released. HIDDEN/unreleased/cancelled tidak mengirim field score. Tidak pernah mengirim jawaban/kunci/rubrik/reviewer note. Receipt FASE 5 tidak berubah.

Field internal poin `*_units` integer perseribu, nilai `score_hundredths` integer perseratus (0–10000). Score manual input string dengan maksimal tiga desimal; tidak membulatkan input. HTTP 409 GRADING_CONFLICT meminta reload state server sebelum memilih ulang skor. Automatic rerun tidak menimpa result existing/manual/finalized. Batch per-result dapat partial completion; outcome menunjukkan item gagal, yang committed tetap dapat di-retry secara idempotent.

## FASE 7 — Monitoring

Semua response no-store. Management hanya SUPER_ADMIN, ADMIN_UNIT scope unit, atau TEACHER owner dengan assignment aktif seluruh kelas target. STUDENT ditolak. Identitas nama/NIS/kelas dari participant snapshot.

| Method | Path | Kontrak |
|---|---|---|
| GET | `/api/monitoring/:unitId` | `{server_now,items}` authorized exam list dan primary counts |
| GET | `/api/monitoring/:unitId/exams/:examId` | Satu snapshot consistent participant/status/progress/activity/grading-status; tanpa raw answers/keys/nilai |
| GET | `/api/monitoring/:unitId/exams/:examId/participants/:userId` | Histori maksimal 100 event; cursor `before` timestamp mikrodetik + `before_id` UUID bersama; `next_cursor` jika ada |
| GET | `/api/monitoring/:unitId/exams/:examId/export` | Excel keikutsertaan on-demand, literal identity text, no-store, filename UUID |
| POST | `/api/monitoring/:unitId/attempts/:id/heartbeat` | Strict `{}`, session student pemilik, CSRF/Origin. `{accepted,status,server_now,last_seen_at}`; tidak memfinalisasi expiry |

Unlock tetap memakai POST `/api/engine/:unitId/exams/:examId/attempts/:id/unlock` existing dengan reason minimal lima. Tidak ada endpoint monitoring untuk mengubah jawaban/deadline/grade/attempt atau membuka submission terminal.

Primary status NOT_STARTED/IN_PROGRESS/LOCKED/SUBMITTED/CANCELLED. Belum start sesudah akhir jadwal ditampilkan Belum mengikuti, bukan skor nol. `pending_finalization` menandai active/locked expired atau lifecycle exam non-PUBLISHED sebelum worker committed; response tetap status persisted. `late_activity` subset, bukan tambahan total. Progress menghitung non-null JSON, bukan string kosong atau array kosong; whitespace-only tetap terisi sesuai Engine. Activity RECENT/LATE/NONE/NOT_APPLICABLE, threshold 90 detik, bukan ONLINE/OFFLINE absolut.


## FASE 8 — Operasional & workspace

Tidak ada endpoint grading/Engine baru. POST token di atas diperluas tanpa mengubah limiter token siswa. GET `/api/audit` menyertakan `metadata` (default `{}` untuk histori), dengan `exam_id` dan `reason` pada event `EXAM_TOKEN_REGENERATED`; plaintext token/hash tidak disertakan.

Global unit switcher memakai POST `/api/auth/select-unit` existing dengan CSRF/Origin/session. Workspace reset setelah scope account/session/unit berubah; pending requests di-abort dan hasil lama tidak diterima. Penolakan monitoring 401/403 tetap fail-closed, sedangkan 5xx/network memakai stale warning. Route lazily loaded tanpa perubahan authorization backend.

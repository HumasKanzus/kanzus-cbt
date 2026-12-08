# HTTPS & Deployment Online — Readiness

Dokumen ini adalah persiapan, bukan izin menayangkan V1.0. Tidak ada firewall, PostgreSQL operasional, DNS atau sertifikat publik yang diubah oleh FASE 9 Cloud.

## Topologi yang disarankan

Browser → HTTPS 443 pada reverse proxy Caddy → HTTP 127.0.0.1:3001 Fastify → PostgreSQL loopback 5432. Satu origin untuk aset/API. Jangan gunakan Vite/development server sebagai production. Jalankan Node dan proxy sebagai service account terbatas; tetapkan autostart, restart policy bounded, direktori kerja root, rotasi log dan maintenance window. Jangan membagikan .env atau port database.

Contoh konfigurasi yang harus disesuaikan operator:

- `deploy/Caddyfile.example`: domain placeholder, TLS otomatis untuk DNS publik yang benar; LAN-only dapat memakai CA sekolah/Caddy internal setelah root CA dipercaya seluruh perangkat.
- `deploy/online.env.example`: HOST=127.0.0.1, HTTP_LAN_MODE=false, SESSION_COOKIE_SECURE=true, TRUST_PROXY_LOOPBACK=true, origin HTTPS persis. Isi password hanya di private .env/credential store; jangan copy placeholder sebagai credential nyata.
- TRUST_PROXY_LOOPBACK default false mempertahankan mode existing. Jika true, startup menolak bind non-loopback, HTTP LAN atau cookie non-Secure. Hanya peer 127.0.0.1/::1 dipercaya memberikan forwarded IP. Proxy harus menimpa X-Forwarded-For/Proto, mempertahankan Host/Origin dan tidak mempercayai header client. Ini menjaga limiter per IP tanpa trust-all.
- TLS berakhir di proxy; HttpOnly/SameSite/Secure cookie, CSRF dan exact Origin tetap aktif. Jangan mengatasi gagal login dengan menonaktifkan Secure/CSRF. Jangan memakai NODE_TLS_REJECT_UNAUTHORIZED=0 di production.

## Checklist jaringan/firewall (tindakan operator, belum diterapkan)

1. Publikasikan hanya 443 dan 80 untuk redirect/ACME bila diperlukan. Administrasi/SSH/RDP dibatasi IP/VPN administrator, bukan internet bebas.
2. Node 3001 hanya loopback. Tinjau rule LAN lama yang membuka Node dan tutup/persempit melalui change window; jangan menjalankan script LAN otomatis pada deployment online tanpa peninjauan.
3. PostgreSQL 5432 tidak dapat dijangkau dari LAN siswa maupun internet, IPv4 dan IPv6. Periksa listener aktual, bukan hanya DATABASE_URL. Jangan membuat port forward database.
4. `listen_addresses='localhost'`, `password_encryption='scram-sha-256'`; pg_hba membatasi database/user ke loopback dan SCRAM. Jangan memakai trust atau rule 0.0.0.0/0 yang memberi akses. Pada instance bersama, setiap perubahan listen/HBA/firewall dinilai DBA agar tidak memutus aplikasi lain.
5. Verifikasi dari dua perangkat nyata: hostname HTTPS dipercaya tanpa warning; mixed-content tidak ada, login/CSRF/logout/reconnect berjalan. Port 3001/5432 harus gagal dari luar. Uji renewal certificate dan sinkronisasi waktu server.

## Role PostgreSQL

Pisahkan role migrator (DDL) dari role runtime DML pada database proyek yang dedicated. Runtime bukan pemilik DB/tabel, bukan superuser, CREATEDB, CREATEROLE, REPLICATION atau BYPASSRLS; tidak mewarisi role berprivilege. Migration dijalankan operator dengan credential migrator saat maintenance, kemudian service memakai runtime credential.

Runtime memerlukan CONNECT, USAGE schema aplikasi, SELECT/INSERT/UPDATE/DELETE tabel aplikasi, USAGE/SELECT sequence bila ada; audit cukup SELECT/INSERT. Default privileges harus diberikan oleh role yang benar-benar membuat tabel agar migration mendatang tidak kehilangan DML grant. Jangan memberi akses schema aplikasi lain atau drizzle journal bila tidak dibutuhkan runtime.

Verifikasi privilege efektif termasuk membership dan PUBLIC. Jika PUBLIC masih memberi CONNECT/CREATE, pencabutan pada role runtime saja tidak menghilangkan privilege tersebut. Jangan langsung REVOKE PUBLIC pada database operasional bersama: tindakan itu dapat memutus layanan lain. Pilihan yang lebih terisolasi adalah database/instance PostgreSQL dedicated, dipersiapkan DBA, lalu uji role runtime di staging dan rencanakan cutover. FASE 9 tidak mengubah privilege operasional.

## Bukti dan batas

Cloud menguji TLS loopback sungguhan dengan sertifikat sintetis, Secure/HttpOnly cookie, login/logout, CSRF/Origin dan forwarding spoof denial. Penonaktifan verifikasi sertifikat hanya terdapat pada client test untuk sertifikat fixture yang dihapus setelah tes. Ini bukan bukti public CA, DNS, renewal, firewall Windows, Edge, physical LAN atau online production sudah siap.

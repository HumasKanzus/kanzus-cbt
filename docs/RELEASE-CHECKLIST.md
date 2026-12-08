# Final Release Checklist — GO / NO-GO

Belum ada release V1.0 diterbitkan. `READY FOR FINAL REVIEW` adalah kesiapan meninjau hasil FASE 9 Cloud, bukan izin operasional atau internet publik.

Isi penanggung jawab, tanggal, build SHA, lingkungan/perangkat dan bukti untuk setiap gate. Tidak boleh mengganti NOT RUN menjadi PASS berdasarkan hasil mesin lain.

| Gate wajib | Bukti minimum | Cloud | Windows / LAN / Online lokal |
|---|---|---|---|
| Source/build reproducible | approved SHA, npm ci, typecheck/build/unit | sesuai PHASE-9-STATUS | harus verifikasi SHA dan build deploy |
| Dependency | 0 HIGH/CRITICAL runtime yang relevan; residual MODERATE dinilai | sesuai status/advisory | ulang audit sebelum deploy bila lock berubah |
| Akademik & authorization | akun/membership/assignment, unit isolation, roster final | fixture sintetis | daftar sekolah ditinjau admin/guru |
| Ujian & token | schedule WIB/server clock, 40 snapshot, live rotation dan limiter | readiness/rotation | operator mencoba pada build Windows |
| 180 siswa + 5 pengawas | >=300s, autosave/heartbeat/polling/submission; 0 unexpected error/ack loss | readiness metrics | wajib uji AP/Wi-Fi/perangkat nyata sesuai kapasitas |
| Recovery | browser pending/reconnect, restart API, deadline tetap | browser + readiness | service restart, listrik/UPS, browser/perangkat nyata |
| Grading/export | 180 result/7200 grade, manual/re-run/finalize/release, skor diketahui, Excel | readiness + regression | sampel guru dan spreadsheet sekolah |
| Backup/restore | backup terpisah, archive+restore, count/hash/receipt/gambar/nilai, RPO/RTO | schema fixture | full DB/roles/config ke validation instance wajib |
| HTTPS/cookie/CSRF | trusted certificate, no mixed content, Secure/HttpOnly, Origin/CSRF, forwarding/IP limiter | TLS loopback | trusted CA di Edge/Chromebook/smartphone, DNS/renewal wajib |
| Firewall/PG isolation | hanya ingress disetujui, 3001/5432 tidak reachable, runtime role minimum termasuk PUBLIC | konfigurasi/unit tests | listener/firewall IPv4+IPv6 dan privilege efektif wajib |
| Operasional | operator tiap role paham token, lock, pending, receipt, grading, incident | runbook tersedia | simulasi dan signoff staf sekolah |
| Release/rollback | approved PR/SHA, maintenance plan, compatible rollback, contact owner | commit/PR tahap finalisasi; belum release | review, approval dan jadwal terpisah |

## GO

Semua gate wajib PASS pada lingkungan target, bukti diketahui penanggung jawab, tidak ada critical bug/data loss/unauthorized disclosure, restore sungguhan berhasil dan sekolah menyetujui RPO/RTO yang terukur. Operator dapat menerbitkan release hanya setelah review dan persetujuan pengguna terpisah.

## NO-GO

- Acknowledged answer hilang, duplicate receipt/result, deadline berubah tidak sah, nilai salah atau kunci/data peserta bocor.
- Pending lokal dianggap submitted tanpa receipt; database not-ready; restore tidak terbukti; backup terakhir tidak dapat dibaca.
- Windows/physical LAN/device capacity belum diuji, Wi-Fi tidak stabil atau service restart belum dibuktikan pada target.
- HTTPS online belum dipercaya, cookie Secure dimatikan untuk mengatasi error, port PostgreSQL/public Node terbuka, runtime memakai superuser/owner atau privilege efektif belum ditinjau.
- HIGH/CRITICAL yang reachable belum ditangani; residual risk belum disetujui; belum ada owner/signoff/rollback plan.

Status produksi tetap **NO-GO sampai gate lokal diselesaikan**, walaupun hasil Cloud memenuhi `READY FOR FINAL REVIEW`.

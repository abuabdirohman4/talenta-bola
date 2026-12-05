# PROMPT_seed_demo — skrip seed akun demo Talenta Bola

Buat SATU berkas baru: `scripts/seed-demo.ts`. Jangan ubah berkas lain. Jangan menjalankan perintah shell; hanya baca dan tulis berkas. Pemanggil yang menjalankan.
Batas: tanpa commit/push, tanpa DB, tanpa credential, tanpa hapus berkas.

## Tujuan
Satu SSB demo fiktif ("SSB Garuda Muda", slug `demo`) berisi data contoh lengkap untuk rekaman konten. Data asli (SSB lain) TIDAK BOLEH tersentuh.

## Baca dulu (acuan pola)
- `src/db/seed.ts` (pola koneksi: dotenv `ENV_FILE`, `postgres(url,{prepare:false,max:1})`, drizzle)
- `src/db/schema.ts` (semua tabel), `src/db/roster.demo.ts` (ROSTER_DEMO, 79 nama)
- `src/lib/auth/session.ts` (`hashAccessCode`, `MIN_CODE`), `src/lib/rubric.ts` (RUBRIC, NARRATIVE_FIELDS)
- `src/lib/format.ts` (`dateWib`, `addDays`), `src/lib/notif-format.ts` (`permissionNotice`)
- `src/app/ortu/[token]/actions.ts` (bentuk notifikasi izin_ortu: kind, url `/presensi/<sessionId>`, dedupeKey `izin:<permId>`)
Impor relatif dari `../src/...` (bukan alias `@/`, karena `src/db/index.ts` memakai `server-only`; jangan impor `src/db/index.ts`).

## Pemakaian
`ENV_FILE=.env.production DEMO_ACCESS_CODE=<kode> npx tsx scripts/seed-demo.ts [--reset]`
- `DEMO_ACCESS_CODE` wajib, panjang (setelah trim) >= MIN_CODE. Jangan pernah mencetak kode itu.
- Tanpa `--reset`: kalau SSB aktif slug `demo` sudah ada → cetak "sudah ada, dilewati" lalu keluar 0 (idempoten).
- `--reset`: hapus HANYA baris `ssb_profiles` dengan slug `demo` DAN name `SSB Garuda Muda` (cascade menghapus anaknya), lalu buat ulang. Kalau ada slug `demo` dengan nama lain → throw, jangan hapus.
- Sebelum insert: tolak (throw) kalau hash kode sudah dipakai SSB lain yang aktif.
- Semua insert + hapus dalam satu `db.transaction`.

## Data (deterministik: PRNG mulberry32 dengan seed tetap, kecuali token acak `randomBytes(24).toString("base64url")`)
1. `ssb_profiles`: name "SSB Garuda Muda", slug "demo", homeGround "Lapangan Merdeka", headCoachName "Coach Dimas", accessCodeHash.
2. `age_groups`: KU-10 "KU 2016" birthYear 2016 sortOrder 1 coachName "Coach Dimas"; KU-12 "KU 2014" birthYear 2014 sortOrder 2 coachName "Coach Raka".
3. `players`: ROSTER_DEMO[0..39] ke KU 2016, sisanya ke KU 2014. Per pemain: birthDate acak di tahun KU, jerseyNumber 1..n per KU, position (2 GK per KU, sisanya DF/MF/FW merata), preferredFoot RIGHT ~70% / LEFT ~20% / BOTH ~10%, heightCm 125–145 (KU 2016) atau 135–155 (KU 2014) dengan 1 desimal, weightKg 24–40 dengan 1 desimal, parentName "Bapak/Ibu " + nama belakang pemain, parentPhoneWa null, nickname = nama depan, sortOrder, parentToken.
4. `training_patterns`: KU 2016 weekday 6 (Sabtu) 07:30 dan 2 (Selasa) 15:30; KU 2014 weekday 0 (Minggu) 07:00 dan 4 (Kamis) 15:30. location "Lapangan Merdeka", topic dari daftar (Passing segitiga, Dribbling 1v1, Finishing, Small-sided game, Ball mastery, Transisi bertahan).
5. `training_sessions` dari pola: semua tanggal yang cocok weekday dari `today-56` sampai `today+21` (today = `dateWib()`), patternId diisi, startTime/location dari pola, topic bergilir. Satu sesi lampau per KU status CANCELLED, cancelReason "Hujan deras, lapangan tergenang".
6. `attendances`: untuk tiap sesi SCHEDULED dengan tanggal < today: tiap pemain KU itu satu baris; HADIR ~82%, IZIN ~7%, SAKIT ~5%, ALPA sisanya; note untuk IZIN/SAKIT (mis. "Acara keluarga", "Demam"). createdAt/updatedAt = tanggal sesi + jam mulai WIB (`new Date(\`${date}T${time}+07:00\`)`). Sesi hari ini/masa depan: tanpa presensi.
7. `parent_permissions`: 3 pengajuan untuk sesi SCHEDULED terdekat >= today milik KU 2016 (pemain berbeda; 2 IZIN, 1 SAKIT, alasan wajar), resolvedAt null. Untuk tiap pengajuan satu baris `notifications` (kind "izin_ortu", title/body dari `permissionNotice`, url `/presensi/<sessionId>`, dedupeKey `izin:<permId>`, readAt null), insert langsung ke tabel (bukan notifySsb).
8. `report_periods` per KU: "Periode Jul–Sep 2026" (2026-07-01..2026-09-30) dan "Periode Okt–Des 2026" (2026-10-01..2026-12-31).
9. `reports` + `report_scores`: periode Jul–Sep: semua pemain, semua published (publishedAt 2026-10-05, publicToken). Periode Okt–Des: semua pemain, ~60% published (publishedAt 2026-12-03, publicToken), sisanya draft (publishedAt null, publicToken null). Skor tiap aspek RUBRIC 2..5; tiap pemain punya "tingkat dasar" 2.5–4.5 dan skor periode Okt–Des cenderung +0..1 dari Jul–Sep (kelihatan berkembang), dibatasi 1..5. Narasi 4 field diambil dari bank NARRATIVE_FIELDS.
10. Cetak ringkasan tanpa kode: jumlah KU, pemain, sesi, presensi, rapor. `client.end()` di finally. main().catch → console.error(e.message) + exit 1.

## Kriteria lolos
- `npx tsc --noEmit` bersih (pemanggil menjalankan).
- Tidak ada query yang menyentuh SSB selain milik slug `demo`.
- Insert besar pakai batch (array values), bukan satu per satu baris di loop await (presensi ±3000 baris: potong per 500).

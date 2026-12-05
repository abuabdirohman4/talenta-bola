# PROMPT_seed_demo_foto — avatar kartun + WA fiktif untuk seed demo

Jangan menjalankan perintah shell (setiap percobaan perintah mengakhiri tugas); hanya baca dan tulis berkas. Pemanggil menjalankan. Tanpa commit/push, tanpa DB, tanpa credential, tanpa hapus berkas.

## Berkas 1 (BARU): `scripts/gen-demo-avatars.py`
Python 3 + Pillow (sudah terpasang). Menulis `scripts/demo-avatars.json` = array JSON 24 string `data:image/png;base64,...`.
- Gambar 160x160 PNG RGB, ilustrasi datar kartun anak laki-laki (BUKAN foto): latar lingkaran/penuh warna pastel (variasi), kepala oval warna kulit (5 variasi sawo matang sampai kuning langsat), telinga kecil, rambut (5 gaya: pendek rata, jabrik/segitiga, cepak tipis, keriting bulatan, topi/peci hitam), alis, mata titik hitam dengan kilau putih kecil, pipi merona tipis, senyum busur, leher, kaus bola hijau emerald #059669 dengan kerah putih di bawah.
- Kombinasi deterministik dari indeks 0..23 (tanpa random tanpa seed). Gambar dengan supersampling (gambar 640px lalu resize LANCZOS ke 160) supaya halus. Simpan `optimize=True`; tiap PNG harus < 40 KB.
- Jalur keluaran relatif terhadap lokasi skrip (`Path(__file__).parent`).

## Berkas 2 (UBAH): `scripts/seed-demo.ts`
- Impor avatar: `import avatars from "./demo-avatars.json" with { type: "json" };` ATAU baca dengan `readFileSync(new URL("./demo-avatars.json", import.meta.url))` + JSON.parse (pilih yang kedua, lebih aman untuk tsx/tsc). Pastikan array tidak kosong (throw kalau kosong).
- Di pembentukan `playerValues`: `photoUrl: avatars[(globalIndex * 7) % avatars.length]` (globalIndex = urutan pemain lintas KU, supaya pemain bersebelahan tidak sama), dan `parentPhoneWa` = nomor fiktif format tersimpan app: `"62811000" + String(globalIndex + 1).padStart(4, "0")` (contoh 628110000001, lolos regex `^628\d{7,11}$`).
- Jangan ubah bagian lain. Tambah satu baris komentar di atas bahwa WA hanya dipakai sebagai tautan wa.me manual (app tidak mengirim WA otomatis).

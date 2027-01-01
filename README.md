# MyBaca

Reader manhwa, manhua, dan manga pribadi tanpa iklan. Satu keluarga dengan MyAnimeGW dan Mytify.

MyBaca dibuat biar baca komik tenang. Tidak ada pop-up, tidak ada tab baru, tidak ada script iklan. Halaman situs sumber tidak pernah dibuka. Yang diambil hanya data JSON dan file gambarnya.

## Fitur

- Katalog update terbaru, populer, dan rekomendasi
- Browse 40 genre bersih, filter tipe manga, manhwa, manhua, dan pencarian judul
- Detail komik lengkap dengan daftar chapter dan bookmark
- Reader scroll vertikal dengan tap buat scroll dikit, tap tengah buat toolbar
- Auto Next chapter dengan hitung mundur dan tombol Batal
- Lanjut Baca, histori, dan progress tersimpan di perangkat
- Smooth scrolling Lenis yang ringan, header sticky mengecil, scroll reveal, back-to-top
- Cache-first. Data terakhir tampil seketika, refresh jalan di latar
- Dibuka tanpa akun dan tanpa password, tidak diindeks mesin pencari

## Jalan lokal

Butuh Node.js 20 atau lebih baru.

```bash
npm install
cp .env.example .env.local
```

Isi `.env.local`:

```bash
MYBACA_IMAGE_SECRET=secret-acak-panjang-minimal-24-karakter
```

Buat secret acak misalnya dengan `openssl rand -hex 32`. Jangan commit file `.env.local`.

```bash
npm run dev
```

Buka http://localhost:3000.

Secret itu dipakai menandatangani token gambar biar proxy gambar tidak bisa disuruh mengambil URL sembarangan. Tanpa secret, gambar tidak akan tampil.

## Tes

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
```

E2E memakai data fixture tetap, jadi tidak menembak API beneran tiap run. Yang dites antara lain home tanpa login, search, genre Historical, detail, bookmark, reader tap scroll, Auto Next, header mengecil, back-to-top, dan penolakan proxy gambar ke host internal.

## Deploy Vercel

1. Import repo ini di Vercel.
2. Di Project Settings, bagian Environment Variables, isi:
   - `MYBACA_IMAGE_SECRET` dengan secret acak minimal 24 karakter.
3. Deploy. Setiap push ke GitHub akan deploy otomatis.

Jangan taruh secret di kode dan jangan commit ke repo.

## Sumber data

Data katalog berasal dari API Sanka Vollerei sumber BacaKomik. API itu pihak ketiga, jadi katalog bisa kosong kalau sumbernya mati, kena rate limit, atau menolak permintaan dari server. MyBaca menampilkan pesan error apa adanya dan tidak memakai data mock diam-diam.

Gambar chapter diambil lewat proxy bertanda tangan. Klien tidak bisa menyuruh server mengambil URL sembarangan. Host lokal dan alamat internal ditolak.

## Catatan

MyBaca buat pemakaian pribadi. Bookmark dan histori tersimpan di browser perangkat masing-masing, belum sinkron antar perangkat.

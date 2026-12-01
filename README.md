# BisiGo

Aplikasi web untuk belajar Bahasa Isyarat Indonesia (BISINDO) secara interaktif dengan pengecekan gerakan tangan langsung lewat kamera browser. Proyek ini dibuat untuk lomba Web Development HORIZON 2026 (subtema: Minimnya Akses Pendidikan Inklusif bagi Anak Berkebutuhan Khusus) dan mendukung SDG 4 (Quality Education).

Demo online: https://bisigo.vercel.app/learn

## Latar belakang

BISINDO adalah bahasa isyarat yang dipakai sehari-hari oleh teman-teman Tuli di Indonesia. Masalahnya, bagi keluarga, teman sekolah, guru, atau pemula yang ingin ikut belajar, materi yang tersedia kebanyakan masih berupa poster gambar atau video satu arah.

Belajar dari gambar atau video saja sering bikin ragu karena tidak ada yang memberi tahu apakah posisi jari, arah telapak tangan, dan gerakan kita sudah benar atau belum. BisiGo dibuat untuk mengisi celah itu: pengguna melihat contoh gerakan, menjawab kuis singkat, menyusun kalimat isyarat, lalu langsung mempraktikkannya di depan kamera.

## Tujuan

1. Membuat belajar BISINDO bisa langsung dicoba dari browser HP atau laptop tanpa perlu instal aplikasi tambahan.
2. Melatih pengguna secara bertahap dari kosakata dasar sampai merangkai kalimat BISINDO, ditambah ejaan abjad dan angka.
3. Menjaga privasi pengguna dengan memproses seluruh deteksi kamera langsung di perangkat, tanpa mengirim gambar atau video ke server.

## Cara menggunakan aplikasi

1. Buka https://bisigo.vercel.app/learn (atau halaman depan di https://bisigo.vercel.app). Di halaman depan, kamu bisa langsung mencoba kuis tebak isyarat, lalu klik **MULAI BELAJAR (GUEST)** untuk masuk tanpa harus daftar akun.
2. Di menu **Belajar** (`/learn`), pilih salah satu dari 4 unit yang tersedia. Level pertama di tiap unit (`1.1`, `2.1`, `3.1`, `4.1`) sudah terbuka dari awal. Setiap level punya alur: lihat panduan gerakan dari maskot Rafael/Kana, jawab kuis situasi (bisa pakai tombol angka `1` sampai `4` dan `Enter`), susun kalimat dari bank kata (di level kalimat), lalu praktik langsung di kamera.
3. Jika perangkat tidak punya kamera atau sedang tidak bisa menyalakan kamera, klik tombol **Tidak Bisa Pakai Kamera Sekarang** di bawah layar kamera untuk lanjut ke langkah berikutnya.
4. Buka menu **Huruf & Angka** (`/characters`) untuk latihan ejaan jari Abjad A-Z (26 huruf) dan Angka 0-10 (11 angka). Klik tombol **Tips** untuk melihat catatan bentuk dua tangan pada BISINDO, atau klik kartu huruf/angka mana saja untuk latihan khusus karakter tersebut.
5. Buka menu **Kamus Isyarat** (`/dictionary`) kalau ingin mencari gerakan tertentu dari total 60 kosakata. Tersedia pencarian kata, filter kategori (`Semua`, `Kata`, `Abjad`, `Angka`), detail cara gerak, dan tombol pintasan ke latihannya.
6. Buka **Pengaturan** (`/settings`) untuk mengganti bahasa tampilan (Indonesia/Inggris), ganti tema terang/gelap, mengatur volume Master/Musik/SFX, mengecek izin kamera, atau mereset progres belajar.
7. Jika ingin menyimpan progres di cloud (XP, streak harian, rekor kombo, dan level selesai), buat akun lewat halaman `/auth`. Progres yang sudah dikumpulkan saat masih pakai mode tamu akan otomatis dipindahkan ke akun baru.

## Fitur utama

### Jalur belajar kalimat (4 unit, 16 level)

Menu Belajar membahas 23 kosakata kata inti yang dibagi ke 4 unit. Tiap unit berisi 2 level pengenalan kata, 1 level merangkai kalimat (2 sampai 3 kata berurutan), dan 1 level ujian unit.

| Unit | Materi | Jumlah kata | Jumlah kalimat |
| :--- | :--- | :--- | :--- |
| Unit 1 | Perkenalan dan Identitas Diri | 6 | 4 |
| Unit 2 | Sopan Santun dan Konfirmasi | 5 | 5 |
| Unit 3 | Arah dan Lokasi | 5 | 5 |
| Unit 4 | Aktivitas, Keinginan, dan Perasaan | 7 | 6 |

### Halaman Huruf dan Angka

Halaman `/characters` memisahkan latihan ejaan jari (26 huruf A-Z) dan angka (11 angka 0-10) supaya jalur belajar kalimat tetap fokus pada percakapan. Tiap kartu karakter punya bar penguasaan dari 0% sampai 100% yang terisi setiap kali selesai latihan.

### Kamus 60 isyarat BISINDO

Seluruh 60 kosakata tersedia di `/dictionary` dengan rincian:

- Unit 1: Saya, Kamu, Siapa, Laki-laki, Perempuan, Sahabat.
- Unit 2: Terima Kasih, Sama-sama, Apa, Betul, Salah.
- Unit 3: Mana, Kiri, Kanan, Atas, Bawah.
- Unit 4: Ingin, Menulis, Lagi, Waktu, Cinta, Kuat, Hubungan.
- Abjad: A sampai Z (26 huruf).
- Angka: Nol sampai Sepuluh (0 sampai 10).

### Dwibahasa, tema, dan audio adaptif

Bahasa tampilan bisa diganti antara Indonesia dan Inggris. Materi isyaratnya tetap BISINDO; saat mode Inggris aktif, label kata ditampilkan bersama artinya, misalnya `Terima Kasih (Thank You)`. Tema terang dan gelap tersimpan di browser, animasi mengikuti pengaturan `prefers-reduced-motion` perangkat, dan audio Web Audio API otomatis menambah lapisan musik fokus saat masuk tahap kamera.

## Cara kerja deteksi kamera

Deteksi tangan berjalan penuh di browser (`src/ml/detector.ts` dan `src/ml/confirmation.ts`) memakai TensorFlow Lite WebAssembly (`public/ml/wasm/tflite_web_api_client.js`) di CPU, jadi tetap jalan walau WebGL dimatikan.

Alurnya per frame:

1. Cek apakah benar-benar ada tangan di depan kamera menggunakan dua model MediaPipe lokal (`hand_detector.tflite` dan `hand_landmarks_detector.tflite`). Kalau tidak ada tangan, sistem langsung mengosongkan hasil supaya wajah atau benda di belakang tidak salah terdeteksi.
2. Jalankan model SSD MobileNet sesuai kategori (`kata_v2.tflite`, `abjad_v2.tflite`, atau `angka_v2.tflite`) pada area tangan, crop tengah, dan variasi cermin horizontal.
3. Pastikan hasil deteksi berada di area tangan dengan skor minimal `0.58` dan cocok konsisten sebanyak 3 dari 4 frame beruntun sebelum dinyatakan berhasil.

## Tech stack

- Frontend: React 19, TypeScript 5.7, Vite 6, React Router DOM v7 (code-splitting per halaman)
- Tampilan dan animasi: Tailwind CSS v3, Framer Motion 12, Phosphor Icons, Canvas Confetti
- Deteksi gambar dan audio: TensorFlow Lite WebAssembly lokal (`public/ml/wasm/`), model `.tflite` di `public/ml/`, Web Audio API
- Autentikasi dan database (opsional): Supabase (`@supabase/supabase-js`) dengan Row Level Security di `supabase/schema.sql`
- Pengujian: `node --experimental-strip-types --test` dan Puppeteer Core dengan Mozilla Firefox headless (`webgl.disabled = true`)

## Menjalankan di lokal

Butuh Node.js 18+ (disarankan Node.js 22+ kalau ingin menjalankan `npm test`) dan npm 9+.

```bash
npm install
npm run dev
```

Vite berjalan di `http://localhost:3000`. Jika ingin menyalakan sinkronisasi akun Supabase di lokal, salin `.env.example` menjadi `.env.local`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`, lalu jalankan SQL di `supabase/schema.sql` pada proyek Supabase. Tanpa `.env.local`, aplikasi tetap berjalan normal memakai penyimpanan lokal browser.

Untuk cek TypeScript, build produksi, unit test, dan E2E browser:

```bash
npx tsc --noEmit
npm run build
npm test
node tests/e2e/firefox_e2e.mjs
```

Hasil cek terakhir pada build produksi `dist/`: 26/26 tes unit lulus, build TypeScript + Vite bersih tanpa error, 7/7 skenario E2E di Firefox headless (`webgl.disabled = true`) lulus, dan evaluasi deteksi (`RECOGNITION_REPORT.md`) mencatat 0% false accept pada 40 gambar tanpa tangan dengan 98,2% recall pada gambar referensi.

## Penggunaan AI dan sumber model

Aplikasi ini dibuat dengan bantuan **Antigravity** sebagai coding assistant untuk menyusun komponen antarmuka, tes otomatis, dan integrasi alur deteksi kamera. Model deteksi isyarat BISINDO (`kata_v2.tflite`, `abjad_v2.tflite`, dan `angka_v2.tflite`) diambil dari repositori [Patuli-ML](https://github.com/Patuli-Pahlawan-Tuli/Patuli-ML/tree/main), lalu digabungkan dengan gerbang deteksi tangan MediaPipe lokal. Tidak ada frame kamera yang dikirim ke server, file `.env.*` di-ignore lewat `.gitignore`, dan tabel `learner_progress` di Supabase dibatasi per akun memakai Row Level Security (`auth.uid() = user_id`).

# BisiGo

Platform web pembelajaran Bahasa Isyarat Indonesia (BISINDO) dengan latihan bertahap dan verifikasi gerakan tangan melalui kamera langsung di peramban. Proyek ini dikembangkan untuk kompetisi Web Development HORIZON 2026 dengan subtema Minimnya Akses Pendidikan Inklusif bagi Anak Berkebutuhan Khusus serta mendukung pencapaian SDG 4 (Quality Education).

## Latar belakang

Bahasa Isyarat Indonesia (BISINDO) adalah media komunikasi utama bagi komunitas Tuli di Indonesia. Di luar komunitas tersebut, sarana belajar BISINDO untuk keluarga, teman sebaya, guru, dan masyarakat umum masih terbatas pada poster statis, kamus cetak, atau video satu arah.

Materi pasif semacam itu tidak memberi tahu pembelajar apakah posisi jari, orientasi telapak tangan, dan gerakan mereka sudah terbaca jelas. BisiGo dibangun untuk menjawab celah ini dengan menggabungkan panduan visual per langkah, kuis konteks, penyusunan kalimat isyarat, dan pengecekan kamera langsung di peramban.

## Tujuan

1. Membuka akses latihan BISINDO langsung dari peramban tanpa instalasi aplikasi tambahan, termasuk mode tamu agar pengguna dapat mencoba sejak halaman pertama.
2. Membentuk pemahaman bertahap dari kosakata tunggal hingga rangkaian kalimat BISINDO melalui alur belajar terstruktur, halaman karakter khusus, dan kamus terpadu.
3. Menjaga privasi pembelajar dengan menjalankan seluruh pemrosesan kamera dan model visi komputer di perangkat pengguna tanpa mengunggah rekaman video ke server.

## Fitur utama

### Jalur belajar kalimat 4 unit

Halaman Belajar (`/learn`) menyajikan 23 kosakata kata inti BISINDO yang disusun dalam 4 unit dan 16 level. Setiap unit terdiri dari dua level pengenalan kosakata baru, satu level penyusunan kalimat (2 sampai 3 isyarat berurutan menggunakan kosakata dari unit berjalan atau sebelumnya), dan satu level ujian unit. Level pembuka pada keempat unit (`1.1`, `2.1`, `3.1`, `4.1`) langsung terbuka sehingga pengguna dapat menjelajah sesuai kebutuhan.

| Unit | Topik | Jumlah kosakata | Jumlah kalimat |
| :--- | :--- | :--- | :--- |
| Unit 1 | Perkenalan dan Identitas Diri | 6 | 4 |
| Unit 2 | Sopan Santun dan Konfirmasi | 5 | 5 |
| Unit 3 | Arah dan Lokasi | 5 | 5 |
| Unit 4 | Aktivitas, Keinginan, dan Perasaan | 7 | 6 |

### Halaman Huruf dan Angka

Halaman Karakter (`/characters`) memisahkan latihan ejaan jari Abjad A-Z (26 huruf) dan Angka 0-10 (11 angka) dari jalur kalimat utama. Di halaman ini tersedia tab kategori, modal panduan ciri khas BISINDO (misalnya bentuk dua tangan pada sejumlah huruf serta angka 6 sampai 10), batang penguasaan per kartu (0 sampai 100%), serta pilihan latihan campuran atau fokus pada satu karakter tertentu.

### Lima tahap latihan interaktif

Sesi latihan di `/lesson/:levelId` dan `/characters/practice/:category` menggabungkan lima jenis langkah sesuai tipe levelnya:

- Kartu telaah visual yang menampilkan ilustrasi vektor maskot chibi Rafael atau Kana (`ChibiSignDemonstrator`) beserta panduan posisi tangan dan konteks situasi.
- Kuis skenario empat pilihan dengan pintasan keyboard angka `1` sampai `4` dan tombol `Enter` untuk memeriksa atau melanjutkan.
- Kuis susun kalimat (`word-bank`) yang memutar urutan isyarat melalui `SentenceSignDemonstrator`, lalu meminta pengguna mengetuk kartu kata sesuai urutan yang diperagakan.
- Praktik kamera satu isyarat dengan umpan balik kecocokan waktu nyata.
- Praktik kamera kalimat berurutan (`chained-camera`) yang menampilkan bilah urutan slot dan memvalidasi setiap kata satu per satu sesuai urutan kalimat.

Pada seluruh langkah kamera, tersedia tombol "Tidak Bisa Pakai Kamera Sekarang" sebagai jalur aksesibilitas agar pengguna atau perangkat tanpa webcam tetap dapat menyelesaikan level.

### Kamus 60 isyarat BISINDO

Halaman Kamus (`/dictionary`) memuat seluruh 60 isyarat (23 kata, 26 abjad, dan 11 angka). Pengguna dapat mencari berdasarkan nama isyarat, terjemahan, atau deskripsi gerakan, menyaring berdasarkan kategori (`Semua`, `Kata`, `Abjad`, `Angka`), membuka detail gerakan di modal, lalu langsung berpindah ke latihan terkait.

### Mode tamu, akun, dan sinkronisasi cloud

Seluruh kemajuan belajar (XP, level, streak harian, kalender aktivitas mingguan, kombo, level terbuka/selesai, dan penguasaan karakter) disimpan secara otomatis di `localStorage` pada kunci `bisigo_state`. Ketika variabel lingkungan Supabase dikonfigurasi, pengguna dapat mendaftar atau masuk dengan email dan kata sandi di `/auth` untuk menyinkronkan data ke tabel `learner_progress` yang dilindungi kebijakan Row Level Security (`supabase/schema.sql`). Apabila pengguna memulai dari mode tamu lalu membuat akun, progres dari sesi tamu akan digabungkan otomatis ke akun terdaftar.

### Antarmuka dwibahasa, tema, dan audio adaptif

Pengguna dapat mengganti bahasa antarmuka antara Bahasa Indonesia dan Bahasa Inggris kapan saja. Materi yang dipelajari tetap BISINDO; dalam mode Inggris, label ditampilkan bersama padanan maknanya, misalnya `Makan (Eat)` atau `Terima Kasih (Thank You)`. Aplikasi juga menyediakan tema terang dan gelap yang tersimpan antar sesi, dukungan pengurangan animasi (`prefers-reduced-motion`), serta mixer audio Web Audio API di `/settings` untuk mengatur volume Master, musik latar adaptif saat latihan kamera, dan efek suara tombol atau kombo.

## Daftar 60 isyarat BISINDO

Kosakata jalur belajar (23 kata):

- Unit 1 (Perkenalan dan Identitas Diri): Saya, Kamu, Siapa, Laki-laki, Perempuan, Sahabat.
- Unit 2 (Sopan Santun dan Konfirmasi): Terima Kasih, Sama-sama, Apa, Betul, Salah.
- Unit 3 (Arah dan Lokasi): Mana, Kiri, Kanan, Atas, Bawah.
- Unit 4 (Aktivitas, Keinginan, dan Perasaan): Ingin, Menulis, Lagi, Waktu, Cinta, Kuat, Hubungan.

Kosakata halaman Huruf dan Angka (37 karakter):

- Abjad (26 huruf): A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z.
- Angka (11 bilangan): Nol (0), Satu (1), Dua (2), Tiga (3), Empat (4), Lima (5), Enam (6), Tujuh (7), Delapan (8), Sembilan (9), Sepuluh (10).

## Arsitektur deteksi kamera dan privasi

Pipa deteksi di `src/ml/detector.ts` dan `src/ml/confirmation.ts` berjalan lokal di peramban menggunakan TensorFlow Lite WebAssembly (`public/ml/wasm/tflite_web_api_client.js`) pada mode single-thread SIMD CPU. Pendekatan ini tidak bergantung pada WebGL maupun server inferensi eksternal.

Alur deteksi untuk setiap frame webcam bekerja sebagai berikut:

1. Gerbang tangan dua tahap memeriksa apakah terdapat tangan yang valid menggunakan model lokal `public/ml/mediapipe/hand_detector.tflite` (BlazePalm 192x192) dan `public/ml/mediapipe/hand_landmarks_detector.tflite` (224x224, ambang keberadaan tangan `>= 0.42`). Jika tidak ada tangan terverifikasi, detektor langsung mengembalikan hasil kosong.
2. Jika tangan terdeteksi, detektor isyarat SSD MobileNet sesuai kategori (`kata_v2.tflite`, `abjad_v2.tflite`, atau `angka_v2.tflite` di `public/ml/models/`) dijalankan pada area fokus tangan (`handRoi`), crop tengah, zoom tengah, dan cermin horizontal bila diperlukan.
3. Prediksi disaring agar kotak deteksinya tumpang tindih dengan tangan terverifikasi, lalu dievaluasi dengan aturan dominasi lintas-crop (`selectCrossCropPredictions`) pada ambang keyakinan `0.58`.
4. Untuk mencegah lonjakan satu frame yang keliru, isyarat baru dinyatakan cocok setelah lolos konfirmasi temporal (`stepSignConfirmation`) sebanyak 3 dari 4 frame beruntun sebagai kelas peringkat teratas.

Seluruh frame kamera diproses sementara di memori peramban untuk inferensi dan tidak pernah direkam atau dikirim ke server.

## Tech stack

- Frontend: React 19, TypeScript 5.7, Vite 6, React Router DOM v7 (code-splitting per rute)
- Styling dan UI: Tailwind CSS v3 (`darkMode: 'class'`), Framer Motion 12, Phosphor Icons, Canvas Confetti
- Visi komputer dan audio: TensorFlow Lite WebAssembly lokal (`public/ml/wasm/`) dengan model `.tflite` di `public/ml/`, serta Web Audio API untuk efek suara dan musik adaptif
- Autentikasi dan sinkronisasi data: Supabase (`@supabase/supabase-js`) dengan skema Postgres dan Row Level Security di `supabase/schema.sql` (opsional, aplikasi tetap berjalan penuh dengan penyimpanan lokal)
- Pengujian: `node --experimental-strip-types --test` untuk tes unit dan Puppeteer Core dengan Mozilla Firefox headless (`webgl.disabled = true`) untuk tes E2E

## Cara menjalankan secara lokal

### Prasyarat

- Node.js 18 atau lebih baru (disarankan Node.js 22+ untuk menjalankan skrip tes TypeScript bawaan)
- npm 9 atau lebih baru

### Menjalankan server pengembangan

1. Pasang seluruh dependensi proyek:
   ```bash
   npm install
   ```
2. Jika ingin mengaktifkan autentikasi dan sinkronisasi cloud Supabase, salin `.env.example` menjadi `.env.local`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`, lalu jalankan skema SQL di `supabase/schema.sql` pada SQL Editor proyek Supabase. Langkah ini opsional; tanpa `.env.local`, aplikasi berjalan dalam mode penyimpanan lokal.
3. Jalankan server pengembangan lokal:
   ```bash
   npm run dev
   ```
4. Buka alamat yang ditampilkan Vite di terminal (secara bawaan dikonfigurasi pada `http://localhost:3000`).

### Memeriksa tipe, build produksi, dan tes

```bash
npx tsc --noEmit
npm run build
npm test
node tests/e2e/firefox_e2e.mjs
```

## Pengujian dan evaluasi deteksi

Verifikasi teknis terakhir pada bundel produksi `dist/` mencatat hasil berikut:

- Tes unit (`npm test`): 26/26 pengujian lulus, mencakup validasi struktur kurikulum 4 unit dan 60 isyarat (`tests/curriculum.test.ts`), logika word-bank dan kamera berurutan (`tests/exerciseLogic.test.ts`), kurva XP, streak, dan kombo (`tests/progression.test.ts`), konfirmasi temporal multi-frame (`tests/signConfirmation.test.ts`), migrasi `localStorage` versi lama (`tests/stateMigration.test.ts`), serta logika penggabungan data cloud (`tests/supabaseSync.test.ts`).
- Kompilasi dan build (`npx tsc --noEmit && npm run build`): lulus tanpa galat tipe maupun galat bundling.
- Tes E2E peramban (`node tests/e2e/firefox_e2e.mjs`): 7/7 skenario lulus pada Mozilla Firefox headless dengan `webgl.disabled = true`, memverifikasi tampilan 4 unit `/learn`, alur latihan Unit 1 (`word-bank` salah dan benar serta `chained-camera`), halaman `/characters`, inferensi lokal TFLite WASM, mode terang dan gelap tanpa error konsol, serta migrasi state lama.
- Tolok ukur pengenalan isyarat (`tests/eval/evaluate_recognition.mjs`, rincian lengkap di `RECOGNITION_REPORT.md`): penambahan gerbang tangan dua tahap dan dominasi lintas-crop menurunkan false accept pada 40 citra negatif tanpa tangan dari 75,0% menjadi 0,0%, mempertahankan recall 54/55 (98,2%) pada citra referensi asli, cermin, dan skala kecil, menekan salah-kelas antar pasangan pada citra asli menjadi 1/1.156 (0,09%, disebabkan berkas referensi `D.jpg` yang identik dengan `O.jpg`), dengan rata-rata waktu siklus 106,2 ms pada CPU WASM Firefox.

## Panduan pengujian untuk dewan juri

1. Dari halaman beranda (`/`), penguji dapat langsung mencoba kuis tebak isyarat interaktif, lalu menekan "MULAI BELAJAR (GUEST)" untuk masuk ke jalur belajar tanpa perlu mendaftar.
2. Di halaman `/learn`, buka simpul Level `1.1` ("Kata Ganti & Tanya Siapa") untuk mencoba alur telaah visual, kuis konteks, dan praktik kamera. Buka Level `1.3` ("Rangkai Kalimat Perkenalan") untuk menguji latihan susun kalimat (`word-bank`) dan kamera berurutan (`chained-camera`).
3. Buka menu "HURUF & ANGKA" (`/characters`) untuk memeriksa tab Abjad (26 huruf), tab Angka (11 angka), tombol Tips, serta latihan per karakter.
4. Buka "KAMUS ISYARAT" (`/dictionary`) untuk menguji pencarian, filter kategori, dan dialog panduan detail.
5. Buka "PENGATURAN" (`/settings`) untuk mengganti bahasa (`ID`/`EN`), tema terang/gelap, mixer audio, izin kamera, atau mereset progres belajar.
6. Apabila perangkat pengujian tidak dilengkapi webcam atau akses kamera belum diizinkan, gunakan tombol "Tidak Bisa Pakai Kamera Sekarang" di bawah bingkai kamera untuk melanjutkan ke tahap berikutnya.

## Transparansi penggunaan AI, sumber model, dan keamanan

Pengembangan BisiGo menggunakan **Antigravity** sebagai coding assistant untuk penyusunan kode antarmuka, pengujian otomatis, serta integrasi alur deteksi kamera. Seluruh kode diverifikasi melalui kompilasi TypeScript ketat, tes unit, dan tes E2E peramban. Model deteksi isyarat BISINDO (`kata_v2.tflite`, `abjad_v2.tflite`, dan `angka_v2.tflite`) berasal dari repositori [Patuli-ML](https://github.com/Patuli-Pahlawan-Tuli/Patuli-ML/tree/main), dipadukan dengan model gerbang tangan MediaPipe lokal. Data pengguna dan frame video tidak dikirim ke server eksternal, kunci kredensial dikecualikan lewat `.gitignore`, dan akses data akun pada Supabase dibatasi per pengguna menggunakan Row Level Security (`auth.uid() = user_id`).

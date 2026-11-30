# E-Book MA Mafatihul Huda Cipari, Cilacap

Platform E-Book Interaktif & Manajemen Pembelajaran Digital (LMS) untuk **MA Mafatihul Huda Cipari, Cilacap**. Dibangun dengan React 19, TypeScript, Tailwind CSS v4, Express.js, PostgreSQL (Cloud SQL + Drizzle ORM), Firebase Auth, dan integrasi Gemini AI untuk Asisten Belajar.

---

## Fitur Utama

1. **Tiga Peran Pengguna (RBAC)**:
   - **Admin**: Dashboard statistik & grafik, manajemen akun Guru & Siswa (CRUD, reset sandi, impor/ekspor CSV/Excel), manajemen kelas/rombel/kenaikan kelas, 20+ mata pelajaran & guru pengampu, tahun ajaran & kurikulum, manajemen & persetujuan e-book, bank soal, laporan + backup/restore JSON + log aktivitas, pengumuman, dan pengaturan identitas madrasah (logo, banner, batas unggah, mode demo, papan literasi, asisten AI).
   - **Guru**: Dashboard pemantauan kelas & progres membaca siswa, Editor E-Book Interaktif drag-and-drop (19 jenis blok konten termasuk Ayat Al-Qur'an RTL, rumus LaTeX KaTeX, video/audio, flashcard, accordion, peta konsep, glosarium, latihan, dan simulasi interaktif), pengajuan publikasi, manajemen kuis (8 tipe soal, acak soal, timer, KKTP, penilaian esai manual, ekspor nilai), tugas & umpan balik, serta forum diskusi.
   - **Siswa**: Dashboard personal (sapaan, lanjutkan membaca, target membaca harian, XP/Level, lencana, papan literasi anonim), Perpustakaan Digital (pencarian, filter mapel/kategori/semester, favorit), E-Book Reader (mode gulir/halaman, daftar isi, zoom, ukuran huruf, layar penuh, mode terang/sepia/malam, bookmark, stabilo & catatan pribadi, Text-to-Speech Bahasa Indonesia, dukungan PDF & EPUB), pengerjaan kuis 8 tipe soal, pengumpulan tugas teks/dokumen/foto, nilai & cetak sertifikat ketuntasan, serta forum diskusi.

2. **Keamanan & Privasi**:
   - Kata sandi di-hash menggunakan `crypto.scryptSync` dengan salt acak per pengguna.
   - Autentikasi berbasis Bearer token di memori (tidak disimpan di `localStorage`/`sessionStorage`) dan dukungan Google Sign-In via Firebase Auth.
   - Berkas unggahan divalidasi tipe/ekstensi, dibatasi ukurannya oleh pengaturan Admin, dan dilindungi tautan bertanda tangan (*signed URL*).
   - Asisten AI berjalan di sisi server, menyaring data pribadi siswa (PII), dan otomatis terkunci saat siswa sedang mengerjakan kuis aktif.

---

## Konfigurasi & Instalasi

### 1. Prasyarat
- Node.js 20+
- PostgreSQL / Cloud SQL (PostgreSQL)

### 2. Variabel Lingkungan
Salin `.env.example` dan sesuaikan variabel berikut (di lingkungan AI Studio, variabel Cloud SQL & Gemini dikelola otomatis melalui panel Secrets/Integrasi):
- `GEMINI_API_KEY`: Kunci API untuk fitur Asisten Belajar AI di server.
- `APP_URL`: URL aplikasi publik.
- `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` (atau `DB_*` sesuai koneksi PostgreSQL Anda).
- `SESSION_SECRET`: Kunci penandatanganan sesi (opsional di pengembangan, wajib diisi string acak kuat di produksi).

### 3. Instalasi & Menjalankan Aplikasi
```bash
npm install
npm run dev
```
Untuk produksi:
```bash
npm run build
npm start
```
Aplikasi berjalan di port `3000`. Saat permintaan `/api/*` pertama kali diterima, sistem otomatis menyemai struktur awal (3 peran, 20 mata pelajaran MA, kelas X/XI/XII, contoh e-book interaktif, kuis 8 tipe soal, tugas, pengumuman, dan akun pengujian).

---

## Akun Pengujian Awal (Mode Demo)

> **Penting sebelum operasional resmi**: Admin dapat menonaktifkan panel akun demo di halaman Login melalui menu **Pengaturan → Mode Demo Pengujian** dan segera mengganti kata sandi bawaan.

| Peran | Username / NIS | Kata Sandi |
| :--- | :--- | :--- |
| **Admin** | `admin` | `admin123` |
| **Guru** | `guru.ahmad` / `guru.siti` | `guru123` |
| **Siswa** | `2025001` (atau NISN `0081234561`) | `siswa123` |

---

## Panduan Singkat Pengguna

- **Admin**: Masuk sebagai Admin, buka **Pengaturan** untuk mengunggah logo resmi dan banner madrasah, kelola data siswa/guru melalui impor CSV, dan tinjau pengajuan e-book guru pada menu **Persetujuan Materi**.
- **Guru**: Buka **Buat E-Book** untuk menyusun bab dan blok interaktif secara visual, lihat pratinjau langsung, lalu kirim pengajuan publikasi ke Admin. Gunakan menu **Kuis** dan **Tugas** untuk evaluasi serta ekspor nilai ke Excel/CSV.
- **Siswa**: Masuk menggunakan NIS/NISN, buka **Perpustakaan** untuk membaca e-book (gunakan fitur penanda, catatan, TTS, dan mode malam), kerjakan **Kuis** & **Tugas**, lalu cetak sertifikat ketuntasan pada menu **Nilai Saya**.

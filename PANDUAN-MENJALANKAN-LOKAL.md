# Panduan Lengkap Menjalankan Aplikasi Lokal — Jurnal Ilmiah Peuradeun (OJS 3 Clone + MySQL Laragon)

Panduan ini disusun khusus untuk environment lokal laptop Anda (**Windows + Laragon + MySQL 8.4 + Node.js v22**) pada direktori proyek `D:\Jurnal Ilmiah Peuradeun`.

Seluruh dependensi (`node_modules/`), aset gambar, file galley PDF, database MySQL `jurnal_peuradeun`, serta build produksi sudah dikonfigurasi di laptop Anda. Ikuti **Bagian 1** jika ingin langsung menjalankan aplikasi sekarang, atau **Bagian 2** jika melakukan setup ulang/reset dari awal.

---

## Ringkasan Spesifikasi Environment Terpasang

| Komponen | Lokasi / Nilai di Laptop Anda |
| :--- | :--- |
| **Folder Proyek** | `D:\Jurnal Ilmiah Peuradeun` |
| **Node.js & npm** | `C:\laragon\bin\nodejs\node-v22` (`Node v22.23.5`, `npm 10.9.9`) |
| **Git** | `C:\laragon\bin\git\cmd` (`Git 2.47.1`) |
| **MySQL Laragon** | `C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin` (`MySQL 8.4.3`, port `3306`) |
| **Database MySQL** | `jurnal_peuradeun` (Host `127.0.0.1`, Port `3306`, User `root`, Password kosong) |
| **URL Utama Aplikasi** | `http://localhost:3000/index.php/jipeuradeun` |

---

## BAGIAN 1: Cara Langsung Menjalankan di Laptop Ini (Siap Pakai)

Karena database `jurnal_peuradeun` di MySQL Laragon dan folder `node_modules` sudah terpasang, Anda hanya perlu **3 langkah** untuk menjalankan aplikasi:

### Langkah 1: Pastikan MySQL Laragon Menyala
1. Buka aplikasi **Laragon**.
2. Pastikan service **MySQL** dalam keadaan aktif/berjalan di port `3306` (jika belum menyala, klik tombol **Start All** atau jalankan **MySQL** dari panel Laragon).
3. *(Opsional)* Jika ingin memastikan MySQL menyala lewat PowerShell:
   ```powershell
   Test-NetConnection -ComputerName 127.0.0.1 -Port 3306
   ```
   Pastikan hasilnya menampilkan `TcpTestSucceeded : True`.

### Langkah 2: Buka Terminal pada Folder Proyek
Pilih salah satu cara berikut:
- **Cara A (Direkomendasikan — Terminal Laragon)**:
  1. Di jendela **Laragon**, klik tombol **Terminal** (atau klik kanan -> **Terminal**). Terminal Laragon otomatis mengenali `node`, `npm`, `git`, dan `mysql`.
  2. Pindah ke folder proyek:
     ```powershell
     cd "D:\Jurnal Ilmiah Peuradeun"
     ```
- **Cara B (PowerShell Biasa / Terminal VS Code)**:
  1. Buka terminal di `D:\Jurnal Ilmiah Peuradeun`.
  2. Karena di laptop ini `Node.js` dan `Git` berada di dalam folder Laragon (bukan PATH global Windows), jalankan perintah berikut **satu kali per sesi terminal** agar `node`, `npm`, `npx`, dan `git` dikenali:
     ```powershell
     $env:PATH = "C:\laragon\bin\nodejs\node-v22;C:\laragon\bin\git\cmd;C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin;" + $env:PATH
     ```
  3. Verifikasi dengan:
     ```powershell
     node -v
     npm -v
     ```
     Harus muncul versi `v22.x` dan `10.x`.

### Langkah 3: Jalankan Server Next.js
Anda dapat memilih mode **Development** atau mode **Production**:

- **Opsi A — Mode Development** (cocok jika ingin mengubah kode sambil melihat perubahan otomatis):
  ```powershell
  npm run dev
  ```
- **Opsi B — Mode Production** (lebih cepat, halaman stabil, hasil build sudah tersedia):
  ```powershell
  npm run start
  ```

Tunggu hingga muncul tulisan `✓ Ready` di terminal, lalu buka browser ke:
- **http://localhost:3000/index.php/jipeuradeun**  
*(Membuka `http://localhost:3000` juga otomatis dialihkan ke `/index.php/jipeuradeun`).*

> **Cara Menghentikan Server**: Klik jendela terminal lalu tekan **`Ctrl + C`** (jika ditanya `Terminate batch job (Y/N)?`, ketik `Y` lalu `Enter`).

---

## BAGIAN 2: Panduan Setup dari Awal / Reset Ulang Database (Jika Diperlukan)

Gunakan langkah ini jika Anda meng-clone ulang proyek di folder/laptop lain atau ingin mereset database `jurnal_peuradeun` menjadi bersih seperti semula.

### 1. Buat Database MySQL (Jika Belum Ada)
1. Pastikan MySQL Laragon berjalan.
2. Buka **HeidiSQL** (atau terminal MySQL Laragon) pada sesi **`Laragon.MySQL`** (`127.0.0.1:3306`, user `root`, password kosong), atau jalankan via terminal:
   ```powershell
   mysql -h 127.0.0.1 -P 3306 -u root -e "CREATE DATABASE IF NOT EXISTS jurnal_peuradeun CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```

### 2. Siapkan File `.env`
Jika file `.env` belum ada, salin dari `.env.example`:
```powershell
Copy-Item .env.example .env
```
Lalu buka `.env` dan isi nilainya seperti berikut (ubah `AUTH_SECRET` dengan string acak minimal 32 karakter):
```env
DATABASE_URL="mysql://root:@127.0.0.1:3306/jurnal_peuradeun"
AUTH_SECRET="ganti-dengan-string-acak-rahasia-minimal-32-karakter-di-lokal-anda"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
```
*(Untuk membuat `AUTH_SECRET` acak cepat via Node.js di terminal: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).*

### 3. Install Dependensi Node.js (Jika `node_modules` Belum Ada)
```powershell
npm install
```

### 4. Generate Prisma Client, Push Skema & Seed Data Awal
Jalankan secara berurutan:
```powershell
npm run db:generate
npm run db:push
npm run db:seed
```
Penjelasan proses:
- `npm run db:generate` -> membentuk `@prisma/client` sesuai `prisma/schema.prisma` (provider MySQL).
- `npm run db:push` -> membuat 12 tabel di database MySQL `jurnal_peuradeun`.
- `npm run db:seed` (menjalankan `tsx prisma/seed.ts`) -> mengisi otomatis:
  - **4 akun demo RBAC**
  - **29 halaman informasi & kebijakan editorial** dari `prisma/data/static-pages.json`
  - **4 issue jurnal** (`Vol. 14 No. 3 (2026)` aktif + 3 arsip)
  - **7 artikel terbit**, termasuk naskah utama `./seed-manuscripts/Naskah Sectoral Transmission of Islamic Banking Financing to Real GDP - Insights from Indonesia and Malaysia .pdf` (**Article ID 7**, `Pages: 2211-2244`, `DOI: 10.26811/jip.v14i3.2211`, **54 referensi bibliografi**, **`85.939` karakter indeks full-text**, dan galley PDF **33 halaman** ter-stamp metadata edisi di `storage/galleys/`).

### 5. Verifikasi TypeScript & Build Produksi (Saat Memakai Mode Production)
```powershell
npx tsc --noEmit
npm run build
npm run start
```
> **Catatan Penting**: Jika baru mengubah kode atau mereset `.next`, hentikan dulu server (`Ctrl + C`) sebelum menjalankan `npm run build`.

---

## BAGIAN 3: Membuka & Mengelola Database di HeidiSQL

Sesuai konfigurasi `Laragon.MySQL` di HeidiSQL Anda:
1. Buka **HeidiSQL** (bisa dari panel Laragon klik tombol **Database**).
2. Pilih sesi **`Laragon.MySQL`**:
   - **Network type**: `MariaDB or MySQL (TCP/IP)`
   - **Hostname / IP**: `127.0.0.1`
   - **User**: `root`
   - **Password**: *(kosongkan)*
   - **Port**: `3306`
3. Klik **Open**.
4. Di panel kiri, pilih database **`jurnal_peuradeun`**. Anda akan melihat **12 tabel**:

| Nama Tabel | Fungsi Utama |
| :--- | :--- |
| `user` | Akun pengguna beserta role OJS (`ADMIN`, `EDITOR_IN_CHIEF`, `REVIEWER`, `AUTHOR`, dll.) |
| `journalconfig` | Metadata profil jurnal (ISSN, DOI prefix, Editor-in-Chief, akreditasi Sinta 1, lisensi) |
| `issue` | Daftar edisi/terbitan (`Vol. 14 No. 3 (2026)`, arsip edisi sebelumnya, status `isCurrent`) |
| `article` | Seluruh naskah dan artikel terbit, abstrak, kata kunci, DOI, halaman, dan `fullTextIndex` (`LONGTEXT`) |
| `articleauthor` | Penulis tiap artikel lengkap dengan urutan, afiliasi, ORCID, dan `isCorresponding` |
| `citationreference` | Daftar pustaka terstruktur tiap artikel (mis. 54 referensi milik Article ID `7`) + tautan DOI |
| `articlegalley` | File PDF galley ter-stamp (`filePath`, `pageCount`, jumlah unduhan) |
| `reviewassignment` | Penugasan reviewer double-blind, rekomendasi, dan catatan review |
| `editoriallog` | Jejak riwayat tahapan editorial tiap submission |
| `staticpage` | 29 halaman informasi/kebijakan editorial HTML (`Editorial Team`, `Publication Ethics`, dll.) |
| `visitorstat` | Statistik kunjungan pembaca & rincian per negara |
| `reviewerapplication` | Data pendaftar dari formulir *Become a Reviewer* |

---

## BAGIAN 4: Daftar Akun Demo & Cara Menguji Fitur End-to-End

### Kredensial Akun Demo
Buka **`http://localhost:3000/index.php/jipeuradeun/login`** (tersedia juga tombol isi cepat *Demo Accounts* di layar login):

| Role | Email | Password | Hak Akses Utama |
| :--- | :--- | :--- | :--- |
| **Editor-in-Chief** | `editor@peuradeun-demo.local` | `DemoEditor123!` | Kelola semua naskah, tugaskan reviewer, copyediting, upload/stamp PDF galley, *Publish Article*, kelola Issue |
| **Admin / Journal Manager** | `admin@peuradeun-demo.local` | `DemoAdmin123!` | Akses penuh pengaturan jurnal, Issue, User Management, dan publikasi |
| **Reviewer** | `reviewer@peuradeun-demo.local` | `DemoReviewer123!` | Review naskah yang ditugaskan (*double-blind peer review*), kirim evaluasi & rekomendasi |
| **Author** | `author@peuradeun-demo.local` | `DemoAuthor123!` | Ajukan naskah baru (wizard 5 langkah), pantau status submission, upload revisi |

### Skenario Pengujian Lengkap (Dari Upload Naskah Sampai Terbit Otomatis)
1. **Jelajahi Tampilan Publik (Reader)**:
   - Beranda: `http://localhost:3000/index.php/jipeuradeun`
   - Edisi Aktif & Arsip: `/index.php/jipeuradeun/issue/current` dan `/index.php/jipeuradeun/issue/archive`
   - Detail Naskah Utama PDF Terlampir (`2211-2244`): `http://localhost:3000/index.php/jipeuradeun/article/view/7`  
     *(Coba tombol sitasi `APA`/`IEEE`/`Chicago`/`BibTeX`/`RIS`, cek 54 daftar pustaka, dan klik **`FULL PDF`** untuk membuka pembaca PDF 33 halaman ter-stamp metadata).*
2. **Submit Naskah sebagai Author**:
   - Login dengan akun **Author** (`author@peuradeun-demo.local`).
   - Buka menu **Submit Paper** -> `/index.php/jipeuradeun/submissions` dan lengkapi wizard **5 langkah** (Checklist -> Upload PDF -> Metadata Penulis/Abstrak/Referensi -> Konfirmasi -> Submit).
3. **Terbitkan sebagai Editor (Auto-Stamp & Auto-Propagation)**:
   - Logout lalu login dengan akun **Editor-in-Chief** (`editor@peuradeun-demo.local`).
   - Buka **Dashboard / Submissions** (`/index.php/jipeuradeun/submissions`), pilih naskah berstatus `SUBMITTED`.
   - Atur tahapan review/production, lalu pada panel **Publish Article**: pilih edisi target (`Vol. 14 No. 3 (2026)`), isi rentang halaman (misal `2245-2260`), isi suffix DOI, centang auto-stamp PDF jika ingin menempelkan metadata edisi ke halaman PDF, lalu klik **Publish**.
   - **Verifikasi Propagasi Otomatis**: Artikel baru langsung muncul seketika di:
     - Bagian **Current Issue** di Homepage (`/index.php/jipeuradeun`)
     - Widget **Latest publications** di Sidebar kanan seluruh halaman
     - Halaman **Current Issue** & detail Issue
     - Pencarian **Search** (`/index.php/jipeuradeun/search`), **Author Index** (`/index.php/jipeuradeun/search/authors`), dan **Journal Statistics** (`/index.php/jipeuradeun/statistics`)
     - **Web Feeds XML**: `/index.php/jipeuradeun/gateway/plugin/WebFeedGatewayPlugin/atom`, `rss2`, dan `rss`
     - **OAI-PMH 2.0**: `/index.php/jipeuradeun/oai?verb=ListRecords&metadataPrefix=oai_dc`
4. **Kelola Issue & User (Editor/Admin)**:
   - Buka `/index.php/jipeuradeun/manageIssues` untuk membuat/mengaktifkan edisi baru (`Set as Current Issue`), atau mengelola role akun pengguna.

---

## BAGIAN 5: Troubleshooting Masalah Umum

### 1. `'node' / 'npm' / 'npx' is not recognized as an internal or external command`
**Penyebab**: Terminal yang dipakai bukan Terminal Laragon dan PATH Laragon belum dimuat.  
**Solusi**: Gunakan tombol **Terminal** di Laragon, **atau** jalankan di PowerShell:
```powershell
$env:PATH = "C:\laragon\bin\nodejs\node-v22;C:\laragon\bin\git\cmd;C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin;" + $env:PATH
```

### 2. `Can't reach database server at 127.0.0.1:3306`
**Penyebab**: Service MySQL Laragon sedang berhenti (`Stopped`).  
**Solusi**: Buka **Laragon** -> klik **Start All** (atau start service **MySQL**), tunggu port `3306` hijau, lalu jalankan ulang perintah Anda.

### 3. `P1000: Authentication failed` atau `Unknown database 'jurnal_peuradeun'`
**Penyebab**: Password user MySQL di `.env` tidak cocok dengan MySQL Laragon Anda, atau database `jurnal_peuradeun` belum dibuat.  
**Solusi**: Pastikan `DATABASE_URL` di `.env` sesuai (default Laragon: `"mysql://root:@127.0.0.1:3306/jurnal_peuradeun"`), dan jalankan query `CREATE DATABASE IF NOT EXISTS jurnal_peuradeun CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;` di HeidiSQL / terminal MySQL.

### 4. `Error: AUTH_SECRET environment variable must be set in production`
**Penyebab**: Menjalankan `npm run start` saat `.env` tidak ada atau baris `AUTH_SECRET` kosong.  
**Solusi**: Pastikan file `.env` ada di root proyek dan `AUTH_SECRET="..."` sudah terisi minimal 32 karakter.

### 5. `Port 3000 is already in use`
**Penyebab**: Sudah ada terminal/server lain yang memakai port `3000`.  
**Solusi**: Tutup terminal server sebelumnya (`Ctrl + C`), atau jalankan pada port lain:
```powershell
npx next start -p 3001
# atau mode dev:
npx next dev -p 3001
```

### 6. Error `EPERM` / file terkunci saat menjalankan `npm run build` di Windows
**Penyebab**: Anda menjalankan `npm run build` sementara server `npm run start` atau `npm run dev` masih aktif mengunci folder `.next`.  
**Solusi**: Hentikan server yang aktif terlebih dahulu (`Ctrl + C`), hapus folder `.next` jika perlu (`Remove-Item -Recurse -Force .next`), lalu jalankan `npm run build` lagi.

---

## BAGIAN 6: Catatan Keamanan & Git

- **JANGAN PERNAH** meng-commit file `.env`, folder `storage/`, `node_modules/`, atau `.next/` ke GitHub. Semua pola tersebut sudah diblokir otomatis di [`.gitignore`](./.gitignore).
- Jika ingin melakukan `git pull` / `git push`, selalu cek `git status` agar tidak ada credential atau secret yang ikut terunggah.

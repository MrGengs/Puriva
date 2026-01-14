# Puriva

Puriva adalah sistem sterilisasi UV-C berbasis AI yang menggunakan teknologi ultraviolet untuk mensterilkan makanan dengan akurasi AI hingga 89% dan dapat mengurangi bakteri hingga 94%.

## 📋 Tentang Aplikasi

Puriva adalah solusi sterilisasi makanan yang menggabungkan teknologi UV-C (ultraviolet-C) dengan kecerdasan buatan (AI) untuk menentukan waktu sterilisasi optimal berdasarkan jenis makanan. Sistem ini dirancang untuk memastikan keamanan pangan dengan mengurangi bakteri dan kontaminan secara efektif.

### Fitur Utama

- **Scan Makanan dengan AI**: Identifikasi jenis makanan menggunakan AI untuk menentukan waktu sterilisasi
- **Kontrol Sterilisasi**: Kontrol manual dan otomatis proses sterilisasi UV-C
- **Monitoring Real-time**: Monitoring status chamber UV-C secara real-time
- **Rekomendasi AI**: Rekomendasi waktu sterilisasi berbasis AI (akurasi 89%)
- **History**: Riwayat proses sterilisasi
- **Inventory Management**: Manajemen menu dan inventori makanan

### Parameter yang Dimonitor

Aplikasi ini memantau berbagai parameter sterilisasi:

- **Chamber Temperature** - Suhu chamber UV-C
- **UV-C Exposure Time** - Waktu paparan UV-C (ditentukan AI)
- **Food Type** - Jenis makanan (terdeteksi AI)
- **Sterilization Status** - Status proses sterilisasi
- **Ready Menus** - Menu yang siap digunakan

### Efektivitas

- **Reduksi Bakteri**: Hingga 94% pengurangan bakteri
- **Akurasi AI**: 89% akurasi dalam menentukan waktu sterilisasi optimal
- **UV-C Technology**: Teknologi ultraviolet-C untuk sterilisasi efektif

## 🚀 Cara Menggunakan

### 1. Akses Aplikasi

- Buka file `index.html` di browser untuk melihat halaman utama
- Atau deploy ke Firebase Hosting untuk akses online

### 2. Registrasi & Login

- Klik tombol **Login** di halaman utama
- Atau akses langsung ke `auth.html`
- Pilih metode login:
  - **Email & Password**: Daftar dengan email dan password baru
  - **Google Sign-In**: Login menggunakan akun Google

### 3. Dashboard (Beranda)

Setelah login, Anda akan diarahkan ke halaman Dashboard yang menampilkan:

- **UV Chamber Status**: Status chamber sterilisasi
- **Quick Stats**: Statistik cepat (suhu, menu siap, waktu AI)
- **Recent Activity**: Aktivitas sterilisasi terbaru

**Cara Menggunakan Dashboard:**
- Lihat status chamber di bagian atas
- Monitor suhu dan kondisi chamber
- Lihat menu yang sudah siap digunakan

### 4. Scan Makanan

- Akses melalui menu **Scan** di navigasi bawah
- Gunakan kamera untuk memindai makanan
- Sistem AI akan mengidentifikasi jenis makanan
- Lihat hasil identifikasi dan waktu sterilisasi yang direkomendasikan

**Cara Menggunakan Scan:**
- Klik tombol **Scan Now**
- Arahkan kamera ke makanan
- Tunggu proses identifikasi AI
- Lihat hasil identifikasi dan rekomendasi waktu sterilisasi
- Pilih untuk melanjutkan ke proses sterilisasi

### 5. Kontrol Sterilisasi

- Akses melalui menu **Kontrol** di navigasi bawah
- Kontrol proses sterilisasi UV-C
- Pilih mode:
  - **Automatic**: Menggunakan rekomendasi AI
  - **Manual**: Set waktu sterilisasi secara manual

**Cara Menggunakan Kontrol:**
- Pilih mode sterilisasi (Automatic/Manual)
- Jika Automatic: Waktu akan diatur berdasarkan rekomendasi AI
- Jika Manual: Set waktu sterilisasi secara manual
- Klik **Start Sterilization** untuk memulai proses
- Monitor progress sterilisasi
- Proses akan selesai secara otomatis

### 6. History

- Akses melalui menu **History** di navigasi bawah
- Lihat riwayat semua proses sterilisasi
- Filter berdasarkan tanggal
- Lihat detail setiap proses

**Fitur History:**
- Daftar semua proses sterilisasi
- Detail setiap proses (waktu, jenis makanan, durasi)
- Filter dan pencarian
- Export data

### 7. Menu Management

- Akses melalui menu **Menu** di navigasi bawah
- Kelola daftar menu makanan
- Tambah, edit, atau hapus menu
- Set waktu sterilisasi default untuk setiap menu

### 8. Profile

- Akses melalui menu **Profile** di navigasi bawah
- Lihat dan edit informasi profil
- Kelola pengaturan akun
- Riwayat aktivitas

## 🛠️ Teknologi yang Digunakan

- **Frontend**: HTML5, CSS3, JavaScript (Vanilla)
- **Backend**: Firebase
  - Firebase Authentication (Email/Password & Google)
  - Cloud Firestore (Database)
  - Realtime Database (Real-time updates)
  - Firebase Hosting
- **AI/ML**: 
  - Computer Vision untuk identifikasi makanan
  - Machine Learning untuk rekomendasi waktu sterilisasi
- **Libraries**:
  - Tailwind CSS (styling)
  - Font Awesome (ikon)

## 📁 Struktur File

```
Puriva/
├── index.html              # Halaman utama/landing page
├── auth.html               # Halaman login & registrasi
├── beranda.html            # Dashboard monitoring
├── scan.html               # Scan makanan dengan AI
├── kontrol.html            # Kontrol sterilisasi
├── history.html            # Riwayat sterilisasi
├── menu.html               # Manajemen menu
├── profile.html            # Profil pengguna
├── js/                     # JavaScript files
│   ├── firebase-init.js    # Firebase initialization
│   ├── auth-check.js       # Authentication check
│   └── ...
├── css/                    # CSS files
│   └── style.css           # Styling utama
├── image/                  # Images (logo, assets)
└── firebase.json           # Konfigurasi Firebase Hosting
```

## 🔧 Setup & Deployment

### Setup Lokal

1. Clone atau download repository
2. Buka file `index.html` di browser
3. Untuk fitur lengkap, setup Firebase:
   - Buat project di [Firebase Console](https://console.firebase.google.com)
   - Update konfigurasi di `js/firebase-init.js`
   - Enable Authentication (Email/Password & Google)
   - Buat Firestore Database
   - Setup Realtime Database

### Deploy ke Firebase Hosting

1. Install Firebase CLI:
   ```bash
   npm install -g firebase-tools
   ```

2. Login ke Firebase:
   ```bash
   firebase login
   ```

3. Deploy:
   ```bash
   firebase deploy
   ```

## 📱 Fitur Mobile

Aplikasi ini responsive dan dapat digunakan di:
- Desktop (browser)
- Tablet
- Smartphone (mobile web app)

## 🔐 Keamanan

- Semua halaman dilindungi dengan authentication guard
- Data pengguna disimpan dengan aman di Firebase
- Firestore Security Rules mengatur akses data
- Proses sterilisasi dilindungi dengan kontrol akses

## ⚠️ Peringatan Keamanan

- **UV-C Radiation**: UV-C dapat berbahaya bagi mata dan kulit
- Pastikan chamber UV-C tertutup rapat selama proses sterilisasi
- Jangan melihat langsung ke lampu UV-C
- Ikuti petunjuk keselamatan yang disediakan

## 📞 Kontak & Support

Untuk pertanyaan atau dukungan, hubungi tim pengembang.

## 👥 Tim Pengembang

- **Sugeng Margono** - Software
- **Maheswara Rizal Hafidz** - IoT

## 📄 Lisensi

© 2024 Puriva. All rights reserved.

---

**Catatan**: Pastikan konfigurasi Firebase sudah benar sebelum menggunakan aplikasi. Beberapa fitur memerlukan koneksi internet dan autentikasi pengguna. Untuk scan makanan dengan AI, pastikan koneksi internet stabil. Pastikan perangkat UV-C terhubung dan berfungsi dengan baik sebelum melakukan sterilisasi.

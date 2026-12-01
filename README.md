# 🌿 HolistiCare — Ekosistem Klinik, Praktek Dokter, Terapi & Homecare Lokal

Platform web responsif (*PC, Laptop, Tablet, Android, & macOS*) untuk digitalisasi manajemen **klinik dokter, klinik terapi/holistik, praktek dokter rumahan**, serta **direktori & pemesanan perawat/bidan homecare lokal daerah**, yang dilengkapi **Clinical Co-Pilot AI** khusus tenaga medis.

---

## 🛠️ Tech Stack
* **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide React Icons
* **Backend:** Node.js, Express, Supabase Auth + PostgreSQL (RLS), OpenAI-Compatible SDK (Google Gemini, OpenAI, OpenRouter, Groq)
* **Arsitektur:** Terpisah (*Decoupled*): `client/` (Port 3000) dan `server/` (Port 5000)

---

## 📋 Modul & Fitur Utama
1. **Portal Publik & Pasien (Direktori Terpadu):**
   * Pencarian Klinik, Praktek Dokter Rumahan, Terapi & Perawat/Bidan Homecare berdasarkan kota, kecamatan, keahlian, dan badge verifikasi STR/SIP.
   * Booking jadwal klinik & pemesanan kunjungan homecare dengan pelacakan status (`Menunggu` → `Diterima` → `Dalam Perjalanan` → `Selesai`) dan riwayat invoice.
2. **Dashboard Manajemen Klinik, Terapi & Praktek Rumahan:**
   * Antrean pasien *walk-in* & *booking* online, manajemen layanan & tarif transparan, profil praktek & STR/SIP, serta pembuatan & pelunasan invoice.
3. **Dashboard Perawat & Bidan Homecare Lokal:**
   * Terima/tolak permintaan kunjungan rumah, update status perjalanan, manajemen tarif layanan, dan invoice.
4. **Clinical Co-Pilot AI (Khusus Tenaga Medis):**
   * Wawancara anamnesis terpimpin 1-pertanyaan per langkah, *BodyMap Visualizer*, tanda vital, *Red Flag* IGD, dan generator Resume Medis SOAP otomatis.

---

## 🚀 Panduan Menjalankan Aplikasi

### 1. Setup Database Supabase
Jalankan seluruh skrip SQL di [`server/schema.sql`](server/schema.sql) pada **Supabase Dashboard → SQL Editor → Run** untuk membuat tabel `profiles`, `providers`, `services`, `patients`, `bookings`, `consultation_sessions`, `invoices`, dan kebijakan RLS.

### 2. Jalankan Backend & Frontend
```bash
npm run dev
```
Atau jalankan terpisah:
- Backend: `cd server && npm run dev` (`http://localhost:5000`)
- Frontend: `cd client && npm run dev` (`http://localhost:3000`)

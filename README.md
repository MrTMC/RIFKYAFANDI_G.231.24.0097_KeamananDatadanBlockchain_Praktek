# AidTrace Receipt

Sistem tanda terima distribusi bantuan pendidikan berbasis wallet. Admin mencatat distribusi,
penerima mengonfirmasi dengan wallet miliknya sendiri, dan **siapa pun** dapat memverifikasi bahwa
catatan tidak diubah diam-diam — buktinya tersimpan di **Solana devnet**.

Disusun oleh **Rifky Afandi (G.231.24.0097)** — Teknik Informatika, FTIK Universitas Semarang.

> Jaringan yang dipakai adalah **Solana devnet** (jaringan uji, SOL gratis dari faucet).
> Tidak ada dana yang berpindah lewat aplikasi ini: uang tetap disalurkan lewat bank, blockchain
> hanya menyimpan **bukti**.

---

## Arsitektur

```
Browser (React)            Server (TanStack Start)              Penyimpanan
───────────────            ───────────────────────              ───────────
Phantom wallet  ──login──▶ verifikasi tanda tangan ed25519  ──▶ Supabase Postgres
                           cookie sesi httpOnly (HMAC)          (nama, wallet, record,
Phantom wallet  ──memo──▶  Solana devnet ◀── server membaca      salt, jejak audit)
                           transaksi & memeriksa memo+signer
Halaman Audit   ──────────────────────────▶ Solana devnet (verifikasi langsung, tanpa percaya server)
```

| Data | Disimpan di | Siapa yang bisa melihat |
| --- | --- | --- |
| Nama penerima | Database (server) | Admin, dan penerima itu sendiri |
| ID penerima, wallet, salt, hash, nominal yang dilaporkan diterima | Database | **Admin dan pemilik distribusi saja** |
| Program, jenjang, nominal resmi, tanggal, periode, status, tanda tangan transaksi | Database | Publik (halaman Audit), **tanpa identitas penerima** |
| `recordId` + hash + status | Solana devnet (memo) | Publik |
| Sesi login | Cookie httpOnly bertanda tangan | Browser pemilik |

**Aturan keamanan utama**

- Browser **tidak pernah** memegang kunci database. Semua baca/tulis lewat server; RLS di Supabase
  menolak akses langsung dari API publik.
- **Data disaring per peran di server**, bukan di tampilan: tamu dan penerima lain hanya menerima
  baris anonim (tanpa ID penerima, wallet, salt, hash, nominal yang dilaporkan diterima). Penerima A
  tidak bisa melihat atau memverifikasi penuh distribusi penerima B, termasuk lewat DevTools.
  Respons server function juga bertanda `Cache-Control: private, no-store`.
- Peran (admin/penerima) ditentukan **server dari database**, setelah pengguna membuktikan
  kepemilikan wallet dengan menandatangani pesan login (domain + waktu + nonce sekali pakai).
- Distribusi & konfirmasi **baru tersimpan** setelah server membaca transaksinya di devnet dan
  memastikan memo cocok serta ditandatangani wallet yang sah (admin / penerima pemilik).
- Tidak ada data pribadi di blockchain. Hash = SHA-256 dari
  `{amount, date, period, program, recipientId, recordId, salt}`.

Ancaman yang dimitigasi: **T1** admin mengonfirmasi atas nama penerima · **T2** wallet admin /
wallet ganda didaftarkan sebagai penerima · **T3** data pribadi bocor ke chain · **T5** data diubah
setelah dicatat · **T8** phishing seed phrase · **T10** bypass peran di frontend · **T11** memo palsu.

---

## 1. Siapkan database (Supabase, gratis)

1. Daftar di <https://supabase.com> → **New project** (region: Southeast Asia/Singapore). Simpan
   password database.
2. Buka **SQL Editor** → **New query** → tempel seluruh isi [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
   File ini aman dijalankan ulang: setiap kali aplikasi diperbarui dan `schema.sql` berubah,
   jalankan lagi seluruh isinya — data yang sudah ada tidak terhapus.
3. Klik **Connect** (atas halaman) → pilih **Transaction pooler** → salin URI-nya
   (port **6543**), ganti `[YOUR-PASSWORD]`. Ini nilai `DATABASE_URL`.

> **Project gratis Supabase di-pause setelah sekitar 7 hari tanpa aktivitas.** Saat itu situs
> menampilkan "Terjadi kesalahan di server" dan koneksi gagal dengan pesan `tenant/user … not found`.
> Buka dashboard Supabase lalu klik **Restore project**. Lakukan ini sebelum demo atau presentasi.

## 2. Jalankan di laptop

Butuh **Node.js 20.19+** (disarankan 22 LTS).

```sh
npm install
copy .env.example .env.local   # Windows   (macOS/Linux: cp .env.example .env.local)
```

Isi `.env.local` (file ini di-gitignore, jangan di-commit):

- `DATABASE_URL` — dari langkah 1
- `SESSION_SECRET` — jalankan `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `ADMIN_WALLETS` — alamat wallet Phantom yang menjadi admin (salin dari Phantom)
- `GROQ_API_KEY` — untuk chat AI "Si Bukti"; buat di <https://console.groq.com> (opsional, tanpa ini
  chat menampilkan pesan bahwa kunci belum diisi)

```sh
npm run dev
```

Buka alamat yang muncul (mis. `http://localhost:8080`) di **Chrome yang sudah terpasang Phantom**.

## 3. Online-kan (Vercel, gratis)

1. Push proyek ini ke GitHub (repository baru, mis. `aidtrace-receipt`).
2. Daftar di <https://vercel.com> dengan akun GitHub → **Add New → Project** → pilih repository.
3. Di **Environment Variables** isi: `DATABASE_URL`, `SESSION_SECRET` (buat yang baru, jangan sama
   dengan lokal), `ADMIN_WALLETS`, dan `APP_DOMAIN`.
4. **Deploy**. Setelah selesai, Vercel memberi alamat seperti `aidtrace-receipt.vercel.app`.
   Pastikan `APP_DOMAIN` sama persis dengan domain itu (tanpa `https://`), lalu **Redeploy**.

`vercel.json` sudah mengatur build untuk Vercel. Setiap `git push` ke branch utama otomatis
men-deploy ulang.

## 4. Persiapan wallet

1. Pasang ekstensi **Phantom**, buat 2 akun: Admin dan Penerima.
2. Phantom → Settings → Developer Settings → **Testnet Mode** → **Solana Devnet**.
3. Isi SOL devnet gratis untuk kedua akun di <https://faucet.solana.com>.

**Di HP (Android/iPhone):** pasang aplikasi **Phantom** dari Play Store / App Store, aktifkan
Testnet Mode → Solana Devnet di aplikasinya, lalu buka alamat web (Vercel) dan ketuk
**Buka di aplikasi Phantom**. Web akan terbuka di browser di dalam aplikasi Phantom dan bisa
dipakai seperti di laptop. Alamat `localhost` tidak bisa dibuka dari HP.

## Alur pemakaian

| # | Siapa | Langkah |
| --- | --- | --- |
| 1 | Admin | **Masuk** → Hubungkan Phantom → *Masuk dengan wallet ini* (tanda tangan pesan, tanpa biaya) |
| 2 | Admin | (Opsional) **Program** → tambah program bantuan baru atau nonaktifkan yang tidak dipakai |
| 3 | Admin | **Penerima → Tambah** → isi nama, jenjang, program, dan alamat wallet penerima |
| 4 | Admin | **Catat** → isi distribusi → *Simpan & catat ke devnet* → setujui transaksi di Phantom |
| 5 | Penerima | Masuk dengan akunnya → **Bantuan Saya** → *Sesuai* / *Tidak sesuai* → setujui di Phantom |
| 6 | Siapa pun | **Audit** (tanpa login) → angka transparansi dan *Cek on-chain* tiap distribusi (format memo, penanda tangan admin, konfirmasi di chain), identitas penerima tidak tampil |
| 7 | Penerima | **Bantuan Saya** → *Verifikasi* (4 pemeriksaan penuh, miliknya sendiri) → *Salin tautan bukti* untuk ditunjukkan ke pihak lain |
| 8 | Pemegang tautan | Buka `/bukti/DIST-xxxx#k=…` (tanpa login) → verifikasi penuh satu distribusi di browser; kode di `#` tidak ikut terkirim ke server atau log |

Uji deteksi perubahan (T5): ubah kolom `amount` sebuah distribusi langsung di Supabase
(**Table Editor → distributions**), lalu verifikasi ulang sebagai **admin** di halaman Audit (atau
lewat tautan bukti) → **Tidak cocok**. Pemeriksaan on-chain untuk tamu tidak menyentuh data
tersimpan, jadi perubahan itu hanya terdeteksi oleh pihak yang memegang data lengkap.

Tautan bukti tidak bisa dicabut (kodenya adalah salt yang menjadi bagian hash), jadi penerima
sebaiknya hanya membagikannya ke pihak yang dipercaya.

Menambah admin lain: tambahkan alamatnya ke `ADMIN_WALLETS`, atau jalankan di SQL Editor:
`insert into admins (wallet, label) values ('ALAMAT_WALLET', 'Nama admin');`

---

## Pengujian

```sh
npm test                                   # unit test (hash, verifikasi on-chain)
TEST_DATABASE_URL=postgres://... npm test  # + uji integrasi server terhadap Postgres sungguhan
```

> **Awas:** uji integrasi menjalankan `drop schema public cascade`. Arahkan `TEST_DATABASE_URL`
> ke database uji yang KOSONG, **jangan** ke database Supabase yang dipakai aplikasi.

Uji integrasi mencakup: login sah/kedaluwarsa/domain lain/replay nonce/tanda tangan palsu, token
sesi dipalsukan, T1, T2, T11, memo palsu, transaksi gagal, kebocoran nama di data publik, dan
jejak audit. Alur lengkap UI juga sudah diuji end-to-end dengan Phantom & RPC tiruan.

## Teknologi

TanStack Start (React 19 + Vite) · Tailwind CSS · shadcn/ui · Postgres (Supabase) via `postgres` ·
`@solana/web3.js` + SPL Memo · Phantom wallet adapter · `tweetnacl` (verifikasi ed25519) · Vitest · Groq (`groq-sdk`) · font
Bricolage Grotesque, Instrument Sans, dan IBM Plex Mono (di-host sendiri lewat `@fontsource`).

## Dokumentasi

- [`docs/MODUL-6.md`](docs/MODUL-6.md): audit, diagram alur, klasifikasi data, threat model, security
  checklist, test plan dan hasil, daftar perbaikan, AI usage log, tautan Solana Explorer.
- [`docs/LAPORAN-AI.md`](docs/LAPORAN-AI.md): fitur AI (model, data yang dikirim, batasan).
- [`docs/pitch/`](docs/pitch/): pitch deck Modul 7 (`index.html`, PDF) dan catatan presenter beserta
  daftar tanya jawab juri.
- `scripts/ekspor-bukti.mjs`: mencetak tautan Solana Explorer untuk semua distribusi tercatat.

## Keterbatasan yang diakui

- Sistem membuktikan *pengakuan penerima*, bukan uang fisik di tangannya; konfirmasi di bawah
  tekanan atau data yang salah sejak awal tidak bisa dicegah blockchain (T6/T7).
- Devnet bisa di-reset oleh Solana; database tetap menyimpan hash & signature sebagai cadangan.
- Biaya transaksi dibayar wallet masing-masing (perlu SOL devnet dari faucet).
- Pendaftaran wallet penerima masih dilakukan admin; tahap berikutnya: penerima mendaftarkan wallet
  sendiri dengan kode verifikasi.

---

## Fitur AI (Groq) — Praktikum 5

Gelembung chat **Si Bukti** (pojok kanan bawah, ada di semua halaman) bisa dipakai siapa saja,
login maupun tidak. Prinsipnya: *AI membantu, blockchain membuktikan.* AI berbentuk agent dengan
tiga tool, dan model sendiri yang memilih tool mana yang dipakai:

| Tool | Fungsi |
| --- | --- |
| `ringkasan_data` | Jumlah, total nominal, per status, per program (dihitung kode dari database) |
| `cek_bukti_onchain` | Memeriksa id record (`DIST-xxxx`) di Solana devnet: memo, hash, signer admin, konfirmasi penerima |
| `cari_pengetahuan_lokal` | Mencari catatan prosedur/istilah (RAG kata kunci), menyebut id catatan |

**Hak akses per peran** (peran dibaca server dari cookie sesi login, tidak bisa diubah lewat chat):

| Peran | Yang bisa dilihat AI | Batas permintaan |
| --- | --- | --- |
| Publik (belum login) | Hanya distribusi yang sudah tercatat (data publik) | 8 per menit |
| Penerima | Data publik + ringkasan miliknya sendiri | 15 per menit |
| Admin | Ringkasan lengkap: termasuk yang menunggu transaksi dan jumlah penerima aktif | 30 per menit |

Ada juga batas 30 permintaan per menit per IP. Nama penerima, wallet, dan nominal per orang tidak
pernah masuk ke AI untuk peran apa pun. Kode: `src/backend/ai/groq.ts` (agent, tool, persona),
`src/backend/fns.ts` (peran dan batas laju), `src/components/ChatWidget.tsx` (antarmuka).

- Model: `openai/gpt-oss-20b` (production, cepat, mendukung tool calling). Jika sering gagal
  memanggil tool, ganti `MODEL` di `src/backend/ai/groq.ts` ke `openai/gpt-oss-120b`.
- Kunci: set `GROQ_API_KEY` di environment **server** (`.env.local` atau env hosting). Jangan pakai
  awalan `VITE_` dan jangan di-commit.
- Batasan: AI tidak bisa menandatangani/mengirim transaksi (server tanpa wallet), status resmi dan
  angka dihitung kode (bukan model), dan AI tidak boleh memvonis penyelewengan.
- Catatan di `src/backend/ai/pengetahuan.ts` bersumber dari aturan sistem; tambahkan hasil wawancara
  narasumber bila ada.

# Catatan presenter: AidTrace Receipt

Deck: [`index.html`](index.html) (presentasi di browser) dan [`AidTrace-Receipt-Pitch-Deck.pdf`](AidTrace-Receipt-Pitch-Deck.pdf) (12 slide, 16:9).

**Cara presentasi:** buka `index.html` di Chrome. Panah kiri/kanan untuk pindah slide, `N` untuk menampilkan catatan presenter di tiap slide, `F` untuk layar penuh. Untuk membuat ulang PDF: buka `index.html`, Ctrl+P, tujuan "Simpan sebagai PDF", margin "Tidak ada", centang "Grafik latar belakang".

## Urutan dan waktu (±7 menit)

| Slide | Isi | Waktu | Kalimat kunci |
| --- | --- | --- | --- |
| 1 | Judul | 0:20 | "Struk ini data nyata dari prototype kami, dalam tampilan publik: identitas penerima disembunyikan." |
| 2 | Masalah | 0:50 | "Bantuan sudah ditransfer. Siapa yang bisa membuktikannya?" |
| 3 | Solusi | 0:40 | "Kami membangun tanda terima digital untuk admin, penerima, dan auditor." |
| 4 | Pengguna | 0:30 | "Auditor tidak butuh akun dan tidak perlu percaya pada kami." |
| 5 | Mengapa Web3 | 0:50 | "Blockchain tidak menyimpan datanya. Ia mengunci sidik jarinya." |
| 6 | Alur | 0:40 | "Langkah 5 dilakukan di browser auditor, bukan di server kami." |
| 7 | Demo | 3:00 | Ikuti enam langkah di slide, jangan improvisasi |
| 8 | Keunggulan | 0:30 | Pilih dua yang paling dikuasai |
| 9 | Batasan | 0:40 | "Kami sebut batasannya sebelum ditanya." |
| 10 | Model bisnis | 0:30 | "Ini hipotesis, belum divalidasi." |
| 11 | Roadmap | 0:30 | "Hanya kolom pertama yang sudah dikerjakan." |
| 12 | Penutup | 0:20 | Biarkan tampil saat tanya jawab agar QR bisa dipindai |

Kalau waktu mepet, ringkas slide 4, 8, dan 10. Jangan melewati slide 9 (batasan).

## Sebelum naik panggung

- [ ] Project Supabase aktif. Project gratis di-pause setelah ±7 hari tanpa aktivitas; buka dashboard dan klik **Restore project** (butuh beberapa menit). Cek: buka halaman Audit, data harus muncul.
- [ ] Phantom di mode **Solana Devnet** (Settings → Developer Settings → Testnet Mode).
- [ ] Saldo SOL devnet cukup (faucet.solana.com).
- [ ] Situs live terbuka di tab Audit, dan chat Si Bukti sudah dicoba satu kali.
- [ ] Cadangan bila Phantom bermasalah: langsung ke langkah 5 dan 6 demo, keduanya tidak butuh wallet.
- [ ] Koneksi internet cadangan (hotspot).

## Demo, enam langkah

1. Beranda: tunjukkan struk dan tiga angka publik.
2. Hubungkan Phantom: tampilkan public key di sidebar.
3. Masuk dengan wallet (tanda tangan pesan, tanpa biaya).
4. Fitur utama: admin mencatat distribusi, atau penerima mengonfirmasi.
5. Halaman Audit sebagai tamu: klik **Cek on-chain**, buka rincian. Lalu login sebagai penerima, **Salin tautan bukti**, buka di tab tamu untuk verifikasi penuh.
6. Si Bukti: ketik "Cek DIST-0011, sudah sah belum?".

Bonus bila ada waktu dan penonton tertarik (bukti deteksi perubahan): ubah satu kolom `amount` di Supabase, lalu verifikasi ulang sebagai admin di Audit (atau lewat tautan bukti) sampai muncul "Tidak cocok". Pemeriksaan on-chain untuk tamu memang tidak menyentuh data tersimpan.

## Tanya jawab juri: jawaban yang jujur

**Kenapa harus blockchain, bukankah database cukup?**
Database admin bisa diubah tanpa jejak yang bisa diperiksa pihak luar. Hash di blockchain tidak bisa kami ubah, dan auditor memverifikasinya langsung dari browser tanpa mempercayai server kami. Batasnya: nilai ini baru terasa kalau ada pihak yang benar-benar mau memeriksa.

**Apa yang disimpan di blockchain?**
Hanya memo berisi ID record, hash SHA-256, dan status konfirmasi, plus tanda tangan wallet. Tidak ada nama, nominal, atau data pribadi.

**Bagaimana kalau admin mencatat data yang salah dari awal?**
Tidak bisa dicegah oleh teknologi: data salah dari awal tetap tercatat salah. Penerima bisa mengonfirmasi "tidak sesuai", dan itu menjadi sinyal yang terlihat publik untuk ditinjau manusia.

**Bagaimana mencegah admin mengonfirmasi atas nama penerima?**
Konfirmasi hanya sah bila ditandatangani wallet penerima yang terdaftar. Wallet admin tidak boleh didaftarkan sebagai penerima. Dua aturan ini diuji di tes integrasi.

**Apakah nama penerima aman?**
Nama hanya di database (off-chain). Publik tidak melihatnya, hash tidak memuatnya, dan AI tidak pernah menerimanya. Row Level Security aktif tanpa policy sehingga akses hanya lewat server.

**Apakah penerima lain bisa melihat atau memverifikasi data saya?**
Tidak. Server hanya mengirim ID penerima, wallet, salt, hash, dan nominal laporan ke admin dan pemilik distribusi. Tamu dan penerima lain menerima baris anonim, jadi tidak ada yang bisa dibaca lewat DevTools. Penyaringannya diuji dengan memeriksa JSON yang sampai ke browser. Pemilik boleh membagikan tautan bukti ke pihak yang ia pilih; tautan itu tidak bisa dicabut.

**Kalau publik tidak melihat data lengkap, apa yang bisa diaudit?**
Angka transparansi (total, per program, persentase konfirmasi) dihitung server, dan setiap distribusi bisa dicek on-chain secara anonim: format memo, penanda tangan admin, dan konfirmasi di chain. Yang tidak bisa dicek publik adalah kecocokan dengan data tersimpan; itu hanya untuk admin, pemilik, atau pemegang tautan bukti. Kami menerima trade-off ini demi privasi.

**Kenapa memo, bukan smart contract?**
Untuk prototype, memo lebih sederhana dan mudah diaudit lewat Solana Explorer. Kelemahannya, tidak ada logika di chain yang memaksa aturan; aturan dijaga server dan pemeriksaan di halaman Audit. Program Solana khusus ada di roadmap 6 bulan.

**Berapa biaya transaksinya?**
Di devnet gratis (SOL dari faucet). Di mainnet ada biaya kecil per transaksi yang dibayar wallet penanda tangan. Kami belum menghitung total biaya untuk satu program bantuan penuh.

**Bagaimana kalau devnet di-reset?**
Bukti on-chain ikut hilang. Database menyimpan hash dan signature sebagai cadangan, tetapi untuk dipakai sungguhan harus pindah ke mainnet. Itu salah satu alasan prototype ini disebut prototype.

**Apakah AI bisa berhalusinasi?**
Angka dan status dihitung oleh kode lewat tool, bukan ditebak model. Bila informasi tidak ada, AI wajib menjawab kalimat baku "belum tersedia dalam basis pengetahuan sistem". Jejak tool ditampilkan. Tapi model tetap bisa salah menjelaskan: pernah terjadi (status "Tercatat" dijelaskan dengan arti lain) dan sudah diperbaiki lewat catatan yang dipecah.

**Bagaimana AI diamankan dari prompt injection?**
Lima lapis: saringan input di server, aturan di prompt, tool hanya membaca (server tidak punya wallet), peran dari sesi login (bukan dari chat), dan batas permintaan per IP dan peran. Belum sempurna: injeksi yang halus mengandalkan model, jadi keputusan akhir tetap di manusia.

**Siapa yang membayar dan bagaimana keberlanjutannya?**
Hipotesis: penyelenggara program berlangganan, penerima dan publik gratis. Biaya utamanya database, RPC, API AI, dan audit keamanan. Ini belum divalidasi dengan calon pengguna; pilot di roadmap justru untuk mengujinya.

**Apakah bisa skala ke ribuan penerima?**
Satu transaksi per distribusi cukup untuk prototype. Untuk skala besar perlu pengelompokan (misalnya satu hash untuk banyak distribusi) yang belum kami bangun.

**Apa yang paling kamu pelajari?**
Angka dan status penting harus dihitung kode, hak akses harus dijaga di server dan bukan di prompt, dan blockchain hanya membuktikan data tidak diubah diam-diam, bukan bahwa uang sampai ke tangan penerima.

## Kalimat yang aman dipakai

- "Kami menggunakan blockchain untuk menyimpan bukti dan status penting, sedangkan data pribadi tetap off-chain demi privasi dan efisiensi."
- "Prototype ini berjalan di devnet dengan data contoh. Arsitekturnya sengaja dirancang agar bisa naik ke tahap berikutnya."

Hindari: "semua data kami ada di blockchain", "tidak bisa diretas", "menjamin uang sampai", "siapa pun bisa memverifikasi penuh".

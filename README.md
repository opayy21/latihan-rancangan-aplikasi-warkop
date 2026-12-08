# Warkop Tsukiji
Next.js 15 + TypeScript. Menu digital dengan keranjang; pesanan dikirim ke WhatsApp kasir.

    npm install
    cp .env.example .env.local   # isi nomor WhatsApp
    npm run dev                  # http://localhost:3000

Ubah menu & harga di `app/data.ts`. Harga di sana hanya contoh.

## Fitur
- Menu publik: foto, pencarian, filter kategori, catatan per item, pilihan bayar (Tunai/QRIS/Transfer).
- Pesanan disimpan ke `data/db.json` (dibuat otomatis).
- Kasir/admin di `/kasir` (password = `ADMIN_PASSWORD` di `.env.local`): lihat pesanan masuk (auto-refresh 5 detik), ubah status, edit menu/harga/foto, tandai habis.

Catatan: penyimpanan file JSON cocok untuk dipakai lokal/VPS, tidak untuk Vercel. Untuk hosting serverless ganti `app/db.ts` ke database (mis. SQLite/Postgres).

## Fitur tambahan
- Laporan hari ini + cetak struk per pesanan (tab Pesanan/Laporan di `/kasir`).
- Pelanggan melacak pesanan di `/lacak/<nomor>`; kasir berbunyi saat pesanan baru masuk.
- Upload foto menu dan QRIS ke `public/uploads` (PNG/JPG/WEBP, maks 2 MB).
- Stok: isi angka di kolom Stok (kosong = tak terbatas). Stok berkurang otomatis, menu jadi Habis saat 0.

## Alur pembayaran
Pesanan baru berstatus "belum bayar" dan tidak tampil di daftar Pesanan kasir. Pelanggan menerima kode pesanan; setelah membayar (tunai/QRIS/transfer), kasir memasukkan kode di kotak "Konfirmasi pembayaran". Baru setelah itu pesanan masuk antrean. Pesanan yang dibatalkan mengembalikan stok.

## Pembayaran online otomatis (Midtrans) & pembatalan otomatis
- Isi `MIDTRANS_SERVER_KEY` (sandbox dulu), set `NEXT_PUBLIC_ONLINE_PAY=true`, restart server. Metode "Online" muncul; pelanggan diarahkan ke halaman bayar Midtrans (QRIS/VA/e-wallet) dan pesanan masuk kasir otomatis setelah lunas.
- Status dicek otomatis saat halaman `/lacak/<kode>` terbuka (jalan di localhost). Untuk server publik, isi Notification URL di dashboard Midtrans: `https://domain-anda/api/midtrans`.
- Pesanan belum bayar dibatalkan otomatis setelah `ORDER_TTL_MIN` menit (gateway: +10 menit toleransi) dan stok dikembalikan.

## Fitur tambahan lagi
- Halaman pembayaran: tombol "Salin kode" dan hitung mundur batas waktu bayar.
- Menu: nama/meja diingat di perangkat pelanggan, plus tautan "Pesanan terakhir Anda".
- Kasir > Laporan: pilih tanggal dan unduh CSV (aman dari formula injection di Excel).

## Admin, kasir, jam buka, promo
- Login `/kasir`: kosongkan nama untuk admin (pakai `ADMIN_PASSWORD`), atau isi nama akun kasir. Kasir hanya bisa mengelola pesanan; menu, pengaturan, dan akun hanya untuk admin.
- Pengaturan: jam buka (zona waktu `SHOP_TZ`, default Asia/Jakarta), kode promo (persen/rupiah, minimal belanja), akun kasir.
- Pesanan di antrean bisa dibatalkan kasir (stok kembali). Refund pesanan Online dilakukan manual di Midtrans.
- Login dikunci 10 menit setelah 5 kali salah.

## Alur pesanan (diperbarui)
Pesanan langsung muncul di kasir saat pelanggan memesan, berlabel "BELUM DIBAYAR". Kode hanya penanda. Kasir menekan "Uang diterima" setelah menerima pembayaran (pesanan Online otomatis lunas). Pesanan yang tidak dibayar dibatalkan otomatis setelah `ORDER_TTL_MIN` menit. Ada tombol Keluar, pencarian pesanan, dan "Buat pesanan manual" untuk pelanggan tanpa HP.

## Pembaruan: login, admin, tampilan pelanggan
- Login kasir: kartu login, tombol lihat password, ingat nama, kunci 10 menit setelah 5 kali salah (menampilkan sisa waktu), sesi habis otomatis kembali ke login, kasir bisa ganti password sendiri, admin bisa reset password kasir.
- Admin: grafik penjualan 7 hari, pengumuman untuk pelanggan, log aktivitas, unduh cadangan data.
- Pelanggan: kartu menu dengan foto, filter kategori yang menempel di atas, keranjang berbentuk panel geser, status buka/tutup.

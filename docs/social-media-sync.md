# Sinkronisasi statistik media sosial

Halaman media sosial memperbarui angka followers/subscribers setiap 30 menit dan saat halaman dibuka kembali setelah lama tidak aktif. Ini polling berkala, bukan hitungan detik karena setiap provider punya batas dan cache sendiri.

Tambahkan credential sebagai **Environment Variables** di Vercel project `osis-smk-pqx4` lalu redeploy. Jangan taruh access token atau client secret di variabel `NEXT_PUBLIC_*`.

| Platform | Environment variables | Syarat akun/API |
| --- | --- | --- |
| Instagram | `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_USER_ID` | Akun Instagram profesional dan akses Instagram Graph API dengan izin statistik. Token dikelola di server. |
| YouTube | `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID` | Aktifkan YouTube Data API v3 di Google Cloud. API mengembalikan subscriber count yang dibulatkan oleh YouTube. |
| TikTok | `TIKTOK_ACCESS_TOKEN` | Aplikasi TikTok harus mendapat scope `user.info.stats` dan pemilik akun harus memberi otorisasi. Token perlu diperbarui sebelum kedaluwarsa. |
| Spotify | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_ARTIST_ID` | Endpoint statistik ini membaca followers profil **artist**, bukan followers akun pengguna, playlist, atau podcast. |

Endpoint `/api/social-media/stats` mengembalikan `null` untuk provider yang belum dikonfigurasi atau tidak berhasil diakses. Halaman lalu memakai angka dari pengaturan media sosial di dashboard sebagai fallback. Tekan tombol sync di panel monitor lokal untuk mengambil ulang; di produksi sinkronisasi berjalan otomatis.

Instagram dan TikTok perlu token yang diberi otorisasi dan masih berlaku. Untuk penggunaan stabil, atur proses pembaruan token sesuai flow OAuth provider dan simpan rahasia hanya di server.

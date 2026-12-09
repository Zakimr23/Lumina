# Lumina Web v1.2 (Vercel Ready)

## Perbaikan Utama:
1. **Full Audio Spotify/Musik (`api/full-audio.js`)** — multi-instance Piped + Invidious dengan **race paralel**, query fallback (`official audio`, `lyrics`), dan tombol **Coba Full / Unduh MP3** di player jika stream gagal. Preview 30 detik hanya dipakai sebagai fallback terakhir.
2. **Pencarian Pinterest Akurat (`api/pinterest.js`)**: Mengambil hasil relevan sesuai kata kunci hingga 50 gambar per halaman + tombol unduh per gambar.
3. **Pencarian YouTube Multi-Hasil (`api/youtube.js`)**: Hingga 15 hasil + thumbnail, channel, durasi, tombol Unduh MP4 / MP3.
4. **Direct Downloader & Custom Filename (`api/download.js`)**: TikTok no-WM, YouTube, Instagram, Facebook, X/Twitter, dll + nama file custom.
5. **MP3 Lokal (Full)**: Tombol **📂 Putar MP3 Full Lokal** di panel Now Playing — putar lagu durasi penuh dari file di perangkat.

## Cara dapat Full Audio
1. Cari lagu → play. Sistem otomatis mencoba stream full dari beberapa instance.
2. Jika muncul "Mode Preview 30 detik", klik **Coba Full / Unduh MP3**.
3. Atau unggah file MP3 sendiri lewat tombol **Putar MP3 Full Lokal** (paling stabil, 100% full length).

## Deploy
```bash
# Upload folder ini ke Vercel (Root Directory = folder ini)
# Pastikan file api/*.js ikut ter-deploy
```

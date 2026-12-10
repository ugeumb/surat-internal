# UGE Letter App
Aplikasi surat dan sertifikat internal UMB Global Engagement (PWA di GitHub Pages, backend Google Apps Script + Sheets).

- Alamat aplikasi: https://ugeumb.github.io/surat-internal/
- Validasi surat dan sertifikat: https://ugeumb.github.io/surat-internal/validasi.html
- Alamat server diatur di `config.js`.

Kode server (`Code.gs`) dan API key tidak disimpan di repo publik ini.

## Pembaruan dan sesi
- Aplikasi memeriksa versi baru saat dibuka, saat kembali ke layar, dan tiap 5 menit. Pembaruan diterapkan di daftar surat atau halaman masuk, tidak saat pengguna sedang mengetik.
- Daftar surat disegarkan otomatis tiap 1 menit.
- Masuk cukup sekali per perangkat/browser. Sesi berlaku 400 hari sejak pemakaian terakhir. HP hilang: masuk dari perangkat lain lalu ganti sandi (perangkat lain otomatis keluar).

## Ayat harian
- `data-harian.js` dibuat oleh skrip, jangan diubah manual. Berganti pukul 00.00 WIB.
- Teks Arab Utsmani dan terjemahan Kementerian Agama RI: QuranEnc.com, melalui paket quran-json 3.1.2 (https://github.com/risan/quran-json), lisensi CC BY-SA 4.0. Teks tidak diubah.
- Huruf Arab: Scheherazade New (SIL), SIL Open Font License 1.1.

## Lampiran
- PDF, JPG, PNG; maksimal 5 berkas, 5 MB per berkas, 10 MB per surat. Tergabung sebagai halaman lanjutan PDF surat.
- Disimpan privat di folder Drive "UGE Letter App - Lampiran" milik akun pemasang. Halaman validasi publik hanya menampilkan jumlahnya.

## Sertifikat
- A4 mendatar, disusun oleh `sertifikat-pdf.js`. Maksimal 100 penerima per kelompok; setiap penerima mendapat nomor dan kode validasi sendiri.
- Huruf: Bodoni Moda, Pinyon Script, dan EB Garamond (subset Latin), SIL Open Font License 1.1.
- `batik-panel.jpg` dipotong dari gambar batik kiriman pengelola; `logo-garis.png` diturunkan dari lambang universitas.

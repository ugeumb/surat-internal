/* Jaringan lebih dulu agar pembaruan langsung terpakai; cache hanya cadangan. */
const NAMA = 'surat-uge-v14';
const INTI = ['./', 'index.html', 'style.css', 'config.js', 'umum.js', 'data-harian.js', 'app.js', 'surat-pdf.js', 'sertifikat-pdf.js', 'sertifikat.js', 'keuangan-pdf.js', 'keuangan.js', 'manifest.webmanifest',
  'vendor/pdf-lib.min.js', 'vendor/fontkit.umd.min.js', 'vendor/qrcode.js', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs',
  'assets/logo.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-icon-180.png', 'assets/logo-panjang.png', 'assets/kop.pdf', 'assets/fonts/Carlito-Regular.ttf', 'assets/fonts/Carlito-Bold.ttf',
  'assets/fonts/Carlito-Italic.ttf', 'assets/fonts/Carlito-BoldItalic.ttf', 'assets/fonts/Scheherazade.woff2',
  'assets/logo-garis.png', 'assets/batik-panel.jpg', 'assets/fonts/Sert-Judul.ttf', 'assets/fonts/Sert-Nama.ttf',
  'assets/fonts/Sert-Teks.ttf', 'assets/fonts/Sert-Tebal.ttf'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(NAMA).then((c) => c.addAll(INTI.map((u) => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((k) => Promise.all(k.filter((n) => n.startsWith('surat-uge-') && n !== NAMA).map((n) => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  /* no-cache: selalu tanya server, jangan pakai salinan lama dari cache HTTP browser (GitHub Pages: 10 menit) */
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
    if (r.ok && !u.search) { const s = r.clone(); caches.open(NAMA).then((c) => c.put(e.request, s)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
});

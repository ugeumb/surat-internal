/* Fungsi bersama aplikasi dan halaman validasi */
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const URL_VALIDASI = new URL('validasi.html', location.href).href;

async function api(action, data) {
  const url = (window.APP_CONFIG || {}).API_URL;
  if (!url) throw new Error('Aplikasi belum terhubung ke server: API_URL di config.js masih kosong.');
  let r;
  try {
    r = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action }, data)) });
    r = await r.json();
  } catch (e) { throw new Error('Server tidak terjangkau. Periksa koneksi internet.'); }
  if (!r.ok) throw new Error(r.error);
  window.peringatanServer = r.peringatan || '';
  return r.data;
}

async function buatPdf(surat, opsi) {
  const aset = await SuratPDF.muatAset('');
  return SuratPDF.buat(surat, Object.assign({ aset, urlValidasi: URL_VALIDASI }, opsi));
}
const daftarBerkas = (s) => (s && s.berkas ? JSON.parse(s.berkas) : []);
const dariBase64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/* Menggambar PDF ke kanvas agar pratinjau tampil juga di HP */
async function tampilPdf(wadah, byte) {
  const lib = await import('./vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href;
  const doc = await lib.getDocument({ data: byte.slice(), isEvalSupported: false }).promise;
  const isi = document.createDocumentFragment();
  for (let n = 1; n <= doc.numPages; n++) {
    const h = await doc.getPage(n), v = h.getViewport({ scale: 2 });
    const k = document.createElement('canvas');
    k.width = v.width; k.height = v.height; k.setAttribute('aria-label', 'Halaman ' + n);
    await h.render({ canvasContext: k.getContext('2d'), viewport: v }).promise;
    isi.appendChild(k);
  }
  wadah.replaceChildren(isi);
}

async function unduh(byte, nama, tipe = 'application/pdf') {
  /* Di iPhone/iPad, lembar Bagikan memudahkan menyimpan ke File tanpa meninggalkan aplikasi */
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && navigator.canShare) {
    const berkas = new File([byte], nama, { type: tipe });
    if (navigator.canShare({ files: [berkas] })) {
      try { await navigator.share({ files: [berkas] }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([byte], { type: tipe }));
  a.download = nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

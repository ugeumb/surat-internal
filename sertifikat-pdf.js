/* Penyusun PDF sertifikat UGE (A4 mendatar, vektor). Dipakai aplikasi dan halaman validasi. */
(function (global) {
  const L = 841.89, T = 595.28, PANEL = 170, TENGAH = (PANEL + L) / 2;
  let cacheAset = null;

  async function muatAset(dasar) {
    if (cacheAset) return cacheAset;
    const ambil = async (p) => {
      const r = await fetch(dasar + p);
      if (!r.ok) throw new Error('Gagal memuat ' + p);
      return new Uint8Array(await r.arrayBuffer());
    };
    const [logo, garis, batik, judul, nama, teks, tebal] = await Promise.all(['assets/logo.png', 'assets/logo-garis.png', 'assets/batik-panel.jpg',
      'assets/fonts/Sert-Judul.ttf', 'assets/fonts/Sert-Nama.ttf', 'assets/fonts/Sert-Teks.ttf', 'assets/fonts/Sert-Tebal.ttf'].map(ambil));
    return (cacheAset = { logo, garis, batik, judul, nama, teks, tebal });
  }

  const warna = () => {
    const { rgb } = global.PDFLib, h = (x) => rgb(...[0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255));
    return { kertas: h('fffcf4'), hijau: h('006341'), biru: h('0b1a4a'), merah: h('8e1230'), tinta: h('12182b'), abu: h('474d5e'), putih: h('ffffff') };
  };
  /* Latar digambar sekali, lalu dipakai ulang di setiap halaman agar PDF gabungan tetap ringan */
  async function buatHiasan(garis, batik) {
    const { PDFDocument } = global.PDFLib, W = warna();
    const d = await PDFDocument.create(), h = d.addPage([L, T]);
    h.drawRectangle({ x: 0, y: 0, width: L, height: T, color: W.kertas });
    /* Tanda air: lambang universitas dalam bentuk garis tipis */
    const lambang = await d.embedPng(garis), tinggi = 420, lebar = (tinggi * lambang.width) / lambang.height;
    h.drawImage(lambang, { x: TENGAH - lebar / 2, y: T / 2 - tinggi / 2 - 6, width: lebar, height: tinggi, opacity: 0.11 });
    /* Panel batik bermotif Rafflesia */
    h.drawImage(await d.embedJpg(batik), { x: 0, y: 0, width: PANEL, height: T });
    return d.save();
  }

  /* opsi: { aset, urlValidasi, ttd, nomorPerkiraan }; penerima: [{ nama, nomor, kode }] */
  async function buat(s, penerima, opsi) {
    const { PDFDocument, setCharacterSpacing, degrees } = global.PDFLib;
    const A = opsi.aset, W = warna(), en = s.bahasa === 'en';
    const doc = await PDFDocument.create();
    doc.registerFontkit(global.fontkit);
    const F = {};
    for (const k of ['judul', 'nama', 'teks', 'tebal']) F[k] = await doc.embedFont(A[k], { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } });
    const logo = await doc.embedPng(A.logo);
    const [hiasan] = await doc.embedPdf(await buatHiasan(A.garis, A.batik), [0]);
    const bersih = (t) => String(t || '').replace(/\s+/g, ' ').replace(/[\u0000-\u001F​-‏﻿]/g, '')
      .replace(/\p{Extended_Pictographic}|️/gu, '').trim();
    const t = opsi.ttd || {};
    const disetujui = s.status === 'DISETUJUI';

    for (const p of penerima) {
      const hal = doc.addPage([L, T]);
      hal.drawPage(hiasan, { x: 0, y: 0, width: L, height: T });
      /* Semua posisi vertikal dihitung dari tepi atas */
      const lebar = (x, f, u, sela = 0) => f.widthOfTextAtSize(x, u) + sela * Math.max(0, [...x].length - 1);
      const tulis = (x, kiri, atas, f, u, c = W.tinta, sela = 0) => {
        if (sela) hal.pushOperators(setCharacterSpacing(sela));
        hal.drawText(x, { x: kiri, y: T - atas, size: u, font: f, color: c });
        if (sela) hal.pushOperators(setCharacterSpacing(0));
      };
      const tengah = (x, atas, f, u, c, sela = 0, cx = TENGAH) => tulis(x, cx - lebar(x, f, u, sela) / 2, atas, f, u, c, sela);
      const muat = (x, f, u, maks, sela = 0) => { while (u > 6 && lebar(x, f, u, sela) > maks) u -= 0.5; return u; };

      hal.drawImage(logo, { x: TENGAH - 29, y: T - 86, width: 58, height: 58 });
      tengah('UNIVERSITAS MUHAMMADIYAH BENGKULU', 106, F.tebal, 12.5, W.hijau, 1.8);
      tengah('GLOBAL ENGAGEMENT', 122, F.tebal, 10, W.merah, 4.2);

      /* "Sertifikat Penghargaan" menjadi judul besar dan anak judul */
      const judul = bersih(s.judul) || (en ? 'Certificate' : 'Sertifikat');
      const pisah = judul.match(/^(sertifikat|certificate|piagam)\s+(.+)$/i);
      const utama = (pisah ? pisah[1] : judul).toUpperCase(), anak = pisah ? pisah[2].toUpperCase() : '';
      tengah(utama, 175, F.judul, muat(utama, F.judul, 50, 520, 4), W.biru, 4);
      if (anak) tengah(anak, 196, F.tebal, muat(anak, F.tebal, 14, 460, 5), W.merah, 5);
      const nomor = (en ? 'Number: ' : 'Nomor: ') + (p.nomor || opsi.nomorPerkiraan || '-');
      tengah(nomor, 213, F.teks, 10, W.abu, 0.3);

      tengah(en ? 'This certificate is proudly presented to' : 'diberikan kepada', 236, F.teks, 14, W.abu);
      const nama = bersih(p.nama);
      /* Gelar setelah koma ditulis dengan huruf buku: huruf sambung membuat "S.E." sulit dibaca */
      const koma = nama.indexOf(','), pokok = koma > 0 ? nama.slice(0, koma) : nama, gelar = koma > 0 ? nama.slice(koma) : '';
      let un = 52, ug = 19;
      while (un > 14 && lebar(pokok, F.nama, un) + lebar(gelar, F.tebal, ug) > 520) { un -= 0.5; ug = Math.max(8, un * 0.365); }
      const xn = TENGAH - (lebar(pokok, F.nama, un) + lebar(gelar, F.tebal, ug)) / 2;
      tulis(pokok, xn, 284, F.nama, un, W.merah);
      if (gelar) tulis(gelar, xn + lebar(pokok, F.nama, un) + 1, 284, F.tebal, ug, W.merah);

      let y = 316;
      const peran = bersih(s.peran);
      if (peran) {
        const a = en ? 'as ' : 'sebagai ', b = peran.toUpperCase();
        const ub = muat(b, F.tebal, 13, 440, 1.6), wa = lebar(a, F.teks, 14), wb = lebar(b, F.tebal, ub, 1.6);
        const x = TENGAH - (wa + 4 + wb) / 2;
        tulis(a, x, y, F.teks, 14, W.abu); tulis(b, x + wa + 4, y, F.tebal, ub, W.biru, 1.6);
        y += 22;
      }

      /* Isi: ukuran huruf diturunkan sampai muat di ruang antara nama dan tanda tangan */
      const bungkus = (x, f, u, maks) => {
        const baris = []; let kini = '';
        for (const k of x.split(' ')) {
          const coba = kini ? kini + ' ' + k : k;
          if (kini && lebar(coba, f, u) > maks) { baris.push(kini); kini = k; } else kini = coba;
        }
        if (kini) baris.push(kini);
        return baris;
      };
      const batas = 404, isi = bersih(s.isi);
      let ui = 14, baris = bungkus(isi, F.teks, ui, 500);
      while (ui > 8.5 && y + (baris.length - 1) * ui * 1.25 > batas) { ui -= 0.25; baris = bungkus(isi, F.teks, ui, Math.min(530, 500 + (14 - ui) * 8)); }
      if (y + (baris.length - 1) * ui * 1.25 > batas + 1) throw new Error('Isi sertifikat terlalu panjang untuk satu halaman. Ringkas isinya.');
      /* Baris diseimbangkan: cari lebar tersempit dengan jumlah baris yang sama */
      for (let w = 480; w > 220; w -= 6) { const c = bungkus(isi, F.teks, ui, w); if (c.length > baris.length) break; baris = c; }
      y += Math.max(0, (batas - y - (baris.length - 1) * ui * 1.25) * 0.4);
      baris.forEach((b, i) => tengah(b, y + i * ui * 1.25, F.teks, ui, W.tinta));

      /* Tanda tangan */
      const tgl = 'Bengkulu, ' + global.SuratPDF.tanggalSurat(s.tanggal, en);
      const jabatan = s.ttdJabatan || (en ? t.jabatanEn : t.jabatanId) || '';
      const namaTtd = s.ttdNama || t.nama || '', np = s.ttdNama ? s.ttdNp : t.np;
      tengah(tgl, 432, F.teks, 11.5, W.tinta);
      tengah(jabatan, 447, F.tebal, 12, W.tinta);
      if (disetujui) global.SuratPDF.gambarSegel(hal, { x: TENGAH - 63.5, atas: 454, kode: p.kode, logo, font: F.tebal });
      tengah(namaTtd, 526, F.tebal, 14, W.biru);
      if (np) tengah('NP. ' + np, 541, F.teks, 9.5, W.abu);

      if (disetujui) catatanValidasi(p);
      kotakValidasi();
      if (!disetujui) {
        const tanda = s.status === 'BATAL' ? 'DIBATALKAN' : 'DRAF', u = s.status === 'BATAL' ? 105 : 160;
        const w = lebar(tanda, F.tebal, u);
        hal.drawText(tanda, { x: TENGAH - w * 0.45, y: 150, size: u, font: F.tebal, color: W.abu, opacity: 0.16, rotate: degrees(24) });
      }

      function catatanValidasi(q) {
        /* QR berada di bidang terang, di sebelah kanan panel batik */
        const qr = global.qrcode(0, 'M'); qr.addData(opsi.urlValidasi + '?k=' + q.kode); qr.make();
        const n = qr.getModuleCount(), sisi = 68, m = sisi / n, poros = PANEL + 90, kiri = poros - sisi / 2, atas = 458;
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
          if (qr.isDark(r, c)) hal.drawRectangle({ x: kiri + c * m, y: T - atas - (r + 1) * m, width: m + 0.03, height: m + 0.03, color: W.tinta });
        }
        const teks = en
          ? ['Signed electronically.', 'Verify at s.id/ugevalidation', 'Code: ' + q.kode]
          : ['Ditandatangani secara elektronik.', 'Cek di s.id/ugevalidation', 'Kode validasi: ' + q.kode];
        teks.forEach((x, i) => tengah(x, atas + sisi + 15 + i * 11, i === 2 ? F.tebal : F.teks, 8.5, i === 2 ? W.biru : W.abu, 0, poros));
      }
      /* Kotak validasi sama seperti pada surat: satu kotak per validator, kodenya menimpa garis bawah */
      function kotakValidasi() {
        const { rgb } = global.PDFLib, biru = rgb(0.04, 0.35, 0.74), jingga = rgb(0.85, 0.37, 0);
        const kotak = s.pembuatRole === 'admin' ? [[biru, s.kodePembuat], [jingga, s.kodeSekretaris]]
          : s.pembuatRole === 'sekretaris' ? [[jingga, s.kodePembuat]] : [];
        if (!kotak.length) return;
        const sisi = 30, sela = 10, kanan = L - 40, x0 = kanan - kotak.length * sisi - (kotak.length - 1) * sela, atas = 505;
        const label = en ? 'Validation' : 'Validasi';
        tulis(label, Math.min((x0 + kanan - lebar(label, F.tebal, 8.5)) / 2, kanan - lebar(label, F.tebal, 7.4)), atas - 5, F.tebal, 7.4, W.abu);
        kotak.forEach(([c, kode], i) => {
          const x = x0 + i * (sisi + sela);
          hal.drawRectangle({ x, y: T - atas - sisi, width: sisi, height: sisi, color: W.putih, borderColor: kode ? c : W.abu, borderWidth: 1 });
          if (!kode) return;
          hal.drawSvgPath('M 7 14 L 12.5 20 L 23 7', { x, y: T - atas, borderColor: c, borderWidth: 3 });
          const w = lebar(kode, F.tebal, 6);
          hal.drawRectangle({ x: x + (sisi - w) / 2 - 1.5, y: T - atas - sisi - 2.5, width: w + 3, height: 5, color: W.kertas });
          tulis(kode, x + (sisi - w) / 2, atas + sisi + 2, F.tebal, 6, c);
        });
      }
    }
    doc.setTitle(`${bersih(s.judul)} - ${bersih(s.kegiatan)}`); doc.setAuthor('UMB Global Engagement');
    return doc.save();
  }

  global.SertifikatPDF = { buat, muatAset };
})(typeof window !== 'undefined' ? window : globalThis);

/* Penyusun PDF surat UGE. Dipakai aplikasi dan halaman validasi. */
(function (global) {
  const LEBAR = 612, TINGGI = 792, KIRI = 71, KANAN = 562, ATAS = 138, BAWAH = 670, UKURAN = 11, BARIS = 15.6;
  const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BULAN_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let cacheAset = null;

  function tanggalSurat(iso, en) {
    const d = iso ? iso.split('-').map(Number)
      : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()).split('-').map(Number);
    return en ? `${BULAN_EN[d[1] - 1]} ${d[2]}, ${d[0]}` : `${d[2]} ${BULAN_ID[d[1] - 1]} ${d[0]}`;
  }

  async function muatAset(dasar) {
    if (cacheAset) return cacheAset;
    const ambil = async (p) => {
      const r = await fetch(dasar + p);
      if (!r.ok) throw new Error('Gagal memuat ' + p);
      return new Uint8Array(await r.arrayBuffer());
    };
    const [kop, logo, r, b, i, bi] = await Promise.all(['assets/kop.pdf', 'assets/logo.png',
      'assets/fonts/Carlito-Regular.ttf', 'assets/fonts/Carlito-Bold.ttf', 'assets/fonts/Carlito-Italic.ttf',
      'assets/fonts/Carlito-BoldItalic.ttf'].map(ambil));
    return (cacheAset = { kop, logo, r, b, i, bi });
  }

  /* Segel kunci TTD digital, dipakai surat dan sertifikat. "atas" diukur dari tepi atas halaman. */
  function gambarSegel(hal, { x, atas, kode, logo, font }) {
    const { rgb } = global.PDFLib, hitam = rgb(0, 0, 0), puncak = hal.getHeight() - atas;
    const kotak = (px, py, d) => hal.drawRectangle({ x: x + px, y: puncak - py - d, width: d, height: d, color: hitam });
    const jalur = (d, o) => hal.drawSvgPath(d, Object.assign({ x, y: puncak }, o));
    jalur('M 6 22 L 6 40 Q 6 52 18 52 L 46 52 Q 58 52 58 40 L 58 16 Q 58 4 46 4 L 25 4', { borderColor: hitam, borderWidth: 4.5 });
    [[0, 17, 4], [5, 12, 5], [0, 8, 3], [11, 9, 3.5], [8, 2, 5], [15, 0, 3], [17, 6, 4.5], [3, 1, 2.2], [14, 15, 2.5], [1, 13, 2], [21, 12, 2]].forEach((k) => kotak(...k));
    jalur('M 59 24 L 67 24 L 70 19 L 74 24 L 78 24 L 78 17 L 84 17 L 84 21 L 87 21 L 87 24 L 91 24 L 95 18 L 99 24 L 104 24 L 104 20 L 109 20 L 109 24 L 119 24 L 127 29 L 119 34 L 59 34 Z', { color: hitam });
    hal.drawImage(logo, { x: x + 14, y: puncak - 46, width: 36, height: 36 });
    const mikro = 'UMBGLOBALENGAGEMENT-' + kode;
    const u = Math.min(4.4, 4.4 * 64 / font.widthOfTextAtSize(mikro, 4.4));
    hal.drawText(mikro, { x: x + 62, y: puncak - 39.5, size: u, font, color: hitam });
  }

  /* opsi: { aset, urlValidasi, ttd:{nama,np,jabatanId,jabatanEn}, nomorPerkiraan, berkas:[{nama,tipe,byte}] } */
  async function buat(s, opsi) {
    const { PDFDocument, rgb } = global.PDFLib;
    const A = opsi.aset;
    const doc = await PDFDocument.create();
    doc.registerFontkit(global.fontkit);
    const F = {};
    for (const k of ['r', 'b', 'i', 'bi']) F[k] = await doc.embedFont(A[k], { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } });
    const [kop] = await doc.embedPdf(A.kop, [0]);
    const logo = await doc.embedPng(A.logo);
    const hitam = rgb(0, 0, 0), abu = rgb(0.35, 0.35, 0.35), hijau = rgb(0, 0.45, 0.2);
    const en = s.bahasa === 'en';
    const bersih = (t) => String(t || '').replace(/\t/g, ' ').replace(/[\u0000-\u0009\u000B-\u001F​-‏﻿]/g, '')
      .replace(/\p{Extended_Pictographic}|️/gu, '');

    let hal, y; /* y dihitung dari atas halaman */
    const halamanBaru = () => {
      hal = doc.addPage([LEBAR, TINGGI]);
      hal.drawPage(kop, { x: 0, y: 0, width: LEBAR, height: TINGGI });
      y = ATAS;
    };
    const perlu = (t) => { if (y + t > BAWAH) halamanBaru(); };
    const teks = (t, x, yy, f = F.r, u = UKURAN, warna = hitam) => hal.drawText(t, { x, y: TINGGI - yy, size: u, font: f, color: warna });
    const lebar = (t, f = F.r, u = UKURAN) => f.widthOfTextAtSize(t, u);

    /* Memecah teks bertanda **tebal** dan *miring* menjadi baris. */
    function susun(isi, maks, dasar) {
      const kata = []; let kini = [];
      const tutup = () => { if (kini.length) kata.push(kini); kini = []; };
      for (const seg of bersih(isi).split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/)) {
        let t = seg, g = dasar;
        if (/^\*\*[^*]+\*\*$/.test(seg)) { t = seg.slice(2, -2); g = dasar.includes('i') ? 'bi' : 'b'; }
        else if (/^\*[^*]+\*$/.test(seg)) { t = seg.slice(1, -1); g = dasar.includes('b') ? 'bi' : 'i'; }
        for (const p of t.split(/(\s+)/)) {
          if (!p) continue;
          if (/^\s+$/.test(p)) { tutup(); continue; }
          let sisa = p;
          while (lebar(sisa, F[g]) > maks) { /* kata sangat panjang, misalnya tautan */
            let n = sisa.length - 1; while (n > 1 && lebar(sisa.slice(0, n), F[g]) > maks) n--;
            tutup(); kata.push([{ t: sisa.slice(0, n), g }]); sisa = sisa.slice(n);
          }
          kini.push({ t: sisa, g });
        }
      }
      tutup();
      const spasi = lebar(' '), baris = []; let b = [], w = 0;
      for (const k of kata) {
        const wk = k.reduce((n, f) => n + lebar(f.t, F[f.g]), 0);
        if (b.length && w + spasi + wk > maks) { baris.push({ kata: b, w }); b = []; w = 0; }
        w += (b.length ? spasi : 0) + wk; b.push({ f: k, w: wk });
      }
      if (b.length) baris.push({ kata: b, w });
      return baris;
    }
    function paragraf(isi, o = {}) {
      const x = o.x || KIRI, maks = o.maks || KANAN - x, daftar = susun(isi, maks, o.gaya || 'r');
      daftar.forEach((ln, n) => {
        perlu(BARIS);
        if (n === 0 && o.awalan) teks(o.awalan, o.xAwalan, y + UKURAN);
        const rata = o.rata && n < daftar.length - 1 && ln.kata.length > 1;
        const sela = lebar(' ') + (rata ? (maks - ln.w) / (ln.kata.length - 1) : 0);
        let cx = x;
        for (const k of ln.kata) {
          for (const f of k.f) { teks(f.t, cx, y + UKURAN, F[f.g]); cx += lebar(f.t, F[f.g]); }
          cx += sela;
        }
        y += BARIS;
      });
    }

    halamanBaru();
    /* Kepala surat */
    const tgl = 'Bengkulu, ' + tanggalSurat(s.tanggal, en);
    teks(tgl, KANAN - lebar(tgl), y + UKURAN);
    const labels = en ? ['Number', 'Attachment', 'Subject'] : ['Nomor', 'Lampiran', 'Hal'];
    const nomor = s.nomor || (opsi.nomorPerkiraan || '-');
    [nomor, s.lampiran || '-', s.hal || ''].forEach((v, n) => {
      teks(labels[n], KIRI, y + UKURAN); teks(':', 129, y + UKURAN);
      const mulai = y;
      paragraf(v || '-', { x: 137, maks: n === 0 ? 200 : 320, gaya: n === 2 ? 'b' : 'r' });
      if (y === mulai) y += BARIS;
    });
    y += BARIS;
    paragraf(en ? 'To:' : 'Kepada Yth.', { gaya: 'b' });
    bersih(s.tujuan).split('\n').filter((l) => l.trim()).forEach((l) => paragraf(l, { gaya: 'b', maks: 330 }));
    if (!en) { paragraf('di-', { gaya: 'b' }); paragraf(s.tempat || 'Tempat', { x: KIRI + 18, gaya: 'b' }); }
    else if (s.tempat) paragraf(s.tempat, { gaya: 'b' });
    y += BARIS;
    if (s.salamPembuka) { paragraf(s.salamPembuka, { gaya: en ? 'r' : 'i' }); y += BARIS * 0.8; }

    /* Isi */
    for (const blok of bersih(s.isi).split(/\n\s*\n/)) {
      for (const mentah of blok.split('\n')) {
        const l = mentah.trim(); if (!l) continue;
        const butir = l.match(/^(\d{1,2}[.)]|[a-z][.)]|[-•])\s+(.*)$/);
        const pasangan = l.match(/^(.{1,28}?)\s+:\s+(.*)$/);
        if (butir) paragraf(butir[2], { x: KIRI + 36, awalan: /[-•]/.test(butir[1]) ? '•' : butir[1], xAwalan: KIRI + 18, rata: true });
        else if (pasangan) {
          perlu(BARIS);
          teks(pasangan[1].replace(/\*/g, ''), KIRI + 18, y + UKURAN); teks(':', KIRI + 130, y + UKURAN);
          paragraf(pasangan[2] || ' ', { x: KIRI + 139 });
        } else paragraf(l, { rata: true });
      }
      y += BARIS * 0.8;
    }

    /* Penutup dan tanda tangan, dijaga tetap satu halaman */
    const t = opsi.ttd || {};
    const jabatan = s.ttdJabatan || (en ? t.jabatanEn : t.jabatanId) || '';
    const nama = s.ttdNama || t.nama || '';
    const np = s.ttdNama ? s.ttdNp : t.np;
    const penutup = String(s.salamPenutup || '').split('\n').map((x) => x.trim()).filter(Boolean);
    perlu((penutup.length ? BARIS * (penutup.length + 1) : 0) + 130);
    if (penutup.length) { penutup.forEach((l) => paragraf(l, { gaya: en ? 'r' : 'i' })); y += BARIS; }
    const teksNp = np ? 'NP. ' + np : '';
    const lebarBlok = Math.max(128, lebar(jabatan), lebar(nama, F.b), lebar(teksNp));
    const xt = Math.min(420, KANAN - lebarBlok);
    teks(jabatan, xt, y + UKURAN); y += BARIS;
    const disetujui = s.status === 'DISETUJUI';
    if (disetujui && s.metode === 'TTD') gambarSegel(hal, { x: xt, atas: y + 8, kode: s.kode, logo, font: F.b });
    y += 72;
    teks(nama, xt, y + UKURAN, F.b); y += BARIS;
    if (teksNp) { teks(teksNp, xt, y + UKURAN); y += BARIS; }

    const tembusan = bersih(s.tembusan).split('\n').map((x) => x.trim()).filter(Boolean);
    if (tembusan.length) {
      y += BARIS * 0.5; perlu(BARIS * 2);
      paragraf(en ? 'CC:' : 'Tembusan:');
      tembusan.forEach((l, n) => paragraf(l.replace(/^\d+[.)]\s*/, ''), { x: KIRI + 16, awalan: n + 1 + '.', xAwalan: KIRI }));
    }

    kotakParaf();
    if (disetujui && s.metode === 'TTD') catatanElektronik();
    await gabungLampiran();
    if (!disetujui) {
      const tanda = s.status === 'BATAL' ? 'DIBATALKAN' : 'DRAF';
      for (const p of doc.getPages()) p.drawText(tanda, { x: tanda === 'DRAF' ? 150 : 90, y: 250, size: tanda === 'DRAF' ? 150 : 85, font: F.b, color: rgb(0.6, 0.6, 0.6), opacity: 0.18, rotate: global.PDFLib.degrees(40) });
    }
    doc.setTitle(`${nomor} - ${bersih(s.hal)}`); doc.setAuthor('UMB Global Engagement');
    return doc.save();

    /* Lampiran menjadi halaman lanjutan: PDF disalin utuh, gambar dipaskan pada satu halaman */
    async function gabungLampiran() {
      for (const b of opsi.berkas || []) {
        try {
          if (b.tipe === 'application/pdf') {
            const asal = await PDFDocument.load(b.byte);
            (await doc.copyPages(asal, asal.getPageIndices())).forEach((p) => doc.addPage(p));
          } else {
            const g = b.tipe === 'image/png' ? await doc.embedPng(b.byte) : await doc.embedJpg(b.byte);
            const mendatar = g.width > g.height, w = mendatar ? TINGGI : LEBAR, h = mendatar ? LEBAR : TINGGI;
            const skala = Math.min((w - 72) / g.width, (h - 72) / g.height);
            doc.addPage([w, h]).drawImage(g, { x: (w - g.width * skala) / 2, y: (h - g.height * skala) / 2, width: g.width * skala, height: g.height * skala });
          }
        } catch (e) { throw new Error(`Lampiran "${b.nama}" tidak dapat digabungkan. Pastikan berkas tidak rusak atau berkata sandi.`); }
      }
    }

    /* Satu kotak per validator, dibedakan warna; kode validator menimpa garis bawah kotak */
    function kotakParaf() {
      const biru = rgb(0.04, 0.35, 0.74), jingga = rgb(0.85, 0.37, 0);
      const kotak = [];
      if (s.pembuatRole === 'admin') kotak.push({ warna: biru, kode: s.kodePembuat }, { warna: jingga, kode: s.kodeSekretaris });
      else if (s.pembuatRole === 'sekretaris') kotak.push({ warna: jingga, kode: s.kodePembuat });
      if (!kotak.length) return;
      const sisi = 30, sela = 10, total = kotak.length * sisi + (kotak.length - 1) * sela;
      const x0 = KANAN - total, atas = 737;
      const judul = en ? 'Validation' : 'Validasi';
      const lebarJudul = lebar(judul, F.b, 7);
      teks(judul, Math.min(x0 + (total - lebarJudul) / 2, KANAN - lebarJudul), atas - 4, F.b, 7, abu);
      kotak.forEach((k, n) => {
        const px = x0 + n * (sisi + sela);
        hal.drawRectangle({ x: px, y: TINGGI - atas - sisi, width: sisi, height: sisi, borderColor: k.kode ? k.warna : abu, borderWidth: 1 });
        if (!k.kode) return;
        hal.drawSvgPath('M 7 14 L 12.5 20 L 23 7', { x: px, y: TINGGI - atas, borderColor: k.warna, borderWidth: 3 });
        const w = lebar(k.kode, F.b, 6);
        hal.drawRectangle({ x: px + (sisi - w) / 2 - 1.5, y: TINGGI - atas - sisi - 2.5, width: w + 3, height: 5, color: rgb(1, 1, 1) });
        teks(k.kode, px + (sisi - w) / 2, atas + sisi + 2, F.b, 6, k.warna);
      });
    }
    function catatanElektronik() {
      const url = opsi.urlValidasi + '?k=' + s.kode;
      const qr = global.qrcode(0, 'M'); qr.addData(url); qr.make();
      const n = qr.getModuleCount(), sisi = 46, m = sisi / n, atas = 722;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) hal.drawRectangle({ x: KIRI + c * m, y: TINGGI - atas - (r + 1) * m, width: m + 0.03, height: m + 0.03, color: hitam });
      }
      const baris = en
        ? ['This letter has been signed electronically.', 'Verify its validity at s.id/ugevalidation', 'Validation code: ' + s.kode]
        : ['Surat ini sudah ditandatangani secara elektronik.', 'Validasi surat dapat dicek di s.id/ugevalidation', 'Kode validasi: ' + s.kode];
      baris.forEach((t, i) => teks(t, KIRI + sisi + 7, atas + 15 + i * 10, i === 2 ? F.b : F.i, 7.5, abu));
    }
  }

  global.SuratPDF = { buat, muatAset, tanggalSurat, gambarSegel };
})(typeof window !== 'undefined' ? window : globalThis);

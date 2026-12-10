/* Perhitungan dan laporan PDF keuangan UGE. Perhitungan dipakai layar dan PDF agar angkanya selalu sama. */
(function (global) {
  const JENIS = {
    MASUK: { nama: 'Uang masuk', kas: 1, singkat: 'Masuk' },
    PINJAMAN: { nama: 'Pinjaman diterima', kas: 1, singkat: 'Pinjaman' },
    KELUAR: { nama: 'Uang keluar', kas: -1, singkat: 'Keluar' },
    PENGEMBALIAN: { nama: 'Pengembalian ke pemilik uang pribadi', kas: -1, singkat: 'Pengembalian' },
    TALANGAN: { nama: 'Pengeluaran memakai uang pribadi', kas: 0, singkat: 'Talangan' }
  };
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const rp = (n) => (n < 0 ? '-' : '') + 'Rp ' + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const angka = (n) => (n < 0 ? '-' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const tgl = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${BULAN[m - 1].slice(0, 3)} ${y}`; };
  const tglPanjang = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${BULAN[m - 1]} ${y}`; };
  const kunci = (n) => String(n || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const urut = (a, b) => (a.tanggal + a.waktu + a.dibuat).localeCompare(b.tanggal + b.waktu + b.dibuat);
  const aktif = (daftar) => daftar.filter((t) => t.batal !== '1').sort(urut);
  const efekKas = (t) => JENIS[t.jenis].kas * Number(t.nominal);
  const daftarBukti = (t) => (t.bukti ? JSON.parse(t.bukti) : []);

  /* Seluruh angka untuk periode [dari, sampai] (tanggal ISO, termasuk ujung). Transaksi yang dibatalkan tidak dihitung. */
  function rekap(daftar, dari, sampai) {
    const semua = aktif(daftar), r = {
      dari, sampai, awal: 0, masuk: 0, pinjaman: 0, keluar: 0, pengembalian: 0, talangan: 0, akhir: 0, baris: [], orang: [],
      dibatalkan: daftar.filter((t) => t.batal === '1' && t.tanggal >= dari && t.tanggal <= sampai).length, tanpaBukti: 0
    };
    const orang = new Map();
    const catat = (t, dalam) => {
      if (!['TALANGAN', 'PINJAMAN', 'PENGEMBALIAN'].includes(t.jenis)) return;
      const k = kunci(t.orang);
      if (!orang.has(k)) orang.set(k, { nama: t.orang, dipakai: 0, kembali: 0, sisa: 0, aktivitas: false });
      const o = orang.get(k), n = Number(t.nominal);
      if (t.jenis === 'PENGEMBALIAN') { o.sisa -= n; if (dalam) o.kembali += n; } else { o.sisa += n; if (dalam) o.dipakai += n; }
      if (dalam) o.aktivitas = true;
    };
    let saldo = 0;
    for (const t of semua) {
      if (t.tanggal > sampai) break;
      const n = Number(t.nominal), dalam = t.tanggal >= dari;
      saldo += efekKas(t);
      catat(t, dalam);
      if (!dalam) { r.awal = saldo; continue; }
      if (t.jenis === 'MASUK') r.masuk += n; else if (t.jenis === 'PINJAMAN') r.pinjaman += n;
      else if (t.jenis === 'KELUAR') r.keluar += n; else if (t.jenis === 'PENGEMBALIAN') r.pengembalian += n; else r.talangan += n;
      if (!daftarBukti(t).length) r.tanpaBukti++;
      r.baris.push({ t, saldo });
    }
    r.akhir = saldo;
    r.orang = [...orang.values()].filter((o) => o.sisa !== 0 || o.aktivitas).sort((a, b) => b.sisa - a.sisa || a.nama.localeCompare(b.nama));
    return r;
  }
  /* Saldo kas dan utang ke pemilik uang pribadi pada saat ini (seluruh waktu) */
  const posisi = (daftar) => { const r = rekap(daftar, '0000-00-00', '9999-12-31'); return { kas: r.akhir, orang: r.orang }; };
  /* Urutan bukti pada laporan: nomor lampiran dibagikan berurutan mengikuti transaksi */
  function urutanBukti(r) {
    const hasil = []; let no = 0;
    for (const b of r.baris) for (const f of daftarBukti(b.t)) hasil.push({ no: ++no, t: b.t, f });
    return hasil;
  }

  /* opsi: { aset: SuratPDF.muatAset, pembuat, bytes: Map(berkasId -> Uint8Array) } */
  async function buat(daftar, dari, sampai, opsi) {
    const { PDFDocument, rgb } = global.PDFLib, A = opsi.aset, W = 842, H = 595, M = 36;
    const doc = await PDFDocument.create();
    doc.registerFontkit(global.fontkit);
    const F = {};
    for (const k of ['r', 'b', 'i']) F[k] = await doc.embedFont(A[k], { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } });
    const logo = await doc.embedPng(A.logo);
    const hijau = rgb(0, 0.41, 0.24), marun = rgb(0.49, 0.05, 0.07), abu = rgb(0.38, 0.4, 0.38), hitam = rgb(0.09, 0.12, 0.1), garis = rgb(0.8, 0.84, 0.81), putih = rgb(1, 1, 1);
    const r = rekap(daftar, dari, sampai);
    const bersih = (t) => String(t || '').replace(/\t/g, ' ').replace(/[\u0000-\u0009\u000B-\u001F​-‏﻿]/g, '').replace(/\p{Extended_Pictographic}|️/gu, '');
    const lebar = (t, f, u) => f.widthOfTextAtSize(t, u);
    let hal, y;
    const baru = () => { hal = doc.addPage([W, H]); y = M; return hal; };
    const teks = (t, x, yy, f, u, w) => hal.drawText(bersih(t), { x, y: H - yy, size: u, font: f, color: w || hitam });
    const kanan = (t, xKanan, yy, f, u, w) => teks(t, xKanan - lebar(bersih(t), f, u), yy, f, u, w);
    const potong = (t, f, u, maks) => { t = bersih(t); if (lebar(t, f, u) <= maks) return t; while (t.length > 1 && lebar(t + '…', f, u) > maks) t = t.slice(0, -1); return t + '…'; };
    const bungkus = (t, f, u, maks) => {
      const baris = []; let kini = '';
      for (let kata of bersih(t).split(/\s+/).filter(Boolean)) {
        while (lebar(kata, f, u) > maks) { let k = kata.length - 1; while (k > 1 && lebar(kata.slice(0, k), f, u) > maks) k--; if (kini) { baris.push(kini); kini = ''; } baris.push(kata.slice(0, k)); kata = kata.slice(k); }
        const coba = kini ? kini + ' ' + kata : kata;
        if (kini && lebar(coba, f, u) > maks) { baris.push(kini); kini = kata; } else kini = coba;
      }
      if (kini) baris.push(kini);
      return baris;
    };
    const periode = dari === sampai ? tglPanjang(dari) : `${tglPanjang(dari)} s.d. ${tglPanjang(sampai)}`;

    /* ----- Halaman 1: judul dan ringkasan ----- */
    baru();
    hal.drawImage(logo, { x: M, y: H - M - 44, width: 44, height: 44 });
    teks('LAPORAN KEUANGAN', M + 56, M + 17, F.b, 19, hijau);
    teks('UMB Global Engagement · Universitas Muhammadiyah Bengkulu', M + 56, M + 32, F.r, 10.5, abu);
    teks('Periode ' + periode, M + 56, M + 45, F.b, 10.5, hitam);
    y = M + 74;

    const kotakTeks = (judul, x, lebarKotak, baris) => {
      teks(judul, x, y, F.b, 11.5, marun);
      let yy = y + 16;
      for (const [k, v, tebal] of baris) {
        teks(k, x, yy, tebal ? F.b : F.r, 10);
        kanan(v, x + lebarKotak, yy, tebal ? F.b : F.r, 10, tebal && r.akhir < 0 && k.startsWith('Saldo akhir') ? marun : hitam);
        if (tebal) hal.drawLine({ start: { x, y: H - yy + 11 }, end: { x: x + lebarKotak, y: H - yy + 11 }, thickness: 0.6, color: garis });
        yy += 15;
      }
      return yy;
    };
    const yRingkas = y;
    const batas1 = kotakTeks('Ringkasan kas', M, 330, [
      ['Saldo awal periode', rp(r.awal)], ['Uang masuk', rp(r.masuk)], ['Pinjaman diterima', rp(r.pinjaman)],
      ['Uang keluar dari kas', rp(-r.keluar)], ['Pengembalian ke pemilik uang pribadi', rp(-r.pengembalian)], ['Saldo akhir kas', rp(r.akhir), true]]);
    y = yRingkas;
    const x2 = M + 370, l2 = W - M - x2;
    teks('Uang pribadi yang dipakai', x2, y, F.b, 11.5, marun);
    let yy = y + 16;
    teks('Belanja talangan pada periode ini', x2, yy, F.r, 10); kanan(rp(r.talangan), x2 + l2, yy, F.r, 10); yy += 15;
    if (!r.orang.length) { teks('Tidak ada uang pribadi yang dipakai atau dipinjam.', x2, yy, F.i, 9.5, abu); yy += 15; }
    else {
      teks('Nama', x2, yy + 4, F.b, 8.5, abu); kanan('Dipakai', x2 + l2 - 150, yy + 4, F.b, 8.5, abu); kanan('Dikembalikan', x2 + l2 - 75, yy + 4, F.b, 8.5, abu); kanan('Sisa utang', x2 + l2, yy + 4, F.b, 8.5, abu);
      yy += 16;
      for (const o of r.orang.slice(0, 7)) {
        teks(potong(o.nama, F.r, 9.5, 120), x2, yy, F.r, 9.5); kanan(angka(o.dipakai), x2 + l2 - 150, yy, F.r, 9.5);
        kanan(angka(o.kembali), x2 + l2 - 75, yy, F.r, 9.5); kanan(angka(o.sisa), x2 + l2, yy, F.b, 9.5, o.sisa > 0 ? marun : hitam); yy += 13.5;
      }
      if (r.orang.length > 7) { teks(`dan ${r.orang.length - 7} nama lain (lihat aplikasi)`, x2, yy, F.i, 8.5, abu); yy += 13; }
      teks('Sisa utang dihitung sejak awal pencatatan sampai akhir periode.', x2, yy + 2, F.i, 8, abu); yy += 14;
    }
    y = Math.max(batas1, yy) + 8;
    const catatan = [];
    if (r.tanpaBukti) catatan.push(`${r.tanpaBukti} transaksi pada periode ini belum memiliki bukti.`);
    if (r.dibatalkan) catatan.push(`${r.dibatalkan} transaksi dibatalkan dan tidak dihitung.`);
    catatan.forEach((c) => { teks('Catatan: ' + c, M, y, F.i, 9, marun); y += 12; });
    y += 8;

    /* ----- Tabel transaksi ----- */
    const kol = [{ k: 'No', w: 24, a: 'k' }, { k: 'Tanggal', w: 76 }, { k: 'Uraian', w: 332 }, { k: 'Masuk', w: 70, a: 'r' }, { k: 'Keluar', w: 70, a: 'r' },
      { k: 'Pribadi', w: 70, a: 'r' }, { k: 'Saldo kas', w: 76, a: 'r' }, { k: 'Bukti', w: 52, a: 'r' }];
    const lebarTabel = kol.reduce((n, c) => n + c.w, 0), xKol = []; kol.reduce((x, c) => (xKol.push(x), x + c.w), M);
    const kepala = () => {
      hal.drawRectangle({ x: M, y: H - y - 15, width: lebarTabel, height: 15, color: hijau });
      kol.forEach((c, i) => { const x = xKol[i]; if (c.a === 'r') kanan(c.k, x + c.w - 4, y + 10.5, F.b, 8.5, putih); else teks(c.k, x + 4, y + 10.5, F.b, 8.5, putih); });
      y += 15;
    };
    teks('Rincian transaksi', M, y, F.b, 11.5, marun); y += 8;
    if (y + 60 > H - 44) { baru(); y = M + 4; }
    kepala();
    let no = 0, nomorBukti = 0;
    if (!r.baris.length) { teks('Tidak ada transaksi pada periode ini.', M + 4, y + 14, F.i, 9.5, abu); y += 22; }
    for (const { t, saldo } of r.baris) {
      const n = Number(t.nominal), uraian = bungkus(t.peruntukan, F.b, 9, kol[2].w - 8).slice(0, 3);
      const info = [`${t.tempat} · ${JENIS[t.jenis].singkat}${t.orang ? ' (' + t.orang + ')' : ''}`];
      const baris = uraian.map((x) => [x, F.b, hitam]).concat(bungkus(info[0], F.r, 8.5, kol[2].w - 8).slice(0, 2).map((x) => [x, F.r, abu]),
        t.keterangan ? bungkus(t.keterangan, F.i, 8, kol[2].w - 8).slice(0, 2).map((x) => [x, F.i, abu]) : []);
      const tinggi = baris.length * 10.5 + 6;
      if (y + tinggi > H - 44) { baru(); y = M + 4; kepala(); }
      no++;
      const awal = y + 11;
      teks(String(no), xKol[0] + 4, awal, F.r, 8.5, abu);
      teks(tgl(t.tanggal), xKol[1] + 4, awal, F.r, 8.5); teks(t.waktu, xKol[1] + 4, awal + 10.5, F.r, 8, abu);
      baris.forEach(([x, f, w], i) => teks(x, xKol[2] + 4, awal + i * 10.5, f, f === F.b ? 9 : f === F.i ? 8 : 8.5, w));
      const c = (i, v, w) => kanan(v, xKol[i] + kol[i].w - 4, awal, F.r, 8.5, w);
      if (JENIS[t.jenis].kas > 0) c(3, angka(n)); else if (JENIS[t.jenis].kas < 0) c(4, angka(n)); else c(5, angka(n));
      kanan(angka(saldo), xKol[6] + kol[6].w - 4, awal, F.r, 8.5, saldo < 0 ? marun : hitam);
      const b = daftarBukti(t);
      if (b.length && opsi.tanpaLampiran) kanan(b.length + ' berkas', xKol[7] + kol[7].w - 4, awal, F.r, 8.5);
      else if (b.length) { const a = nomorBukti + 1; nomorBukti += b.length; kanan(b.length > 1 ? `${a}–${nomorBukti}` : String(a), xKol[7] + kol[7].w - 4, awal, F.r, 8.5); }
      else kanan('belum ada', xKol[7] + kol[7].w - 4, awal, F.i, 8, marun);
      y += tinggi;
      hal.drawLine({ start: { x: M, y: H - y }, end: { x: M + lebarTabel, y: H - y }, thickness: 0.4, color: garis });
    }
    if (r.baris.length) {
      if (y + 22 > H - 44) { baru(); y = M + 4; }
      teks('Jumlah', xKol[2] + 4, y + 14, F.b, 9);
      kanan(angka(r.masuk + r.pinjaman), xKol[3] + kol[3].w - 4, y + 14, F.b, 8.5);
      kanan(angka(r.keluar + r.pengembalian), xKol[4] + kol[4].w - 4, y + 14, F.b, 8.5);
      kanan(angka(r.talangan), xKol[5] + kol[5].w - 4, y + 14, F.b, 8.5);
      kanan(angka(r.akhir), xKol[6] + kol[6].w - 4, y + 14, F.b, 8.5, r.akhir < 0 ? marun : hitam);
      y += 22;
      if (y + 30 < H - 44) {
        teks('Kolom Masuk berisi uang masuk dan pinjaman diterima; kolom Keluar berisi uang keluar dan pengembalian. Kolom Pribadi adalah belanja memakai uang pribadi',
          M, y + 8, F.i, 8, abu);
        teks('dan tidak mengurangi saldo kas sampai dikembalikan.', M, y + 18, F.i, 8, abu);
      }
    }

    /* ----- Lampiran bukti: dua kotak per halaman ----- */
    const daftarB = opsi.tanpaLampiran ? [] : urutanBukti(r), kotak = [];
    for (const b of daftarB) {
      const byte = opsi.bytes && opsi.bytes.get(b.f.id), judul = `Lampiran ${b.no} · ${tgl(b.t.tanggal)} ${b.t.waktu} · ${b.t.peruntukan} · ${rp(Number(b.t.nominal))}`;
      if (!byte) { kotak.push({ judul, galat: `Berkas "${b.f.nama}" tidak berhasil diambil.` }); continue; }
      try {
        /* Jenis berkas ditentukan dari isinya, bukan dari catatan di server */
        const jenisIsi = byte[0] === 0x25 ? 'pdf' : byte[0] === 0x89 ? 'png' : 'jpg';
        if (jenisIsi === 'pdf') {
          const asal = await PDFDocument.load(byte), n = Math.min(asal.getPageCount(), 4);
          const hal2 = await doc.embedPdf(asal, [...Array(n).keys()]);
          hal2.forEach((p, i) => kotak.push({ pdf: true, judul: n > 1 || asal.getPageCount() > 4 ? `${judul} (hal. ${i + 1}/${asal.getPageCount()})` : judul, gambar: p }));
        } else kotak.push({ judul, gambar: jenisIsi === 'png' ? await doc.embedPng(byte) : await doc.embedJpg(byte) });
      } catch (e) { kotak.push({ judul, galat: `Berkas "${b.f.nama}" tidak dapat ditampilkan (rusak atau berkata sandi).` }); }
    }
    const sela = 18, lk = (W - 2 * M - sela) / 2, atasK = M + 6, tinggiK = H - M - 40 - atasK;
    kotak.forEach((k, i) => {
      if (i % 2 === 0) { baru(); hal.drawText('LAMPIRAN BUKTI', { x: M, y: H - M + 4, size: 8.5, font: F.b, color: abu }); }
      const x = M + (i % 2) * (lk + sela);
      const jd = bungkus(k.judul, F.b, 8.5, lk).slice(0, 2);
      jd.forEach((t, n) => teks(t, x, atasK + 10 + n * 10.5, F.b, 8.5, hijau));
      const yg = atasK + 14 + jd.length * 10.5, tg = tinggiK - (yg - atasK);
      hal.drawRectangle({ x, y: H - yg - tg, width: lk, height: tg, borderColor: garis, borderWidth: 0.5 });
      if (k.galat) { bungkus(k.galat, F.i, 9, lk - 16).forEach((t, n) => teks(t, x + 8, yg + 16 + n * 11, F.i, 9, marun)); return; }
      const g = k.gambar, w0 = g.width, h0 = g.height, skala = Math.min((lk - 12) / w0, (tg - 12) / h0, 3);
      const w = w0 * skala, h = h0 * skala, px = x + (lk - w) / 2, py = H - yg - (tg - h) / 2 - h;
      if (k.pdf) hal.drawPage(g, { x: px, y: py, width: w, height: h }); else hal.drawImage(g, { x: px, y: py, width: w, height: h });
    });

    /* ----- Kaki halaman ----- */
    const semua = doc.getPages();
    semua.forEach((p, i) => {
      const pie = `Laporan keuangan UMB Global Engagement · ${periode}`;
      p.drawText(pie, { x: M, y: 20, size: 7.5, font: F.r, color: abu });
      const kn = `Dicetak ${global.SuratPDF.tanggalSurat(null, false)} oleh ${bersih(opsi.pembuat || '')} · Halaman ${i + 1} dari ${semua.length}`;
      p.drawText(kn, { x: W - M - lebar(kn, F.r, 7.5), y: 20, size: 7.5, font: F.r, color: abu });
    });
    doc.setTitle('Laporan Keuangan ' + periode); doc.setAuthor('UMB Global Engagement');
    return doc.save();
  }

  global.KeuanganPDF = { JENIS, rekap, posisi, urutanBukti, buat, rp, angka, tgl, tglPanjang, kunci, daftarBukti };
})(typeof window !== 'undefined' ? window : globalThis);

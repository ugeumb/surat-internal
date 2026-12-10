/* Antarmuka keuangan UGE: pencatatan, bukti, uang pribadi, dan laporan PDF */
const bisaKeuangan = () => saya.role === 'admin' || saya.role === 'kepala';
const KJ = KeuanganPDF.JENIS, rp = KeuanganPDF.rp;
const BANTU_JENIS = {
  MASUK: 'Uang yang masuk ke kas UGE: dana kerja sama, setoran, pendapatan kegiatan, saldo awal.',
  KELUAR: 'Uang yang dibayarkan dari kas UGE.',
  TALANGAN: 'Belanja untuk UGE yang dibayar dengan uang pribadi. Kas tidak berkurang; tercatat sebagai utang kepada pemilik uang sampai dikembalikan.',
  PINJAMAN: 'Uang pribadi yang dipinjamkan ke kas UGE. Kas bertambah; tercatat sebagai utang kepada pemilik uang.',
  PENGEMBALIAN: 'Kas UGE mengembalikan uang pribadi, baik talangan maupun pinjaman. Kas berkurang dan utang berkurang.'
};
const BUTUH_ORANG = ['TALANGAN', 'PINJAMAN', 'PENGEMBALIAN'];
const WIB = (opsi, tgl = new Date()) => new Intl.DateTimeFormat('en-CA', Object.assign({ timeZone: 'Asia/Jakarta' }, opsi)).format(tgl);
const hariIni = () => WIB({ year: 'numeric', month: '2-digit', day: '2-digit' });
const jamKini = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).replace('24:', '00:');
const pad = (n) => String(n).padStart(2, '0');
function rentangBulan(geser) {
  const [y, m] = hariIni().split('-').map(Number), awal = new Date(Date.UTC(y, m - 1 + geser, 1)), akhir = new Date(Date.UTC(y, m + geser, 0));
  const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return { dari: iso(awal), sampai: iso(akhir) };
}
let keu = [], kf = null, kTab = 'transaksi';
const adaFilter = () => (kf = kf || Object.assign(rentangBulan(0), { jenis: '', cari: '' }));
const cacheBukti = new Map();

/* ---------- Daftar dan ringkasan ---------- */
async function halKeuangan(tabBaru) {
  if (tabBaru) kTab = tabBaru;
  layar.textContent = 'Memuat…';
  keu = await panggil('keuangan');
  gambarKeu();
}
const hitungKeu = () => KeuanganPDF.rekap(keu, adaFilter().dari || '0000-00-00', adaFilter().sampai || '9999-12-31');
function gambarKeu() {
  const f = adaFilter(), pos = KeuanganPDF.posisi(keu), utang = pos.orang.reduce((n, o) => n + Math.max(o.sisa, 0), 0);
  layar.innerHTML = `<h2>Keuangan UGE</h2>
    <div class="ringkas">
      <div class="kartu"><small>Saldo kas sekarang</small><b class="${pos.kas < 0 ? 'minus' : ''}">${rp(pos.kas)}</b></div>
      <div class="kartu"><small>Utang ke uang pribadi</small><b class="${utang ? 'minus' : ''}">${rp(utang)}</b></div>
    </div>
    <div class="aksi"><button id="kBaru" class="utama">+ Catat transaksi</button><button id="kLaporan">Laporan PDF</button><button id="kSegar">Muat ulang</button></div>
    <div class="subtab"><button data-kt="transaksi" class="${kTab === 'transaksi' ? 'aktif' : ''}">Transaksi</button><button data-kt="pribadi" class="${kTab === 'pribadi' ? 'aktif' : ''}">Uang pribadi (${pos.orang.filter((o) => o.sisa !== 0).length})</button></div>
    <div id="isiKeu"></div>`;
  klik('kBaru', () => halFormKeu());
  klik('kLaporan', () => halLaporanKeu());
  klik('kSegar', () => halKeuangan());
  layar.querySelectorAll('[data-kt]').forEach((b) => (b.onclick = () => { kTab = b.dataset.kt; gambarKeu(); }));
  kTab === 'pribadi' ? isiPribadi(pos) : isiTransaksi();
}
function isiTransaksi() {
  const f = adaFilter(), w = $('#isiKeu');
  w.innerHTML = `<div class="kartu saring">
      <div class="dua"><label>Dari<input type="date" id="fDari" value="${esc(f.dari)}"></label><label>Sampai<input type="date" id="fSampai" value="${esc(f.sampai)}"></label></div>
      <div class="aksi"><button class="kecil" data-r="0">Bulan ini</button><button class="kecil" data-r="-1">Bulan lalu</button><button class="kecil" data-r="tahun">Tahun ini</button><button class="kecil" data-r="semua">Semua</button></div>
      <div class="dua"><label>Jenis<select id="fJenis"><option value="">Semua jenis</option>${Object.keys(KJ).map((k) => `<option value="${k}" ${f.jenis === k ? 'selected' : ''}>${esc(KJ[k].nama)}</option>`).join('')}</select></label>
      <label>Cari<input type="search" id="fCari" placeholder="Peruntukan, tempat, nama" value="${esc(f.cari)}"></label></div></div>
    <div id="ringkasPeriode"></div><div id="daftarKeu"></div>`;
  const segar = () => {
    f.dari = $('#fDari').value; f.sampai = $('#fSampai').value; f.jenis = $('#fJenis').value; f.cari = $('#fCari').value;
    gambarBaris();
  };
  ['fDari', 'fSampai', 'fJenis'].forEach((i) => ($('#' + i).onchange = segar)); $('#fCari').oninput = segar;
  w.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => {
    const v = b.dataset.r, th = hariIni().slice(0, 4);
    Object.assign(f, v === 'semua' ? { dari: '', sampai: '' } : v === 'tahun' ? { dari: th + '-01-01', sampai: th + '-12-31' } : rentangBulan(Number(v)));
    isiTransaksi();
  }));
  gambarBaris();
}
function gambarBaris() {
  const f = adaFilter(), r = hitungKeu(), q = f.cari.toLowerCase().trim();
  $('#ringkasPeriode').innerHTML = `<div class="ringkas empat"><div class="kartu"><small>Saldo awal</small><b>${rp(r.awal)}</b></div>
    <div class="kartu"><small>Masuk</small><b>${rp(r.masuk + r.pinjaman)}</b></div><div class="kartu"><small>Keluar</small><b>${rp(r.keluar + r.pengembalian)}</b></div>
    <div class="kartu"><small>Saldo akhir</small><b class="${r.akhir < 0 ? 'minus' : ''}">${rp(r.akhir)}</b></div></div>
    ${r.talangan ? `<p class="redup">Belanja memakai uang pribadi pada periode ini: ${rp(r.talangan)} (tidak mengurangi kas sampai dikembalikan).</p>` : ''}
    ${r.tanpaBukti ? `<p class="redup minus">${r.tanpaBukti} transaksi pada periode ini belum memiliki bukti.</p>` : ''}`;
  const lolos = keu.filter((t) => (!f.dari || t.tanggal >= f.dari) && (!f.sampai || t.tanggal <= f.sampai) && (!f.jenis || t.jenis === f.jenis) &&
    (!q || [t.peruntukan, t.tempat, t.orang, t.keterangan].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.tanggal + b.waktu + b.dibuat).localeCompare(a.tanggal + a.waktu + a.dibuat));
  $('#daftarKeu').innerHTML = lolos.length ? lolos.map((t) => {
    const masuk = KJ[t.jenis].kas > 0, n = KeuanganPDF.daftarBukti(t).length;
    return `<a class="kartu surat keu ${t.batal === '1' ? 'batal' : ''}" href="#" data-k="${esc(t.id)}"><b>${esc(t.peruntukan)}</b>
      <span class="nom ${masuk ? 'masuk' : KJ[t.jenis].kas < 0 ? 'keluar' : 'pribadi'}">${masuk ? '+' : KJ[t.jenis].kas < 0 ? '−' : ''}${rp(Number(t.nominal))}</span>
      <span>${esc(KeuanganPDF.tgl(t.tanggal))} ${esc(t.waktu)} · ${esc(t.tempat)}</span>
      <span><span class="status">${esc(KJ[t.jenis].singkat)}</span>${t.orang ? ' ' + esc(t.orang) : ''} · ${t.batal === '1' ? '<b>Dibatalkan</b>' : n ? n + ' bukti' : '<span class="minus">belum ada bukti</span>'}</span></a>`;
  }).join('') : '<p class="redup">Tidak ada transaksi pada penyaringan ini.</p>';
  layar.querySelectorAll('[data-k]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); halKeu(a.dataset.k); }));
}
function isiPribadi(pos) {
  const w = $('#isiKeu'), orang = pos.orang.filter((o) => o.sisa !== 0 || o.dipakai || o.kembali);
  w.innerHTML = `<p class="redup">Uang pribadi yang dipakai untuk UGE, baik sebagai belanja talangan maupun pinjaman, sejak awal pencatatan. Sisa = dipakai dikurangi dikembalikan.</p>` +
    (orang.length ? orang.map((o, i) => `<div class="kartu"><b>${esc(o.nama)}</b>
      <span class="baris-angka"><span>Sudah dipakai</span><span>${rp(o.dipakai)}</span></span>
      <span class="baris-angka"><span>Sudah dikembalikan</span><span>${rp(o.kembali)}</span></span>
      <span class="baris-angka"><b>Sisa ${o.sisa < 0 ? '(kelebihan dikembalikan)' : 'yang belum dikembalikan'}</b><b class="${o.sisa > 0 ? 'minus' : ''}">${rp(o.sisa)}</b></span>
      <div class="aksi"><button class="kecil" data-rinci="${i}">Lihat rincian</button>${o.sisa > 0 ? `<button class="kecil utama" data-ganti="${i}">Catat pengembalian</button>` : ''}</div></div>`).join('')
      : '<p class="redup">Belum ada uang pribadi yang tercatat.</p>');
  const kini = pos.orang.filter((o) => o.sisa !== 0 || o.dipakai || o.kembali);
  w.querySelectorAll('[data-rinci]').forEach((b) => (b.onclick = () => { const f = adaFilter(); Object.assign(f, { dari: '', sampai: '', jenis: '', cari: kini[b.dataset.rinci].nama }); kTab = 'transaksi'; gambarKeu(); }));
  w.querySelectorAll('[data-ganti]').forEach((b) => (b.onclick = () => { const o = kini[b.dataset.ganti]; halFormKeu(null, { jenis: 'PENGEMBALIAN', orang: o.nama, nominal: o.sisa, peruntukan: 'Pengembalian uang pribadi', tempat: 'Kas UGE' }); }));
}

/* ---------- Detail ---------- */
async function halKeu(id, kabar) {
  const t = keu.find((x) => x.id === id);
  if (!t) return halKeuangan();
  const kep = saya.role === 'kepala', bisaUbah = t.batal !== '1' && (kep || t.pencatatId === saya.id), bukti = KeuanganPDF.daftarBukti(t);
  layar.innerHTML = `<div class="aksi"><button id="kembali">← Kembali</button>${bisaUbah ? '<button id="ubah">Ubah</button>' : ''}${kep && t.batal !== '1' ? '<button id="batalkan" class="bahaya">Batalkan transaksi</button>' : ''}</div>
    <div class="kartu"><h2>${esc(t.peruntukan)}</h2>
      ${t.batal === '1' ? `<p class="minus"><b>Dibatalkan.</b> Alasan: ${esc(t.alasanBatal)}</p>` : ''}
      <p><span class="status">${esc(KJ[t.jenis].nama)}</span></p>
      <span class="baris-angka"><span>Nominal</span><b>${rp(Number(t.nominal))}</b></span>
      <span class="baris-angka"><span>Tanggal dan jam</span><span>${esc(KeuanganPDF.tglPanjang(t.tanggal))}, ${esc(t.waktu)} WIB</span></span>
      <span class="baris-angka"><span>Nama tempat</span><span>${esc(t.tempat)}</span></span>
      ${t.orang ? `<span class="baris-angka"><span>Pemilik uang pribadi</span><span>${esc(t.orang)}</span></span>` : ''}
      ${t.keterangan ? `<p>${esc(t.keterangan).replace(/\n/g, '<br>')}</p>` : ''}
      <p class="redup">Dicatat oleh ${esc(t.pencatatNama)}${t.diubahOleh && t.diubah !== t.dibuat ? ` · terakhir diubah oleh ${esc(t.diubahOleh)}` : ''}</p>
      <h3>Bukti (${bukti.length})</h3>${bisaUbah && bukti.length < 6 ? `<div id="tambah">${HTML_PEMILIH}</div>` : ''}${bukti.length ? `<ul class="berkas">${bukti.map((b) => `<li><span>${esc(b.nama)} <small>${ukuran(b.ukuran)}</small></span><button type="button" data-lihat="${esc(b.id)}">Lihat</button><button type="button" data-unduh="${esc(b.id)}">Unduh</button></li>`).join('')}</ul>` : '<p class="redup minus">Belum ada bukti.</p>'}</div>`;
  if (kabar) pesan(kabar);
  klik('kembali', () => gambarKeu()); klik('ubah', () => halFormKeu(t));
  klik('batalkan', async () => {
    const alasan = await minta('Alasan pembatalan (transaksi tidak dihitung lagi, tetapi catatannya tetap tersimpan):');
    if (!alasan || !alasan.trim()) return;
    const baru = await panggil('batalKeuangan', { id: t.id, alasan }); ganti(baru); pesan('Transaksi dibatalkan'); halKeu(t.id);
  });
  if ($('#tambah')) pasangPemilih((baru) => jalankan($('#fotoLangsung'), async () => {
    if (bukti.length + baru.length > 6) throw new Error('Paling banyak 6 bukti per transaksi');
    const siap = []; for (const b of baru) siap.push(await siapkanBukti(b));
    let hasil = t;
    for (let i = 0; i < siap.length; i++) { $('#fotoLangsung').textContent = `Mengunggah ${i + 1}/${siap.length}…`; hasil = await panggil('unggahBukti', { id: t.id, nama: siap[i].nama, data: siap[i].data }); ganti(hasil); }
    await halKeu(t.id, 'Bukti ditambahkan');
  }));
  const ambil = async (bid) => {
    if (!cacheBukti.has(bid)) { const r = await panggil('ambilBukti', { daftar: [{ id: t.id, berkasId: bid }] }); const b = r.berkas[0]; if (!b || !b.data) throw new Error('Bukti tidak dapat diambil dari Drive'); cacheBukti.set(bid, dariBase64(b.data)); }
    return cacheBukti.get(bid);
  };
  layar.querySelectorAll('[data-unduh]').forEach((b) => (b.onclick = () => jalankan(b, async () => { const f = bukti.find((x) => x.id === b.dataset.unduh); await unduh(await ambil(f.id), f.nama, f.tipe); })));
  layar.querySelectorAll('[data-lihat]').forEach((b) => (b.onclick = () => jalankan(b, async () => {
    const f = bukti.find((x) => x.id === b.dataset.lihat), byte = await ambil(f.id);
    if (f.tipe === 'application/pdf') return unduh(byte, f.nama, f.tipe);
    const url = URL.createObjectURL(new Blob([byte], { type: f.tipe })), d = document.createElement('dialog');
    d.className = 'foto'; d.innerHTML = `<form method="dialog"><img alt="${esc(f.nama)}" src="${url}"><button class="utama">Tutup</button></form>`;
    d.onclose = () => { URL.revokeObjectURL(url); d.remove(); }; document.body.appendChild(d); d.showModal();
  })));
}
function ganti(baru) { const i = keu.findIndex((x) => x.id === baru.id); if (i < 0) keu.push(baru); else keu[i] = baru; }

/* ---------- Formulir ---------- */
const dataListUnik = (kolom) => {
  const hitung = new Map();
  for (const t of keu) { const k = KeuanganPDF.kunci(t[kolom]); if (!k) continue; const e = hitung.get(k) || { nama: t[kolom], n: 0 }; e.n++; hitung.set(k, e); }
  return [...hitung.values()].sort((a, b) => b.n - a.n).slice(0, 60).map((e) => `<option value="${esc(e.nama)}">`).join('');
};
const titik = (n) => (n ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '');
const angkaDari = (v) => Number(String(v).replace(/\D/g, '')) || 0;
/* Foto dikecilkan agar unggahan cepat dan muat di batas server; PDF dikirim apa adanya */
async function siapkanBukti(berkas) {
  if (/\.pdf$/i.test(berkas.name) || berkas.type === 'application/pdf') {
    if (berkas.size > 5 * 1048576) throw new Error(`"${berkas.name}" lebih dari 5 MB`);
    try { await PDFLib.PDFDocument.load(new Uint8Array(await berkas.arrayBuffer())); } catch (e) { throw new Error(`"${berkas.name}" rusak atau berkata sandi`); }
    return { nama: berkas.name, data: await keBase64(berkas) };
  }
  if (!/^image\//.test(berkas.type) && !/\.(jpe?g|png)$/i.test(berkas.name)) throw new Error(`"${berkas.name}" ditolak. Bukti harus berupa foto atau PDF`);
  const url = URL.createObjectURL(berkas), img = new Image();
  try { img.src = url; await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw new Error(`"${berkas.name}" tidak dapat dibuka sebagai gambar`); }
  const skala = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)), k = document.createElement('canvas');
  k.width = Math.round(img.naturalWidth * skala); k.height = Math.round(img.naturalHeight * skala);
  const c = k.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height); c.drawImage(img, 0, 0, k.width, k.height); URL.revokeObjectURL(url);
  let mutu = 0.82, blob;
  do { blob = await new Promise((ok) => k.toBlob(ok, 'image/jpeg', mutu)); mutu -= 0.15; } while (blob && blob.size > 4.5 * 1048576 && mutu > 0.2);
  if (!blob) throw new Error(`"${berkas.name}" tidak dapat diproses`);
  return { nama: berkas.name.replace(/\.[^.]+$/, '') + '.jpg', data: await keBase64(blob) };
}
/* Dua jalan masuk bukti: kamera langsung atau galeri/berkas. Dipakai di formulir dan di halaman detail. */
const HTML_PEMILIH = `<div class="aksi"><button type="button" id="fotoLangsung">Foto langsung</button><button type="button" id="dariGaleri">Dari galeri atau berkas</button></div>
  <input type="file" id="inKamera" accept="image/*" capture="environment" hidden><input type="file" id="inGaleri" accept="image/*,application/pdf" multiple hidden>`;
function pasangPemilih(saat) {
  const sambung = (tombol, input) => {
    $(tombol).onclick = () => $(input).click();
    $(input).onchange = () => { const f = [...$(input).files]; $(input).value = ''; if (f.length) saat(f); };
  };
  sambung('#fotoLangsung', '#inKamera'); sambung('#dariGaleri', '#inGaleri');
}
function halFormKeu(t, awal) {
  const d = t || Object.assign({ jenis: 'KELUAR', tanggal: hariIni(), waktu: jamKini(), nominal: '', peruntukan: '', tempat: '', orang: '', keterangan: '' }, awal || {});
  const lama = t ? KeuanganPDF.daftarBukti(t) : [];
  layar.innerHTML = `<form class="kartu" id="f"><h2>${t ? 'Ubah transaksi' : 'Catat transaksi'}</h2>
    <label>Jenis<select name="jenis">${Object.keys(KJ).map((k) => `<option value="${k}" ${d.jenis === k ? 'selected' : ''}>${esc(KJ[k].nama)}</option>`).join('')}</select></label>
    <p class="redup" id="bantu"></p>
    <div class="dua"><label>Tanggal<input type="date" name="tanggal" value="${esc(d.tanggal)}" required></label><label>Jam (WIB)<input type="time" name="waktu" value="${esc(d.waktu)}" required></label></div>
    <label>Nominal (Rp)<input name="nominal" inputmode="numeric" autocomplete="off" value="${titik(d.nominal)}" required placeholder="0"></label><p class="redup minus" id="kurang" hidden></p>
    <label>Peruntukan<input name="peruntukan" list="dpPeruntukan" maxlength="200" value="${esc(d.peruntukan)}" required placeholder="Contoh: Konsumsi rapat koordinasi"></label>
    <label>Nama tempat atau pihak<input name="tempat" list="dpTempat" maxlength="150" value="${esc(d.tempat)}" required placeholder="Toko, vendor, instansi, atau penyetor"></label>
    <label id="wOrang">Nama pemilik uang pribadi<input name="orang" list="dpOrang" maxlength="100" value="${esc(d.orang)}" placeholder="Siapa yang uangnya dipakai atau dipinjamkan"></label>
    <label>Keterangan (opsional)<textarea name="keterangan" rows="3" maxlength="500">${esc(d.keterangan)}</textarea></label>
    <datalist id="dpPeruntukan">${dataListUnik('peruntukan')}</datalist><datalist id="dpTempat">${dataListUnik('tempat')}</datalist><datalist id="dpOrang">${dataListUnik('orang')}</datalist>
    <div class="unggah"><b>Bukti</b>
      ${lama.length ? `<ul class="berkas">${lama.map((b) => `<li><span>${esc(b.nama)} <small>${ukuran(b.ukuran)}</small></span><button type="button" class="bahaya" data-buang="${esc(b.id)}">Hapus</button></li>`).join('')}</ul>` : ''}
      ${HTML_PEMILIH}<ul class="berkas" id="terpilih"></ul>
      <p class="redup">Nota, kuitansi, bukti transfer, surat peminjaman, dan sejenisnya. Foto dikecilkan otomatis. PDF paling besar 5 MB. Paling banyak 6 bukti per transaksi.</p></div>
    <div class="aksi"><button class="utama" id="simpan">Simpan</button><button type="button" id="batal">Batal</button></div></form>`;
  const f = $('#f'); let terpilih = [];
  const gambarTerpilih = () => {
    $('#terpilih').innerHTML = terpilih.map((b, i) => `<li><span>${esc(b.name)} <small>${ukuran(b.size)}</small></span><button type="button" data-lepas="${i}">Buang</button></li>`).join('');
    $('#terpilih').querySelectorAll('[data-lepas]').forEach((x) => (x.onclick = () => { terpilih.splice(Number(x.dataset.lepas), 1); gambarTerpilih(); }));
  };
  pasangPemilih((baru) => {
    if (lama.length + terpilih.length + baru.length > 6) return pesan('Paling banyak 6 bukti per transaksi', true);
    terpilih = terpilih.concat(baru); gambarTerpilih();
  });
  const sesuai = () => {
    const j = f.jenis.value; $('#bantu').textContent = BANTU_JENIS[j]; $('#wOrang').hidden = !BUTUH_ORANG.includes(j); f.orang.required = BUTUH_ORANG.includes(j);
    const kas = KeuanganPDF.posisi(keu.filter((x) => x.id !== (t && t.id))).kas, n = angkaDari(f.nominal.value), tipis = KJ[j].kas < 0 && n > kas;
    $('#kurang').hidden = !tipis;
    if (tipis) $('#kurang').textContent = `Saldo kas ${rp(kas)}, tidak cukup untuk ${rp(n)}. Bila memakai uang pribadi, pilih jenis "${KJ.TALANGAN.nama}".`;
  };
  f.jenis.onchange = sesuai;
  f.nominal.oninput = () => { f.nominal.value = titik(angkaDari(f.nominal.value)); sesuai(); };
  sesuai();
  klik('batal', () => (t ? halKeu(t.id) : gambarKeu()));
  f.querySelectorAll('[data-buang]').forEach((b) => (b.onclick = () => jalankan(b, async () => {
    if (!(await tanya('Hapus bukti ini dari transaksi?'))) return;
    const baru = await panggil('hapusBukti', { id: t.id, berkasId: b.dataset.buang }); ganti(baru); halFormKeu(baru);
  })));
  f.onsubmit = (ev) => {
    ev.preventDefault();
    jalankan($('#simpan'), async () => {
      const n = angkaDari(f.nominal.value), pilih = terpilih;
      if (!n) throw new Error('Nominal belum diisi');
      if (lama.length + pilih.length > 6) throw new Error('Paling banyak 6 bukti per transaksi');
      const siap = []; for (const b of pilih) siap.push(await siapkanBukti(b)); /* gagal di sini = belum ada yang tersimpan */
      const tombol = $('#simpan'); tombol.textContent = 'Menyimpan…';
      let hasil = await panggil('simpanKeuangan', { id: t && t.id, data: { jenis: f.jenis.value, tanggal: f.tanggal.value, waktu: f.waktu.value, nominal: n, peruntukan: f.peruntukan.value, tempat: f.tempat.value, orang: f.orang.value, keterangan: f.keterangan.value } });
      ganti(hasil);
      let gagal = '';
      for (let i = 0; i < siap.length; i++) {
        tombol.textContent = `Mengunggah bukti ${i + 1}/${siap.length}…`;
        try { hasil = await panggil('unggahBukti', { id: hasil.id, nama: siap[i].nama, data: siap[i].data }); ganti(hasil); }
        catch (e) { gagal = `Transaksi tersimpan, tetapi bukti "${siap[i].nama}" gagal diunggah: ${e.message}. Buka Ubah untuk mengunggah ulang.`; break; }
      }
      kTab = 'transaksi'; await halKeu(hasil.id); if (gagal) pesan(gagal, true); else pesan(t ? 'Perubahan disimpan' : 'Transaksi dicatat');
    });
  };
}

/* ---------- Laporan PDF ---------- */
function halLaporanKeu() {
  const f = adaFilter(), awal = f.dari && f.sampai ? { dari: f.dari, sampai: f.sampai } : rentangBulan(0);
  layar.innerHTML = `<form class="kartu" id="f"><h2>Laporan keuangan</h2>
    <div class="dua"><label>Dari<input type="date" name="dari" value="${esc(awal.dari)}" required></label><label>Sampai<input type="date" name="sampai" value="${esc(awal.sampai)}" required></label></div>
    <div class="aksi"><button type="button" class="kecil" data-r="0">Bulan ini</button><button type="button" class="kecil" data-r="-1">Bulan lalu</button><button type="button" class="kecil" data-r="tahun">Tahun ini</button></div>
    <label class="cek"><input type="checkbox" name="lampir" checked> Sertakan lampiran bukti di halaman belakang</label>
    <div id="pratinjau" class="redup"></div>
    <div class="aksi"><button class="utama" id="buat">Buat laporan PDF</button><button type="button" id="kembali">Kembali</button></div><div id="hasil"></div></form>`;
  const f2 = $('#f');
  const hitung = () => {
    if (!f2.dari.value || !f2.sampai.value || f2.dari.value > f2.sampai.value) { $('#pratinjau').textContent = 'Periksa tanggal: awal harus sebelum akhir.'; return null; }
    const r = KeuanganPDF.rekap(keu, f2.dari.value, f2.sampai.value), nb = KeuanganPDF.urutanBukti(r).length;
    $('#pratinjau').innerHTML = `${r.baris.length} transaksi, ${nb} bukti. Saldo awal ${rp(r.awal)}, saldo akhir ${rp(r.akhir)}.${r.tanpaBukti ? ` <span class="minus">${r.tanpaBukti} transaksi belum ada bukti.</span>` : ''}${nb > 60 ? ' Laporan dengan banyak bukti butuh beberapa menit dan berukuran besar.' : ''}`;
    return r;
  };
  ['dari', 'sampai'].forEach((n) => (f2[n].onchange = hitung)); hitung();
  f2.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => {
    const v = b.dataset.r, th = hariIni().slice(0, 4), r = v === 'tahun' ? { dari: th + '-01-01', sampai: th + '-12-31' } : rentangBulan(Number(v));
    f2.dari.value = r.dari; f2.sampai.value = r.sampai; hitung();
  }));
  klik('kembali', () => gambarKeu());
  f2.onsubmit = (ev) => {
    ev.preventDefault();
    jalankan($('#buat'), async () => {
      const r = hitung(); if (!r) throw new Error('Periode tidak valid');
      const tombol = $('#buat'), bytes = new Map(), daftar = f2.lampir.checked ? KeuanganPDF.urutanBukti(r) : [];
      for (let i = 0; i < daftar.length;) {
        tombol.textContent = `Mengambil bukti ${Math.min(i + 1, daftar.length)}/${daftar.length}…`;
        const minta = daftar.slice(i, i + 8).map((x) => ({ id: x.t.id, berkasId: x.f.id }));
        let hasil;
        try { hasil = await panggil('ambilBukti', { daftar: minta }); } catch (e) { hasil = await panggil('ambilBukti', { daftar: minta }); }
        for (const b of hasil.berkas) if (b.data) bytes.set(b.berkasId, dariBase64(b.data));
        i += hasil.berkas.length;
        if (!hasil.berkas.length) throw new Error('Bukti tidak dapat diambil');
      }
      tombol.textContent = 'Menyusun PDF…';
      const pdf = await KeuanganPDF.buat(keu, f2.dari.value, f2.sampai.value, { aset: await SuratPDF.muatAset(''), pembuat: saya.nama, bytes, tanpaLampiran: !f2.lampir.checked });
      const nama = `Laporan Keuangan UGE ${f2.dari.value} s.d. ${f2.sampai.value}.pdf`, mb = (pdf.length / 1048576).toFixed(1).replace('.', ',');
      $('#hasil').innerHTML = `<p>Laporan siap (${mb} MB).</p><div class="aksi"><button type="button" class="utama" id="unduhLap">Unduh PDF</button></div><div id="pv" class="pratinjau"></div>`;
      klik('unduhLap', () => unduh(pdf, nama));
      const n = (await PDFLib.PDFDocument.load(pdf, { updateMetadata: false })).getPageCount();
      if (n <= 8) await tampilPdf($('#pv'), pdf); else $('#pv').innerHTML = `<p class="redup">${n} halaman. Pratinjau tidak ditampilkan; unduh untuk melihatnya.</p>`;
    });
  };
}

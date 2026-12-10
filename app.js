/* Persuratan UGE - antarmuka */
const $ = (s) => document.querySelector(s);
const layar = $('#layar'), menu = $('#menu');
const PERAN = { admin: 'Staff UGE (Admin)', sekretaris: 'Sekretaris UGE', kepala: 'Kepala UMB Global Engagement' };
const STATUS = { DRAF: 'Draf', MENUNGGU_PARAF: 'Menunggu paraf Sekretaris', MENUNGGU_KEPALA: 'Menunggu Kepala UMB Global Engagement', REVISI: 'Perlu revisi', DISETUJUI: 'Disetujui', BATAL: 'Dibatalkan' };
const simpanLokal = {
  get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* mode privat */ } }
};
let token = simpanLokal.get('uge_token'), saya = null, data = null, tab = 'tugas', cari = '';

function pesan(t, galat) {
  const p = $('#pesan'); p.textContent = t; p.className = galat ? 'galat' : ''; p.hidden = false;
  clearTimeout(p.t); p.t = setTimeout(() => (p.hidden = true), galat ? 7000 : 3500);
}
async function panggil(aksi, d) {
  try { return await api(aksi, Object.assign({ token }, d)); }
  catch (e) {
    if (e.message === 'SESI_HABIS') { keluarLokal(); throw new Error('Sesi berakhir. Silakan masuk kembali.'); }
    throw e;
  }
}
/* Dialog sendiri: confirm/prompt bawaan bisa diblokir saat aplikasi ditempel (iframe) di Blogger */
function dialog(teks, isian) {
  return new Promise((selesai) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><p>${esc(teks)}</p>${isian ? '<textarea rows="3"></textarea>' : ''}
      <div class="aksi"><button value="tidak">Batal</button><button value="ya" class="utama">${isian ? 'Kirim' : 'Ya, lanjutkan'}</button></div></form>`;
    d.onclose = () => { const ya = d.returnValue === 'ya'; const v = isian ? d.querySelector('textarea').value : ''; d.remove(); selesai(isian ? (ya ? v : null) : ya); };
    document.body.appendChild(d); d.showModal();
  });
}
const tanya = (t) => dialog(t, false), minta = (t) => dialog(t, true);
/* Menjalankan aksi dengan tombol terkunci agar tidak terkirim dua kali */
async function jalankan(tombol, fn) {
  const semua = [...document.querySelectorAll('button')].filter((b) => !b.disabled);
  semua.forEach((b) => (b.disabled = true));
  const asli = tombol && tombol.textContent;
  if (tombol) tombol.textContent = 'Memproses…';
  try { await fn(); } catch (e) { pesan(e.message, true); }
  finally { semua.forEach((b) => (b.disabled = false)); if (tombol) tombol.textContent = asli; }
}
const klik = (id, fn) => { const b = $('#' + id); if (b) b.onclick = () => jalankan(b, () => fn(b)); };

function keluarLokal() { token = null; saya = null; data = null; simpanLokal.set('uge_token', null); halMasuk(); }

/* ---------- Masuk dan sandi ---------- */
function halMasuk() {
  menu.hidden = true; $('#siapa').textContent = 'UMB Global Engagement';
  layar.innerHTML = `<form class="kartu sempit masuk" id="f"><img class="merek" src="assets/logo-panjang.png" alt="UGE Letter App, Universitas Muhammadiyah Bengkulu" width="1100" height="285"><h2>Masuk</h2>
    <label>Username (email)<input name="u" autocomplete="username" required></label>
    <label>Sandi<input name="s" type="password" autocomplete="current-password" required></label>
    <button class="utama">Masuk</button></form>`;
  $('#f').onsubmit = (ev) => {
    ev.preventDefault(); const f = ev.target;
    jalankan(f.querySelector('button'), async () => {
      const r = await api('login', { username: f.u.value, sandi: f.s.value });
      token = r.token; saya = r.user; simpanLokal.set('uge_token', token);
      /* Minta browser tidak membuang data masuk saat ruang penyimpanan menipis */
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      await mulai();
    });
  };
}
function halSandi() {
  layar.innerHTML = `<form class="kartu sempit" id="f"><h2>Ganti sandi</h2>
    ${saya.wajibGanti ? '<p>Ganti sandi sementara sebelum melanjutkan.</p>' : ''}
    <label>Sandi lama<input name="l" type="password" autocomplete="current-password" required></label>
    <label>Sandi baru (minimal 8 karakter)<input name="b" type="password" autocomplete="new-password" minlength="8" required></label>
    <label>Ulangi sandi baru<input name="c" type="password" autocomplete="new-password" required></label>
    <button class="utama">Simpan sandi</button></form>`;
  $('#f').onsubmit = (ev) => {
    ev.preventDefault(); const f = ev.target;
    if (f.b.value !== f.c.value) return pesan('Ulangan sandi tidak sama', true);
    jalankan(f.querySelector('button'), async () => {
      await panggil('gantiSandi', { lama: f.l.value, baru: f.b.value });
      saya.wajibGanti = false; pesan('Sandi diganti'); await mulai();
    });
  };
}

async function mulai() {
  if (!saya) saya = await panggil('saya');
  $('#siapa').textContent = saya.nama + ' · ' + PERAN[saya.role];
  if (saya.wajibGanti) { menu.hidden = true; return halSandi(); }
  menu.hidden = false;
  menu.innerHTML = `<button id="mSurat">Beranda</button><button id="mBaru">+ Buat surat</button>${bisaBuatSert() ? '<button id="mSert">+ Buat sertifikat</button>' : ''}${bisaKeuangan() ? '<button id="mKeu">Keuangan</button>' : ''}
    ${saya.role === 'kepala' ? '<button id="mUser">Pengguna</button><button id="mAtur">Pengaturan</button>' : ''}
    <button id="mSandi">Sandi</button><button id="mKeluar">Keluar</button>`;
  klik('mSurat', halDaftar); klik('mBaru', () => halEditor()); klik('mSert', () => halEditorSert()); klik('mKeu', () => halKeuangan()); klik('mUser', halUser); klik('mAtur', halAtur);
  klik('mSandi', halSandi);
  klik('mKeluar', async () => { await panggil('logout').catch(() => {}); keluarLokal(); });
  await halDaftar();
  /* Tautan dari email membuka surat yang dimaksud */
  const cariUrl = new URLSearchParams(location.search), tuju = cariUrl.get('s'), tujuSert = cariUrl.get('c');
  if (tuju || tujuSert) { history.replaceState(null, '', location.pathname); await (tuju ? halSurat(tuju) : halSert(tujuSert)); }
}

/* ---------- Daftar surat ---------- */
function perluTindakan(s) {
  const milik = s.pembuatId === saya.id && (s.status === 'DRAF' || s.status === 'REVISI');
  /* Surat yang sudah disetujui kembali ke pembuatnya */
  const kembali = s.pembuatId === saya.id && s.status === 'DISETUJUI' &&
    ((s.metode === 'SERUNAI' && !s.serunaiPada) || (s.metode === 'TTD' && Date.now() - Date.parse(s.disetujuiPada) < 7 * 864e5));
  if (saya.role === 'sekretaris') return milik || kembali || s.status === 'MENUNGGU_PARAF';
  if (saya.role === 'kepala') return milik || s.status === 'MENUNGGU_KEPALA';
  return milik || kembali;
}
const label = (s) => `<span class="status ${s.status}">${STATUS[s.status]}${s.status === 'DISETUJUI' ? (s.metode === 'TTD' ? ' · TTD digital' : s.serunaiPada ? ' · sudah ke Serunai' : ' · untuk Serunai') : ''}</span>`;

async function halDaftar() {
  layar.textContent = 'Memuat…';
  data = await panggil('daftar');
  gambarDaftar();
}
/* ---------- Ayat dan kata motivasi harian ---------- */
/* Nomor hari menurut WIB: berganti tepat pukul 00.00 */
const hariKe = () => Math.floor((Date.now() + 7 * 36e5) / 864e5);
let hariTampil = 0;
function kartuHarian() {
  hariTampil = hariKe();
  const v = AYAT[hariTampil % AYAT.length], m = MOTIVASI[hariTampil % MOTIVASI.length];
  const tanggal = new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `<section class="harian" aria-label="Pengingat hari ini"><small>${esc(tanggal)}</small>
    <p class="arab" lang="ar" dir="rtl">${esc(v.a)}</p><p class="arti">${esc(v.t)}</p><small class="rujukan">${esc(v.r)}</small>
    <p class="motivasi">${esc(m)}</p><small class="sumber">Terjemahan: Kementerian Agama RI, melalui QuranEnc.com</small></section>`;
}
function gambarDaftar() {
  const sert = data.sertifikat || [];
  const jumlah = data.surat.filter(perluTindakan).length + sert.filter(perluTindakanSert).length;
  const pilihanBuat = bisaBuatSert() ? `<div class="buat"><button id="buatSurat"><b>Buat surat</b><span>Surat resmi, manual atau dengan AI</span></button>
    <button id="buatSert"><b>Buat sertifikat</b><span>Satu atau banyak penerima sekaligus</span></button></div>` : '';
  layar.innerHTML = `${kartuHarian()}${pilihanBuat}<div class="tab">
    <button data-t="tugas">Perlu tindakan (${jumlah})</button><button data-t="semua">Semua</button><button data-t="setuju">Disetujui</button>
    <button id="segar">Muat ulang</button></div>
    <input id="cari" type="search" placeholder="Cari nomor, hal, tujuan, kegiatan, atau nama" value="${esc(cari)}">
    <p class="redup">Nomor berikutnya: <b>${esc(data.nomorBerikut)}</b></p><div id="isi"></div>`;
  /* Surat dan sertifikat tampil dalam satu daftar, yang terbaru di atas */
  const semua = data.surat.map((s) => ({ s, tugas: perluTindakan(s), teks: s.nomor + ' ' + s.hal + ' ' + s.tujuan }))
    .concat(sert.map((s) => ({ s, sert: true, tugas: perluTindakanSert(s), teks: s.kegiatan + ' ' + s.judul + ' ' + daftarPenerima(s).map((p) => p.nama + ' ' + (p.nomor || '')).join(' ') })))
    .sort((x, y) => String(y.s.dibuat).localeCompare(String(x.s.dibuat)));
  const kartu = ({ s, sert: iniSert }) => iniSert
    ? `<a class="kartu surat sertifikat" href="#" data-sert="${esc(s.id)}"><b><i class="jenis">Sertifikat</i> ${esc(s.kegiatan || '(tanpa judul kegiatan)')}</b>
      <span>${esc(ringkasNomor(s))} · ${esc(ringkasPenerima(s))}</span>
      <span>${labelSert(s)} <small>oleh ${esc(s.pembuatNama)}</small></span>${s.status === 'REVISI' ? `<span class="catatan">${esc(s.catatan)}</span>` : ''}</a>`
    : `<a class="kartu surat" href="#" data-id="${esc(s.id)}">
      <b>${esc(s.hal || '(tanpa hal)')}</b><span>${esc(s.nomor || 'Belum bernomor')} · ${esc(s.tujuan.split('\n')[0])}</span>
      <span>${label(s)} <small>oleh ${esc(s.pembuatNama)}</small></span>${s.status === 'REVISI' ? `<span class="catatan">${esc(s.catatan)}</span>` : ''}</a>`;
  const isi = () => {
    const d = semua.filter((x) => (tab === 'tugas' ? x.tugas : tab === 'setuju' ? x.s.status === 'DISETUJUI' : true) &&
      x.teks.toLowerCase().includes(cari.toLowerCase()));
    $('#isi').innerHTML = d.length ? d.map(kartu).join('') : '<p class="kartu">Tidak ada surat atau sertifikat di daftar ini.</p>';
    const buka = (fn, id) => (e) => { e.preventDefault(); fn(id).catch((x) => pesan(x.message, true)); };
    document.querySelectorAll('[data-id]').forEach((a) => (a.onclick = buka(halSurat, a.dataset.id)));
    document.querySelectorAll('[data-sert]').forEach((a) => (a.onclick = buka(halSert, a.dataset.sert)));
  };
  document.querySelectorAll('[data-t]').forEach((b) => {
    b.classList.toggle('aktif', b.dataset.t === tab);
    b.onclick = () => { tab = b.dataset.t; gambarDaftar(); };
  });
  klik('segar', halDaftar); klik('buatSurat', () => halEditor()); klik('buatSert', () => halEditorSert());
  $('#cari').oninput = (e) => { cari = e.target.value; isi(); };
  isi();
}

const opsiPdf = () => ({ ttd: data.ttd, nomorPerkiraan: data.nomorBerikut });
/* ---------- Lampiran ---------- */
const simpananBerkas = new Map(); /* isi lampiran diunduh sekali per sesi buka */
async function isiBerkas(s) {
  return Promise.all(daftarBerkas(s).map(async (b) => {
    if (!simpananBerkas.has(b.id)) simpananBerkas.set(b.id, dariBase64((await panggil('ambilBerkas', { id: s.id, berkasId: b.id })).data));
    return Object.assign({ byte: simpananBerkas.get(b.id) }, b);
  }));
}
const pdfLengkap = async (s) => buatPdf(s, Object.assign(opsiPdf(), { berkas: await isiBerkas(s) }));
const ukuran = (n) => (n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB');
const barisBerkas = (s, bisaHapus) => daftarBerkas(s).map((b) => `<li><span>${esc(b.nama)} <small>${ukuran(b.ukuran)}</small></span>
  <button type="button" data-buka="${esc(b.id)}">Unduh</button>${bisaHapus ? `<button type="button" class="bahaya" data-buang="${esc(b.id)}">Hapus</button>` : ''}</li>`).join('');
function pasangUnduhBerkas(s) {
  document.querySelectorAll('[data-buka]').forEach((t) => (t.onclick = () => jalankan(t, async () => {
    const b = (await isiBerkas(s)).find((x) => x.id === t.dataset.buka);
    await unduh(b.byte, b.nama, b.tipe);
  })));
}
const keBase64 = (berkas) => new Promise((ok, gagal) => {
  const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => gagal(new Error('Berkas tidak terbaca')); r.readAsDataURL(berkas);
});
/* Diperiksa sebelum dikirim agar berkas yang tidak bisa digabung langsung ditolak */
async function periksaBerkas(daftar, lama) {
  if (lama.length + daftar.length > 5) throw new Error('Paling banyak 5 lampiran per surat');
  let total = lama.reduce((n, b) => n + b.ukuran, 0);
  for (const f of daftar) {
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) throw new Error(`"${f.name}" ditolak. Lampiran harus PDF, JPG, atau PNG. Berkas Word atau Excel disimpan sebagai PDF dulu.`);
    if (f.size > 5 * 1048576) throw new Error(`"${f.name}" lebih dari 5 MB`);
    total += f.size;
    try {
      const b = new Uint8Array(await f.arrayBuffer());
      if (/\.pdf$/i.test(f.name)) await PDFLib.PDFDocument.load(b);
      else { const d = await PDFLib.PDFDocument.create(); await (/\.png$/i.test(f.name) ? d.embedPng(b) : d.embedJpg(b)); }
    } catch (e) { throw new Error(`"${f.name}" rusak atau berkata sandi, sehingga tidak dapat digabungkan.`); }
  }
  if (total > 10 * 1048576) throw new Error('Jumlah seluruh lampiran lebih dari 10 MB');
}
const namaFile = (s) => (s.nomor || 'DRAF').replace(/\//g, '-') + ' ' + s.hal.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 60).trim() + '.pdf';

/* ---------- Detail dan persetujuan ---------- */
async function halSurat(id) {
  const s = data.surat.find((x) => x.id === id);
  if (!s) return halDaftar();
  const milik = s.pembuatId === saya.id, kep = saya.role === 'kepala', st = s.status;
  const bisaUbah = (milik && (st === 'DRAF' || st === 'REVISI')) || (kep && st !== 'DISETUJUI' && st !== 'BATAL');
  const t = (id2, teks, kelas) => `<button id="${id2}" class="${kelas || ''}">${teks}</button>`;
  let aksi = t('kembali', '← Kembali');
  if (bisaUbah) aksi += t('ubah', 'Ubah');
  if ((milik || kep) && (st === 'DRAF' || st === 'REVISI')) aksi += t('ajukan', saya.role === 'admin' ? 'Teruskan ke Sekretaris' : 'Teruskan ke Kepala UMB Global Engagement', 'utama');
  if (saya.role === 'sekretaris' && st === 'MENUNGGU_PARAF') aksi += t('paraf', 'Paraf & teruskan ke Kepala', 'utama');
  if (kep && st === 'MENUNGGU_KEPALA') aksi += t('setuju', 'Setujui (untuk Serunai)', 'utama') + t('bubuh', 'Bubuhkan TTD Digital', 'utama emas');
  if (s.pembuatRole !== 'kepala') if ((saya.role === 'sekretaris' && st === 'MENUNGGU_PARAF') || (kep && (st === 'MENUNGGU_PARAF' || st === 'MENUNGGU_KEPALA'))) aksi += t('revisi', `Kembalikan ke ${s.pembuatRole === 'sekretaris' ? 'Sekretaris' : 'Admin'} untuk revisi`, 'bahaya');
  const adaBerkas = daftarBerkas(s).length;
  if (st === 'DISETUJUI') aksi += t('unduh', adaBerkas ? 'Unduh PDF + lampiran' : 'Unduh PDF', 'utama') + (adaBerkas ? t('unduhSurat', 'Unduh surat saja') : '');
  if (st === 'DISETUJUI' && s.metode === 'SERUNAI' && !s.serunaiPada && (saya.role === 'admin' || kep || milik)) aksi += t('serunai', 'Tandai sudah diunggah ke Serunai');
  if (!s.nomor && (milik || kep)) aksi += t('hapus', 'Hapus draf', 'bahaya');
  if (kep && s.nomor && st !== 'BATAL') aksi += t('batal', 'Batalkan surat', 'bahaya');
  layar.innerHTML = `<div class="kartu"><h2>${esc(s.hal || '(tanpa hal)')}</h2><p>${esc(s.nomor || 'Belum bernomor')} · ${label(s)}</p>
    ${s.catatan ? `<p class="catatan">${esc(s.catatan)}</p>` : ''}<div class="aksi">${aksi}</div>
    ${adaBerkas ? `<h3>Lampiran (${adaBerkas})</h3><ul class="berkas">${barisBerkas(s)}</ul>` : ''}
    <form id="panelRevisi" hidden><label>Apa saja yang harus direvisi?<textarea id="isiRevisi" rows="5" placeholder="Tulis satu poin per baris"></textarea></label>
    <button type="button" id="kirimRevisi" class="utama">Kirim ke ${esc(s.pembuatNama)}</button></form></div>
    <div id="pratinjau" class="pratinjau">Menyusun pratinjau…</div>`;
  const lanjut = async (aksiApi, d, teks) => { await panggil(aksiApi, Object.assign({ id }, d)); const w = window.peringatanServer; await halDaftar(); pesan(w || teks, !!w); };
  klik('kembali', gambarDaftar);
  klik('ubah', () => halEditor(s));
  klik('ajukan', async () => { if (await tanya('Teruskan surat ini? Nomor surat akan ditetapkan.')) await lanjut('ajukan', {}, 'Surat diteruskan'); });
  klik('paraf', async () => { if (await tanya('Bubuhkan paraf Anda dan teruskan ke Kepala UMB Global Engagement?')) await lanjut('paraf', { versi: s.diubah }, 'Surat diparaf'); });
  klik('setuju', async () => { if (await tanya('Setujui surat ini tanpa tanda tangan (QR dibubuhkan Serunai)?')) await lanjut('setujui', { metode: 'SERUNAI', versi: s.diubah }, 'Surat disetujui'); });
  klik('bubuh', async () => { if (await tanya('Bubuhkan TTD digital Anda pada surat ini?')) await lanjut('setujui', { metode: 'TTD', versi: s.diubah }, 'TTD digital dibubuhkan'); });
  const tombolRevisi = $('#revisi');
  if (tombolRevisi) tombolRevisi.onclick = () => { $('#panelRevisi').hidden = false; $('#isiRevisi').focus(); };
  $('#panelRevisi').onsubmit = (e) => e.preventDefault();
  klik('kirimRevisi', async () => {
    const c = $('#isiRevisi').value.trim();
    if (!c) return pesan('Tulis dulu bagian yang harus direvisi', true);
    await lanjut('revisi', { catatan: c }, 'Surat dikembalikan untuk revisi');
  });
  klik('batal', async () => { const c = await minta('Alasan pembatalan (nomor tetap tercatat terpakai):'); if (c && c.trim()) await lanjut('batalkan', { catatan: c }, 'Surat dibatalkan'); });
  klik('hapus', async () => { if (await tanya('Hapus draf ini secara permanen?')) await lanjut('hapusDraf', {}, 'Draf dihapus'); });
  klik('serunai', () => lanjut('serunai', {}, 'Ditandai sudah diunggah'));
  klik('unduh', async () => unduh(await pdfLengkap(s), namaFile(s)));
  klik('unduhSurat', async () => unduh(await buatPdf(s, opsiPdf()), namaFile(s)));
  pasangUnduhBerkas(s);
  const sek = $('#pratinjau');
  try { await tampilPdf(sek, await pdfLengkap(s)); }
  catch (e) {
    /* Penyetuju harus tahu bila lampiran tidak ikut tampil */
    pesan(e.message, true);
    ['paraf', 'setuju', 'bubuh'].forEach((n) => { if ($('#' + n)) $('#' + n).remove(); });
    sek.innerHTML = `<p class="catatan">${esc(e.message)} Muat ulang sebelum memberi paraf atau persetujuan.</p>`;
  }
}

/* ---------- Editor ---------- */
/* Kalimat baku surat berbahasa Indonesia; samakan dengan PEMBUKA dan PENUTUP di Code.gs */
const PEMBUKA = 'Waba’du, teriring salam semoga Allah SWT senantiasa melimpahkan rahmat dan karunia-Nya kepada kita semua dalam menjalankan aktivitas sehari-hari.';
const BAWAAN = {
  id: { salamPembuka: 'Assalamu’alaikum Wr. Wb.', salamPenutup: 'Nashrun minallahi wa fathun qarib\nWa basysyiril mu’minin\nWassalamu’alaikum Wr. Wb.', tempat: 'Tempat', isi: PEMBUKA + '\n\n' },
  en: { salamPembuka: 'Dear Sir/Madam,', salamPenutup: 'Sincerely,', tempat: '', isi: '' }
};
function halEditor(s) {
  const d = s || Object.assign({ bahasa: 'id', lampiran: '-', hal: '', tujuan: '', tembusan: '' }, BAWAAN.id);
  const kunci = 'uge_draf_' + saya.id + '_' + (d.id || 'baru');
  const isian = (n, l, r, ph) => `<label>${l}${r ? `<textarea name="${n}" rows="${r}" placeholder="${ph || ''}">${esc(d[n])}</textarea>` : `<input name="${n}" value="${esc(d[n])}" placeholder="${ph || ''}">`}</label>`;
  layar.innerHTML = `<form id="f"><div class="kartu"><h2>${s ? 'Ubah surat' : 'Surat baru'}</h2>${d.status === 'REVISI' ? `<p class="catatan">${esc(d.catatan)}</p>` : ''}
    <p class="redup">${esc(d.nomor ? 'Nomor ' + d.nomor : 'Nomor dan tanggal ditetapkan saat surat diteruskan. Perkiraan: ' + data.nomorBerikut)}</p>
    <label>Bahasa<select name="bahasa"><option value="id">Bahasa Indonesia</option><option value="en">English</option></select></label>
    ${isian('tujuan', 'Ditujukan kepada', 3, 'Contoh: Wakil Rektor II Universitas Muhammadiyah Bengkulu')}
    ${isian('tempat', 'Tempat tujuan')}</div>
    <div class="kartu ai"><h3>Tulis dengan AI</h3><label>Pokok isi surat<textarea id="instruksi" rows="3" placeholder="Contoh: undangan rapat persiapan pemeringkatan, Senin 7 Desember 2026 pukul 09.00 di ruang UGE"></textarea></label>
    <button type="button" id="ai">Buat isi surat</button></div>
    <div class="kartu">${isian('hal', 'Hal')}${isian('lampiran', 'Lampiran')}${isian('salamPembuka', 'Salam pembuka')}
    ${isian('isi', 'Isi surat', 14)}
    <p class="redup">Baris kosong = paragraf baru · **tebal** · *miring* · “1. ” atau “- ” untuk daftar · “Waktu : 09.00 WIB” untuk rincian sejajar</p>
    ${isian('salamPenutup', 'Salam penutup', 3)}${isian('tembusan', 'Tembusan (satu per baris, boleh kosong)', 2)}
    <div class="unggah"><b>Berkas lampiran</b><ul class="berkas">${barisBerkas(s, true)}</ul>
    <input id="pilih" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple hidden>
    <button type="button" id="tambahBerkas">Unggah lampiran</button>
    <p class="redup">PDF, JPG, atau PNG. Paling banyak 5 berkas, 5 MB per berkas, 10 MB seluruhnya. Surat disimpan otomatis saat mengunggah.</p></div>
    <div class="aksi"><button type="button" id="kembali">← Kembali</button><button type="button" id="lihat">Pratinjau</button>
    <button type="button" id="simpan" class="utama">Simpan</button></div></div></form>
    <div id="pratinjau" class="pratinjau"></div>`;
  const f = $('#f'); f.bahasa.value = d.bahasa;
  const ambil = () => Object.fromEntries(new FormData(f));
  const pasang = (o) => Object.keys(o).forEach((k) => { if (f.elements[k]) f.elements[k].value = o[k]; });
  /* Cadangan lokal agar ketikan tidak hilang bila koneksi putus */
  const cadangan = simpanLokal.get(kunci);
  if (cadangan) try { const c = JSON.parse(cadangan); if (c.dasar === (d.diubah || '')) { pasang(c.isi); pesan('Ketikan yang belum disimpan dipulihkan'); } } catch (e) { /* abaikan */ }
  f.oninput = () => simpanLokal.set(kunci, JSON.stringify({ dasar: d.diubah || '', isi: ambil() }));
  f.onsubmit = (e) => e.preventDefault();
  f.bahasa.onchange = () => {
    const baru = BAWAAN[f.bahasa.value], lama = BAWAAN[f.bahasa.value === 'en' ? 'id' : 'en'];
    ['salamPembuka', 'salamPenutup', 'tempat', 'isi'].forEach((k) => { const v = f.elements[k].value.trim(); if (v === lama[k].trim() || !v) f.elements[k].value = baru[k]; });
  };
  klik('kembali', () => { gambarDaftar(); });
  klik('ai', async () => {
    if (f.isi.value.trim() && f.isi.value.trim() !== PEMBUKA && !(await tanya('Ganti isi surat yang sudah ada dengan hasil AI?'))) return;
    const r = await panggil('generate', { bahasa: f.bahasa.value, tujuan: f.tujuan.value, instruksi: $('#instruksi').value });
    pasang(r); f.oninput(); pesan('Draf AI dibuat. Periksa fakta, nama, dan tanggal sebelum diteruskan.');
  });
  /* Lampiran melekat pada surat tersimpan, jadi ketikan disimpan lebih dulu */
  let idSurat = d.id;
  const simpanDulu = async () => {
    const r = await panggil('simpan', { surat: Object.assign(ambil(), { id: idSurat }) });
    idSurat = r.id; simpanLokal.set(kunci, null); return r;
  };
  const bukaLagi = async (teks) => {
    const konsep = $('#instruksi').value;
    data = await panggil('daftar');
    const baru = data.surat.find((x) => x.id === idSurat);
    halEditor(baru); $('#instruksi').value = konsep; $('.unggah').scrollIntoView({ block: 'center' });
    if (teks) pesan(teks);
  };
  $('#tambahBerkas').onclick = () => $('#pilih').click();
  $('#pilih').onchange = () => {
    const daftar = [...$('#pilih').files]; $('#pilih').value = '';
    if (!daftar.length) return;
    jalankan($('#tambahBerkas'), async () => {
      await periksaBerkas(daftar, daftarBerkas(s));
      await simpanDulu();
      let galat = null;
      try { for (const b of daftar) await panggil('unggah', { id: idSurat, nama: b.name, data: await keBase64(b) }); }
      catch (e) { galat = e; }
      await bukaLagi(galat ? '' : 'Lampiran diunggah');
      if (galat) pesan(galat.message, true);
    });
  };
  pasangUnduhBerkas(s);
  document.querySelectorAll('[data-buang]').forEach((t) => (t.onclick = () => jalankan(t, async () => {
    if (!(await tanya('Hapus lampiran ini?'))) return;
    await simpanDulu();
    await panggil('hapusBerkas', { id: idSurat, berkasId: t.dataset.buang });
    await bukaLagi('Lampiran dihapus');
  })));
  klik('lihat', async () => {
    const sementara = Object.assign({ status: 'DRAF', pembuatNama: saya.nama, pembuatRole: saya.role }, s, ambil());
    await tampilPdf($('#pratinjau'), await pdfLengkap(sementara));
    $('#pratinjau').scrollIntoView({ behavior: 'smooth' });
  });
  klik('simpan', async () => {
    const r = await simpanDulu(); pesan('Surat disimpan');
    data = await panggil('daftar'); await halSurat(r.id);
  });
}

/* ---------- Pengguna (Kepala) ---------- */
async function halUser() {
  layar.textContent = 'Memuat…';
  const daftar = await panggil('users');
  const form = (u) => `<form class="kartu" data-u="${esc(u.id || '')}"><div class="grid">
    <label>Nama lengkap<input name="nama" value="${esc(u.nama)}" required></label>
    <label>Username (email)<input name="username" value="${esc(u.username)}" required></label>
    <label>Peran<select name="role">${Object.keys(PERAN).map((k) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${PERAN[k]}</option>`).join('')}</select></label></div>
    ${u.id ? `<label class="cek"><input type="checkbox" name="aktif" ${u.aktif ? 'checked' : ''}> Akun aktif</label><label class="cek"><input type="checkbox" name="reset"> Buat sandi sementara baru</label>` : ''}
    <button class="utama">${u.id ? 'Simpan' : 'Tambah pengguna'}</button></form>`;
  layar.innerHTML = `<div id="sandiBaru"></div><h2>Tambah pengguna</h2>${form({ role: 'admin' })}<h2>Daftar pengguna</h2>${daftar.map(form).join('')}`;
  document.querySelectorAll('form[data-u]').forEach((f) => (f.onsubmit = (e) => {
    e.preventDefault();
    const user = { id: f.dataset.u, nama: f.nama.value, username: f.username.value, role: f.role.value, aktif: f.aktif ? f.aktif.checked : true, reset: f.reset ? f.reset.checked : false };
    jalankan(f.querySelector('button'), async () => {
      const r = await panggil('simpanUser', { user });
      const w = window.peringatanServer; await halUser(); pesan(w || (r.sandi ? 'Tersimpan. Sandi sementara dikirim ke email.' : 'Tersimpan'), !!w);
      if (r.sandi) { $('#sandiBaru').innerHTML = `<p class="catatan">Sandi sementara <b>${esc(user.username)}</b>: <code>${esc(r.sandi)}</code><br>Salin sekarang. Sandi ini tidak ditampilkan lagi.</p>`; scrollTo(0, 0); }
    });
  }));
}

/* ---------- Pengaturan (Kepala) ---------- */
async function halAtur() {
  layar.textContent = 'Memuat…';
  const p = await panggil('pengaturan');
  const i = (n, l, v, t) => `<label>${l}<input name="${n}" type="${t || 'text'}" value="${esc(v)}" autocomplete="off"></label>`;
  layar.innerHTML = `<form class="kartu" id="f"><h2>Pengaturan</h2>
    ${i('nomorTerakhir', `Nomor urut terakhir yang sudah terpakai tahun ${p.tahun}`, p.nomorTerakhir, 'number')}
    ${i('nama', 'Nama penanda tangan', p.nama)}${i('np', 'NP', p.np)}${i('jabatanId', 'Jabatan (Indonesia)', p.jabatanId)}${i('jabatanEn', 'Jabatan (Inggris)', p.jabatanEn)}
    ${i('apiKey', 'API key Gemini ' + (p.adaKey ? '(sudah tersimpan, isi hanya untuk mengganti)' : '(belum diisi)'), '', 'password')}
    ${i('model', 'Model Gemini', p.model)}<button class="utama">Simpan pengaturan</button></form>`;
  $('#f').onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target)); d.nomorTerakhir = Number(d.nomorTerakhir);
    jalankan(e.target.querySelector('button'), async () => { await panggil('simpanPengaturan', { data: d }); await halAtur(); pesan('Pengaturan disimpan'); });
  };
}

/* ---------- Pemasangan sebagai aplikasi ---------- */
const terpasang = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let ajakan = null;
const tombolPasang = $('#pasang');
/* Tombol selalu tersedia selama aplikasi belum dibuka sebagai aplikasi terpasang */
tombolPasang.hidden = terpasang;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ajakan = e; });
addEventListener('appinstalled', () => { ajakan = null; tombolPasang.hidden = true; pesan('Aplikasi terpasang. Buka lewat ikon UGE Letter.'); });
tombolPasang.onclick = async () => {
  if (window.top !== window) return void window.open(location.origin + location.pathname + '?pasang=1', '_blank', 'noopener');
  if (ajakan) { const a = ajakan; ajakan = null; a.prompt(); return; }
  panduanPasang();
};
function panduanPasang() {
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog"><h3>Pasang di HP</h3><ol>${iOS
    ? '<li>Buka halaman ini di <b>Safari</b>.</li><li>Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas).</li><li>Pilih <b>Tambahkan ke Layar Utama</b>, lalu <b>Tambah</b>.</li>'
    : '<li>Buka halaman ini di <b>Chrome</b>.</li><li>Ketuk menu <b>⋮</b> di kanan atas.</li><li>Pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</li>'}</ol>
    <p class="redup">Bila halaman terbuka dari dalam WhatsApp atau Instagram, pilih dulu “Buka di browser”.</p><button class="utama">Mengerti</button></form>`;
  d.onclose = () => d.remove(); document.body.appendChild(d); d.showModal();
}
if (new URLSearchParams(location.search).has('pasang') && !terpasang) setTimeout(panduanPasang, 600);

/* ---------- Selalu versi dan data terbaru ---------- */
/* Isi berkas inti dibandingkan, jadi pembaruan di GitHub terdeteksi tanpa perlu menaikkan nomor versi */
const BERKAS_VERSI = ['./', 'style.css', 'config.js', 'umum.js', 'app.js', 'surat-pdf.js', 'sertifikat-pdf.js', 'sertifikat.js', 'keuangan-pdf.js', 'keuangan.js', 'data-harian.js'];
let sidikAwal = null, adaBaru = false, cekTerakhir = 0, segarTerakhir = Date.now(), pekerja = null;
/* Pembaruan hanya diterapkan di daftar surat atau halaman masuk, saat tidak ada yang sedang diketik */
function bolehSegarkan() {
  if (document.hidden || document.querySelector('dialog[open], button:disabled')) return false;
  if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return false;
  return !!layar.querySelector('.tab, .masuk');
}
const terapkanVersi = () => { if (adaBaru && bolehSegarkan()) { adaBaru = false; location.reload(); } };
async function cekVersi() {
  cekTerakhir = Date.now();
  if (pekerja) pekerja.update().catch(() => {});
  try {
    const isi = (await Promise.all(BERKAS_VERSI.map(async (u) => {
      const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(u); return r.text();
    }))).join('\n');
    if (sidikAwal === null) sidikAwal = isi; else if (isi !== sidikAwal) adaBaru = true;
  } catch (e) { /* sedang offline atau situs sedang diperbarui */ }
  terapkanVersi();
}
async function segarkanData() {
  if (!token || !data || !layar.querySelector('.tab') || !bolehSegarkan()) return;
  segarTerakhir = Date.now();
  let baru;
  try { baru = await panggil('daftar'); } catch (e) { return; }
  if (!layar.querySelector('.tab') || !bolehSegarkan()) return;
  const berubah = JSON.stringify(baru) !== JSON.stringify(data);
  data = baru;
  if (berubah) gambarDaftar();
}
function denyut(baruDibuka) {
  if (document.hidden) return;
  if (hariTampil !== hariKe() && layar.querySelector('.tab') && bolehSegarkan()) gambarDaftar();
  if (baruDibuka || Date.now() - cekTerakhir > 3e5) cekVersi(); else terapkanVersi();
  if (baruDibuka || Date.now() - segarTerakhir > 6e4) segarkanData();
}
setInterval(() => denyut(false), 15000);
document.addEventListener('visibilitychange', () => denyut(true));
addEventListener('online', () => denyut(true));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => (pekerja = r)).catch(() => {});
cekVersi();

(async () => {
  if (!token) return halMasuk();
  try { await mulai(); }
  catch (e) {
    if (!token) return;
    /* Token tetap disimpan: gangguan jaringan tidak membuat pengguna harus masuk lagi */
    layar.innerHTML = `<div class="kartu"><p>${esc(e.message)}</p><button onclick="location.reload()">Coba lagi</button></div>`;
    addEventListener('online', () => location.reload(), { once: true });
  }
})();

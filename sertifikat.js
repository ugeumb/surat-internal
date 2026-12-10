/* Antarmuka sertifikat: formulir, daftar penerima, persetujuan, unduh, dan kirim email */
const MAKS_PENERIMA = 100;
const JUDUL_SERT = {
  id: ['Sertifikat Penghargaan', 'Sertifikat', 'Sertifikat Peserta', 'Sertifikat Apresiasi', 'Piagam Penghargaan'],
  en: ['Certificate of Appreciation', 'Certificate', 'Certificate of Participation', 'Certificate of Completion', 'Certificate of Achievement']
};
const daftarPenerima = (s) => (s && s.penerima ? JSON.parse(s.penerima) : []);
const bisaBuatSert = () => saya.role === 'admin' || saya.role === 'sekretaris' || saya.role === 'kepala';
const bisaKirim = (s) => saya.role === 'admin' || saya.role === 'kepala' || s.pembuatId === saya.id;
const belumTerkirim = (s) => daftarPenerima(s).filter((p) => p.email && !p.terkirim);
const ringkasPenerima = (s) => { const d = daftarPenerima(s); return d.length ? d[0].nama + (d.length > 1 ? ` dan ${d.length - 1} lainnya` : '') : ''; };
const ringkasNomor = (s) => { const d = daftarPenerima(s).filter((p) => p.nomor); return d.length ? d[0].nomor + (d.length > 1 ? ` s.d. ${d[d.length - 1].nomor}` : '') : 'Belum bernomor'; };

function perluTindakanSert(s) {
  const milik = s.pembuatId === saya.id && (s.status === 'DRAF' || s.status === 'REVISI');
  /* Sertifikat yang disetujui tetap di daftar tugas sampai seluruh email terkirim, sekurangnya 7 hari */
  const kembali = s.status === 'DISETUJUI' && (saya.role === 'admin' || s.pembuatId === saya.id) &&
    (belumTerkirim(s).length > 0 || Date.now() - Date.parse(s.disetujuiPada) < 7 * 864e5);
  if (saya.role === 'sekretaris') return milik || kembali || s.status === 'MENUNGGU_PARAF';
  if (saya.role === 'kepala') return milik || s.status === 'MENUNGGU_KEPALA';
  return milik || kembali;
}
function labelSert(s) {
  const email = daftarPenerima(s).filter((p) => p.email), kirim = email.filter((p) => p.terkirim).length;
  const tambah = s.status !== 'DISETUJUI' ? '' : email.length ? ` · terkirim ${kirim}/${email.length}` : ' · siap diunduh';
  return `<span class="status ${s.status}">${STATUS[s.status]}${tambah}</span>`;
}
const nomorPerkiraan = () => data.nomorBerikut;
const buatPdfSert = async (s, penerima) => SertifikatPDF.buat(s, penerima, { aset: await SertifikatPDF.muatAset(''), urlValidasi: URL_VALIDASI, ttd: data.ttd, nomorPerkiraan: nomorPerkiraan() });
const aman = (t) => String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 70);
const namaFileSert = (s, p) => (p.nomor || 'DRAF').replace(/\//g, '-') + ' ' + aman(p.nama) + '.pdf';

/* ---------- Detail dan persetujuan ---------- */
async function halSert(id, pilih) {
  const s = (data.sertifikat || []).find((x) => x.id === id);
  if (!s) return halDaftar();
  const orang = daftarPenerima(s), st = s.status, kep = saya.role === 'kepala', milik = s.pembuatId === saya.id, setuju = st === 'DISETUJUI';
  const bisaUbah = (milik && (st === 'DRAF' || st === 'REVISI')) || (kep && !setuju && st !== 'BATAL');
  const t = (i, teks, kelas) => `<button id="${i}" class="${kelas || ''}">${teks}</button>`;
  let aksi = t('kembali', '← Kembali');
  if (bisaUbah) aksi += t('ubah', 'Ubah');
  if ((milik || kep) && (st === 'DRAF' || st === 'REVISI')) aksi += t('ajukan', saya.role === 'admin' ? 'Teruskan ke Sekretaris' : saya.role === 'kepala' ? 'Ajukan untuk TTD Digital' : 'Teruskan ke Kepala UMB Global Engagement', 'utama');
  if (saya.role === 'sekretaris' && st === 'MENUNGGU_PARAF') aksi += t('paraf', 'Paraf & teruskan ke Kepala', 'utama');
  if (kep && st === 'MENUNGGU_KEPALA') aksi += t('setuju', 'Setujui & bubuhkan TTD Digital', 'utama emas');
  if (s.pembuatRole !== 'kepala') if ((saya.role === 'sekretaris' && st === 'MENUNGGU_PARAF') || (kep && (st === 'MENUNGGU_PARAF' || st === 'MENUNGGU_KEPALA'))) aksi += t('revisi', `Kembalikan ke ${s.pembuatRole === 'sekretaris' ? 'Sekretaris' : 'Admin'} untuk revisi`, 'bahaya');
  if (setuju) aksi += t('unduhSemua', orang.length > 1 ? `Unduh semua (1 PDF, ${orang.length} halaman)` : 'Unduh PDF', 'utama');
  const antre = setuju && bisaKirim(s) ? belumTerkirim(s) : [];
  if (antre.length) aksi += t('kirimSemua', antre.length > 1 ? `Kirim email ke ${antre.length} penerima` : 'Kirim via email', 'utama emas');
  if (!s.tanggal && (milik || kep)) aksi += t('hapus', 'Hapus draf', 'bahaya');
  if (kep && s.tanggal && st !== 'BATAL') aksi += t('batal', 'Batalkan sertifikat', 'bahaya');
  const baris = orang.map((p, i) => `<li data-baris="${i}"><span><b>${esc(p.nama)}</b>
    <small>${esc(p.nomor || 'Belum bernomor')} · ${p.email ? esc(p.email) : 'tanpa email'}${p.terkirim ? ` · <em>terkirim ${esc(waktuSingkat(p.terkirim))}</em>` : ''}</small></span>
    <button type="button" data-lihat="${i}">Lihat</button>
    ${setuju ? `<button type="button" data-unduh="${i}">Unduh</button>` : ''}
    ${setuju && p.email && bisaKirim(s) ? `<button type="button" data-kirim="${i}">${p.terkirim ? 'Kirim ulang' : 'Kirim email'}</button>` : ''}</li>`).join('');
  layar.innerHTML = `<div class="kartu"><h2>${esc(s.kegiatan || '(tanpa judul kegiatan)')}</h2><p>${esc(s.judul)} · ${labelSert(s)} <small>oleh ${esc(s.pembuatNama)}</small></p>
    ${s.catatan ? `<p class="catatan">${esc(s.catatan)}</p>` : ''}<div class="aksi">${aksi}</div><p id="kemajuan" class="redup" aria-live="polite"></p>
    <form id="panelRevisi" hidden><label>Apa saja yang harus direvisi?<textarea id="isiRevisi" rows="5" placeholder="Tulis satu poin per baris"></textarea></label>
    <button type="button" id="kirimRevisi" class="utama">Kirim ke ${esc(s.pembuatNama)}</button></form></div>
    <div class="kartu"><h3>Penerima (${orang.length})</h3><ul class="berkas penerima">${baris}</ul></div>
    <div id="pratinjau" class="pratinjau">Menyusun pratinjau…</div>`;
  const dasar = { id, jenis: 'sertifikat' };
  const segar = async (teks, galat) => { data = await panggil('daftar'); await halSert(id); if (teks) pesan(teks, galat); };
  const lanjut = async (api2, d, teks) => {
    await panggil(api2, Object.assign({}, dasar, d)); const w = window.peringatanServer;
    await halDaftar(); pesan(w || teks, !!w);
  };
  klik('kembali', gambarDaftar);
  klik('ubah', () => halEditorSert(s));
  klik('ajukan', async () => { if (await tanya(`Teruskan sertifikat ini? ${orang.filter((p) => !p.nomor).length ? `${orang.filter((p) => !p.nomor).length} nomor surat akan ditetapkan.` : 'Nomor tidak berubah.'}`)) await lanjut('ajukan', {}, 'Sertifikat diteruskan'); });
  klik('paraf', async () => { if (await tanya(`Bubuhkan paraf Anda untuk ${orang.length} sertifikat ini dan teruskan ke Kepala UMB Global Engagement?`)) await lanjut('paraf', { versi: s.diubah }, 'Sertifikat diparaf'); });
  klik('setuju', async () => { if (await tanya(`Bubuhkan TTD digital Anda pada ${orang.length} sertifikat ini?`)) await lanjut('setujui', { versi: s.diubah }, 'TTD digital dibubuhkan'); });
  const tombolRevisi = $('#revisi');
  if (tombolRevisi) tombolRevisi.onclick = () => { $('#panelRevisi').hidden = false; $('#isiRevisi').focus(); };
  $('#panelRevisi').onsubmit = (e) => e.preventDefault();
  klik('kirimRevisi', async () => {
    const c = $('#isiRevisi').value.trim();
    if (!c) return pesan('Tulis dulu bagian yang harus direvisi', true);
    await lanjut('revisi', { catatan: c }, 'Sertifikat dikembalikan untuk revisi');
  });
  klik('batal', async () => { const c = await minta('Alasan pembatalan (seluruh sertifikat dalam kelompok ini menjadi tidak berlaku):'); if (c && c.trim()) await lanjut('batalkan', { catatan: c }, 'Sertifikat dibatalkan'); });
  klik('hapus', async () => { if (await tanya('Hapus draf ini secara permanen?')) await lanjut('hapusDraf', {}, 'Draf dihapus'); });

  const sek = $('#pratinjau');
  const lihat = async (i) => {
    sek.textContent = 'Menyusun pratinjau…';
    await tampilPdf(sek, await buatPdfSert(s, [orang[i]]));
    document.querySelectorAll('[data-baris]').forEach((li) => li.classList.toggle('dipilih', Number(li.dataset.baris) === i));
  };
  const kirim = async (p, ulang) => {
    const byte = await buatPdfSert(s, [p]);
    await panggil('kirimSertifikat', { id, rid: p.rid, ulang, data: await keBase64(new Blob([byte])) });
  };
  const tombol = (nama, fn) => document.querySelectorAll(`[data-${nama}]`).forEach((b) => (b.onclick = () => jalankan(b, () => fn(Number(b.dataset[nama])))));
  tombol('lihat', async (i) => { await lihat(i); sek.scrollIntoView({ behavior: 'smooth' }); });
  tombol('unduh', async (i) => unduh(await buatPdfSert(s, [orang[i]]), namaFileSert(s, orang[i])));
  tombol('kirim', async (i) => {
    const p = orang[i];
    if (!(await tanya(`${p.terkirim ? 'Kirim ulang' : 'Kirim'} sertifikat ${p.nama} ke ${p.email}?`))) return;
    await kirim(p, !!p.terkirim); await segar('Email terkirim ke ' + p.email);
  });
  klik('unduhSemua', async () => unduh(await buatPdfSert(s, orang), orang.length > 1 ? `Sertifikat ${aman(s.kegiatan)}.pdf` : namaFileSert(s, orang[0])));
  /* Dikirim satu per satu; bila berhenti di tengah, yang sudah terkirim tetap tercatat dan tidak dikirim dua kali */
  klik('kirimSemua', async () => {
    if (!(await tanya(`Kirim sertifikat ke ${antre.length} alamat email? Biarkan halaman ini terbuka sampai selesai.`))) return;
    let n = 0, galat = '';
    for (const p of antre) {
      $('#kemajuan').textContent = `Mengirim ${n + 1} dari ${antre.length}: ${p.email}`;
      try { await kirim(p, false); n++; } catch (e) { galat = e.message; break; }
    }
    await segar(galat ? `${n} email terkirim, lalu berhenti: ${galat}` : `${n} email terkirim`, !!galat);
  });
  try { await lihat(pilih || 0); }
  catch (e) {
    pesan(e.message, true);
    ['paraf', 'setuju'].forEach((n) => { if ($('#' + n)) $('#' + n).remove(); });
    sek.innerHTML = `<p class="catatan">${esc(e.message)}</p>`;
  }
}
const waktuSingkat = (t) => new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/* ---------- Formulir ---------- */
function halEditorSert(s) {
  const d = s || { bahasa: 'id', judul: JUDUL_SERT.id[0], kegiatan: '', peran: '', isi: '' };
  const kunci = 'uge_sert_' + saya.id + '_' + (d.id || 'baru');
  let orang = daftarPenerima(s).map((p) => ({ rid: p.rid, nama: p.nama, email: p.email, nomor: p.nomor }));
  let banyak = orang.length > 1;
  if (!orang.length) orang = [{ nama: '', email: '' }];
  const isian = (n, l, ph, maks) => `<label>${l}<input name="${n}" value="${esc(d[n])}" placeholder="${ph}" maxlength="${maks}"></label>`;
  layar.innerHTML = `<form id="f" novalidate><div class="kartu"><h2>${s ? 'Ubah sertifikat' : 'Sertifikat baru'}</h2>${d.status === 'REVISI' ? `<p class="catatan">${esc(d.catatan)}</p>` : ''}
    <p class="redup">Nomor diambil dari urutan nomor surat, satu nomor per penerima, ditetapkan saat diteruskan. Nomor berikutnya: ${esc(data.nomorBerikut)}</p>
    <label>1. Bahasa<select name="bahasa"><option value="id">Bahasa Indonesia</option><option value="en">English</option></select></label>
    <b class="judulPilih">2. Jumlah sertifikat</b>
    <div class="pilihJumlah" role="radiogroup" aria-label="Jumlah sertifikat">
      <label><input type="radio" name="mode" value="satu"> Buat 1 sertifikat</label>
      <label><input type="radio" name="mode" value="banyak"> Buat banyak sertifikat</label></div>
    <label id="wadahJumlah">Berapa sertifikat? (2–${MAKS_PENERIMA})<input id="jumlah" type="number" min="2" max="${MAKS_PENERIMA}" inputmode="numeric"></label></div>
    <div class="kartu"><h3>3. Penerima</h3><p class="redup">Email boleh dikosongkan. Tanpa email, sertifikatnya hanya bisa diunduh.</p>
    <details id="tempelan"><summary>Tempel sekaligus dari Excel</summary><label>Satu orang per baris: nama, lalu email di kolom sebelahnya<textarea id="tempel" rows="5"></textarea></label><button type="button" id="pakaiTempel">Masukkan ke kolom</button></details>
    <div id="kolomOrang"></div></div>
    <div class="kartu"><h3>4. Isi sertifikat</h3>
    <label>Judul sertifikat<input name="judul" value="${esc(d.judul)}" list="pilihanJudul" maxlength="60"><datalist id="pilihanJudul"></datalist></label>
    ${isian('peran', 'Peran penerima (boleh kosong)', 'Contoh: Peserta, Narasumber, Panitia', 50)}
    <div class="unggah ai"><b>Tulis dengan AI</b><label>Pokok isi sertifikat<textarea id="instruksi" rows="3" placeholder="Contoh: peserta kuliah tamu internasional tentang rantai pasok halal, 30 November 2026, diselenggarakan UGE"></textarea></label>
    <button type="button" id="ai">Buat isi sertifikat</button></div>
    ${isian('kegiatan', 'Nama kegiatan (untuk arsip dan subjek email)', 'Contoh: Kuliah Tamu Internasional Rantai Pasok Halal', 150)}
    <label>Isi sertifikat (dicetak di bawah nama)<textarea name="isi" rows="5" maxlength="600" placeholder="Contoh: atas partisipasinya dalam … yang diselenggarakan oleh UMB Global Engagement pada …">${esc(d.isi)}</textarea></label>
    <p class="redup" id="hitung"></p>
    <div class="aksi"><button type="button" id="kembali">← Kembali</button><button type="button" id="lihat">Pratinjau</button>
    <button type="button" id="simpan" class="utama">Simpan</button></div></div></form>
    <div id="pratinjau" class="pratinjau"></div>`;
  const f = $('#f'), kolom = $('#kolomOrang');
  f.bahasa.value = d.bahasa;
  const bacaOrang = () => kolom.querySelectorAll('.orang').forEach((el, i) => {
    orang[i].nama = el.querySelector('[data-n]').value; orang[i].email = el.querySelector('[data-e]').value;
  });
  /* Baris yang disembunyikan saat jumlah dikurangi tetap diingat selama formulir terbuka */
  let simpananSisa = [];
  const aturJumlah = (n) => {
    n = Math.max(1, Math.min(MAKS_PENERIMA, n));
    while (orang.length < n) orang.push(simpananSisa.shift() || { nama: '', email: '' });
    if (orang.length > n) simpananSisa = orang.splice(n).concat(simpananSisa);
  };
  const gambarOrang = () => {
    f.mode.value = banyak ? 'banyak' : 'satu';
    $('#wadahJumlah').hidden = !banyak; $('#tempelan').hidden = !banyak;
    if (banyak) $('#jumlah').value = orang.length;
    kolom.innerHTML = orang.map((p, i) => `<fieldset class="orang"><legend>${banyak ? `Penerima ${i + 1}` : 'Nama penerima'}${p.nomor ? ` · ${esc(p.nomor)}` : ''}</legend><div class="grid">
      <label>Nama lengkap<input data-n value="${esc(p.nama)}" maxlength="80" autocomplete="off"></label>
      <label>Email (opsional)<input data-e type="email" value="${esc(p.email)}" maxlength="100" autocomplete="off"></label></div></fieldset>`).join('');
  };
  const isiJudul = () => { $('#pilihanJudul').innerHTML = JUDUL_SERT[f.bahasa.value].map((j) => `<option value="${j}">`).join(''); };
  const hitung = () => { $('#hitung').textContent = `${f.isi.value.length}/600 karakter. Cukup satu atau dua kalimat; nama dan nomor sudah dicetak terpisah.`; };
  const ambil = () => {
    bacaOrang();
    return { bahasa: f.bahasa.value, judul: f.judul.value, kegiatan: f.kegiatan.value, peran: f.peran.value, isi: f.isi.value, penerima: orang.map((p) => ({ rid: p.rid, nama: p.nama, email: p.email })) };
  };
  /* Cadangan lokal agar daftar nama yang panjang tidak hilang bila koneksi putus */
  const cadangkan = () => simpanLokal.set(kunci, JSON.stringify({ dasar: d.diubah || '', isi: ambil(), banyak }));
  const cadangan = simpanLokal.get(kunci);
  if (cadangan) try {
    const c = JSON.parse(cadangan);
    if (c.dasar === (d.diubah || '')) {
      ['bahasa', 'judul', 'kegiatan', 'peran', 'isi'].forEach((k) => (f.elements[k].value = c.isi[k]));
      orang = c.isi.penerima.map((p) => Object.assign({ nomor: (orang.find((o) => o.rid && o.rid === p.rid) || {}).nomor }, p)); banyak = c.banyak;
      pesan('Ketikan yang belum disimpan dipulihkan');
    }
  } catch (e) { /* abaikan */ }
  gambarOrang(); isiJudul(); hitung();
  f.onsubmit = (e) => e.preventDefault();
  f.addEventListener('input', (e) => { if (e.target.id !== 'jumlah' && e.target.name !== 'mode') cadangkan(); hitung(); });
  f.querySelectorAll('[name=mode]').forEach((r) => (r.onchange = () => {
    bacaOrang(); banyak = r.value === 'banyak'; aturJumlah(banyak ? Math.max(2, orang.length) : 1); gambarOrang(); cadangkan();
  }));
  $('#jumlah').onchange = (e) => { bacaOrang(); aturJumlah(Math.max(2, Math.floor(Number(e.target.value)) || 2)); gambarOrang(); cadangkan(); };
  $('#jumlah').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
  f.bahasa.onchange = () => {
    const lama = JUDUL_SERT[f.bahasa.value === 'en' ? 'id' : 'en'].indexOf(f.judul.value);
    if (lama >= 0 || !f.judul.value.trim()) f.judul.value = JUDUL_SERT[f.bahasa.value][Math.max(0, lama)];
    isiJudul(); cadangkan();
  };
  klik('pakaiTempel', () => {
    const baris = $('#tempel').value.split('\n').map((b) => b.trim()).filter(Boolean).map((b) => {
      const email = (b.match(/[^\s;,<>"]+@[^\s;,<>"]+\.[^\s;,<>"]+/) || [''])[0];
      /* Koma tidak dipakai sebagai pemisah nama karena gelar memakai koma */
      const nama = b.replace(email, '').split(/\t|;/)[0].replace(/[<>"]/g, '').replace(/^\d+[.)]\s+/, '').replace(/[\s,]+$/, '').trim();
      return { nama, email };
    });
    if (!baris.length) return pesan('Tempel dulu daftar namanya', true);
    if (baris.length > MAKS_PENERIMA) return pesan(`Paling banyak ${MAKS_PENERIMA} penerima; yang ditempel ${baris.length} baris`, true);
    bacaOrang();
    /* Nama yang sudah bernomor mempertahankan nomornya */
    const lama = orang.concat(simpananSisa);
    orang = baris.map((b) => Object.assign({}, lama.find((o) => o.rid && o.nama.trim().toLowerCase() === b.nama.toLowerCase()) || {}, b));
    simpananSisa = []; banyak = true; if (orang.length < 2) aturJumlah(2);
    gambarOrang(); cadangkan(); $('#tempel').value = ''; pesan(`${baris.length} penerima dimasukkan. Periksa nama dan emailnya.`);
  });
  const periksa = () => {
    const o = ambil();
    const kosong = o.penerima.findIndex((p) => !p.nama.trim());
    if (kosong >= 0) { kolom.querySelectorAll('[data-n]')[kosong].focus(); throw new Error(banyak ? `Nama penerima ${kosong + 1} belum diisi` : 'Nama penerima belum diisi'); }
    const salah = o.penerima.findIndex((p) => p.email.trim() && !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(p.email.trim()));
    if (salah >= 0) { kolom.querySelectorAll('[data-e]')[salah].focus(); throw new Error('Alamat email tidak valid: ' + o.penerima[salah].email); }
    return o;
  };
  klik('kembali', gambarDaftar);
  klik('ai', async () => {
    if (f.isi.value.trim() && !(await tanya('Ganti isi sertifikat yang sudah ada dengan hasil AI?'))) return;
    const r = await panggil('generateSertifikat', { bahasa: f.bahasa.value, judul: f.judul.value, peran: f.peran.value, instruksi: $('#instruksi').value });
    f.isi.value = r.isi; if (!f.kegiatan.value.trim()) f.kegiatan.value = r.kegiatan; hitung(); cadangkan();
    pesan('Draf AI dibuat. Periksa fakta, nama, dan tanggal sebelum diteruskan.');
  });
  klik('lihat', async () => {
    const o = ambil(), pertama = orang[0];
    const sementara = Object.assign({ status: 'DRAF', pembuatNama: saya.nama, pembuatRole: saya.role }, s, o);
    await tampilPdf($('#pratinjau'), await buatPdfSert(sementara, [{ nama: pertama.nama || 'Nama Penerima', nomor: pertama.nomor }]));
    $('#pratinjau').scrollIntoView({ behavior: 'smooth' });
  });
  klik('simpan', async () => {
    const o = periksa();
    if (!o.kegiatan.trim() || !o.isi.trim() || !o.judul.trim()) throw new Error('Judul, nama kegiatan, dan isi sertifikat wajib diisi');
    /* Nama paling panjang dipakai untuk memastikan isi muat sebelum disimpan */
    await buatPdfSert(Object.assign({ status: 'DRAF', pembuatRole: saya.role }, s, o), [o.penerima[0]]);
    const r = await panggil('simpanSertifikat', { sertifikat: Object.assign(o, { id: d.id }) });
    simpanLokal.set(kunci, null); pesan('Sertifikat disimpan');
    data = await panggil('daftar'); await halSert(r.id);
  });
}

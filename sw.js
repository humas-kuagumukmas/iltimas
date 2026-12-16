/* PORTAL KUA WULUHAN - penyimpanan rekap pernikahan (hanya angka).
   Tab "Rekap" dan "Riwayat" dibuat otomatis. Tab "Data" (opsional) tempat menempel data mentah, tetap privat.
   Kata sandi admin: Project Settings > Script properties > tambah ADMIN_PIN = kata sandi Anda. */
const T_REKAP = "Rekap", T_RIWAYAT = "Riwayat", T_DATA = "Data", T_PENG = "Pengaturan";
const KUNCI_PENG = ["pengumuman", "kontak", "zakat", "pegawai", "bimbingan", "hijriyah"];
function tab_(n){ const ss = SpreadsheetApp.getActive(); return ss.getSheetByName(n) || ss.insertSheet(n); }
function json_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function semua_(){ const o = {}; tab_(T_REKAP).getDataRange().getValues().slice(1).forEach(r => { if (r[0]) o[r[0]] = JSON.parse(r[1]); }); return o; }
function simpan_(bulan, rekap){
  const s = tab_(T_REKAP); s.getRange("A:A").setNumberFormat("@");
  if (s.getLastRow() < 1) s.appendRow(["bulan","json","diperbarui"]);
  const v = s.getDataRange().getValues(), now = new Date(), js = JSON.stringify(rekap);
  for (let i = 1; i < v.length; i++) if (v[i][0] === bulan) {
    tab_(T_RIWAYAT).appendRow([now, bulan, v[i][1]]); s.getRange(i+1, 2, 1, 2).setValues([[js, now]]); return; }
  s.appendRow([bulan, js, now]);
}
/* Hapus rekap satu bulan. Salinan terakhirnya disimpan di tab "Riwayat" (kolom ke-4 = "dihapus"). */
function hapus_(bulan){
  const l = LockService.getScriptLock(); l.waitLock(10000);
  try {
    const s = tab_(T_REKAP), v = s.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) if (v[i][0] === bulan) {
      tab_(T_RIWAYAT).appendRow([new Date(), bulan, v[i][1], "dihapus"]); s.deleteRow(i+1); return true; }
    return false;
  } finally { l.releaseLock(); }
}
function validasi_(r){
  const n = x => typeof x === "number" && isFinite(x) && x >= 0 && x <= 100000;
  if (!r || !n(r.kantor) || !n(r.luar)) throw new Error("Data tidak valid");
  ["desa","usia","status","pendidikan"].forEach(k => { const m = r[k];
    if (!m || typeof m !== "object" || Object.keys(m).length > 40) throw new Error("Data tidak valid: " + k);
    Object.keys(m).forEach(t => { const v = m[t];
      if (t.length > 40 || !(n(v) || (Array.isArray(v) && v.length === 2 && n(v[0]) && n(v[1])))) throw new Error("Data tidak valid: " + k); }); });
}

/* Pengaturan isi (pengumuman, kontak & jam, harga emas/perak, pegawai): tab "Pengaturan" berisi kolom kunci | json | diperbarui */
function pengaturan_(){ const o = {}; tab_(T_PENG).getDataRange().getValues().forEach(r => { if (KUNCI_PENG.indexOf(r[0]) >= 0 && r[1]) { try { o[r[0]] = {nilai: JSON.parse(r[1]), cap: r[2] instanceof Date ? r[2].getTime() : Number(r[2]) || 0}; } catch (e) {} } });
  /* Sesi bimbingan otomatis dihapus (beserta nama pesertanya) begitu tanggalnya lewat, mulai pukul 00.00 WIB hari berikutnya. */
  const bm = o.bimbingan;
  if (bm && Array.isArray(bm.nilai)) { const hari = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd"), sisa = bm.nilai.filter(x => x && x.tanggal >= hari);
    if (sisa.length !== bm.nilai.length) { try { bm.cap = simpanPeng_("bimbingan", sisa); bm.nilai = sisa; } catch (e) { bm.nilai = sisa; } } }
  return o; }
function simpanPeng_(kunci, nilai){
  if (KUNCI_PENG.indexOf(kunci) < 0) throw new Error("Kunci tidak dikenal.");
  const js = JSON.stringify(nilai);
  if (js === undefined || js.length > 45000) throw new Error("Data terlalu besar.");
  const l = LockService.getScriptLock(); l.waitLock(10000);
  try { const s = tab_(T_PENG), v = s.getDataRange().getValues(), now = Date.now();
    for (let i = 0; i < v.length; i++) if (v[i][0] === kunci) { s.getRange(i+1, 2, 1, 2).setValues([[js, now]]); return now; }
    s.appendRow([kunci, js, now]); return now;
  } finally { l.releaseLock(); }
}
function teks_(x, maks){ if (x === undefined || x === null) return ""; if (typeof x !== "string" && typeof x !== "number") throw new Error("Data tidak valid."); x = String(x); if (x.length > maks) throw new Error("Teks terlalu panjang."); return x; }
function url_(x){ x = teks_(x, 500).trim(); if (x && !/^https?:\/\//i.test(x)) throw new Error("Alamat tautan harus diawali http:// atau https://"); return x; }
function jam_(x){ x = teks_(x, 5); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x)) throw new Error("Format jam harus JJ:MM."); return x; }
function tgl_(x){ x = teks_(x, 10); if (x && !/^\d{4}-\d{2}-\d{2}$/.test(x)) throw new Error("Format tanggal tidak valid."); return x; }
function bersih_(kunci, n){
  if (!n || typeof n !== "object") throw new Error("Data tidak valid.");
  if (kunci === "pengumuman") return {aktif: n.aktif === true, teks: teks_(n.teks, 600).trim(), url: url_(n.url), mulai: tgl_(n.mulai), selesai: tgl_(n.selesai)};
  /* Koreksi awal bulan Hijriyah per bulan: {"1448-7": 1, ...} = awal bulan (tahun H - nomor bulan) mundur/maju sekian hari dari hitungan otomatis */
  if (kunci === "hijriyah") {
    if (Array.isArray(n)) throw new Error("Data tidak valid.");
    const ks = Object.keys(n); if (ks.length > 80) throw new Error("Terlalu banyak koreksi bulan.");
    const o = {};
    ks.forEach(k => { if (!/^1[3-6]\d\d-([1-9]|1[0-2])$/.test(k)) throw new Error("Bulan Hijriyah tidak valid."); const v = Number(n[k]); if (!isFinite(v) || Math.round(v) !== v || v < -2 || v > 2) throw new Error("Koreksi harus antara -2 dan +2 hari."); o[k] = v; });
    return o;
  }
  if (kunci === "zakat") { const a = Number(n.emas) || 0, p = Number(n.perak) || 0; if (a < 0 || p < 0 || a > 1e9 || p > 1e9) throw new Error("Harga tidak valid."); return {emas: Math.round(a), perak: Math.round(p)}; }
  if (kunci === "bimbingan") {
    if (!Array.isArray(n) || n.length > 60) throw new Error("Jadwal bimbingan tidak valid.");
    return n.map(x => { if (!x || !Array.isArray(x.peserta) || x.peserta.length > 150) throw new Error("Daftar peserta tidak valid.");
      const tg = tgl_(x.tanggal); if (!tg) throw new Error("Tanggal sesi wajib diisi.");
      return {tanggal: tg, mulai: jam_(x.mulai), selesai: x.selesai ? jam_(x.selesai) : "", tempat: teks_(x.tempat, 100).trim(), fasilitator: teks_(x.fasilitator, 300).trim(), peserta: x.peserta.map(p => { if (!p || typeof p !== "object") throw new Error("Data peserta tidak valid."); return {s: teks_(p.s, 120).trim(), i: teks_(p.i, 120).trim(), t: tgl_(p.t), as: teks_(p.as, 250).trim(), ai: teks_(p.ai, 250).trim()}; }).filter(p => p.s)}; });
  }
  if (kunci === "pegawai") {
    if (!Array.isArray(n) || n.length > 30) throw new Error("Data pegawai tidak valid.");
    let total = 0;
    return n.map(g => { if (!g || !Array.isArray(g.orang)) throw new Error("Data pegawai tidak valid."); total += g.orang.length; if (total > 150) throw new Error("Terlalu banyak pegawai.");
      return {jabatan: teks_(g.jabatan, 100).trim(), orang: g.orang.map(o => ({nama: teks_(o.nama, 150).trim(), nip: teks_(o.nip, 30).trim(), pangkat: teks_(o.pangkat, 80).trim(), p: o.p === true})).filter(o => o.nama)}; }).filter(g => g.jabatan && g.orang.length);
  }
  if (kunci === "kontak") {
    const nar = x => { x = x || {}; return {petugas: teks_(x.petugas, 150).trim(), tampil: teks_(x.tampil, 30).trim(), wa: teks_(x.wa, 20).replace(/\D/g, "")}; };
    if (!Array.isArray(n.jam) || n.jam.length < 1 || n.jam.length > 7) throw new Error("Jam layanan tidak valid.");
    const o = {wa: teks_(n.wa, 20).replace(/\D/g, ""), alamat: teks_(n.alamat, 300).trim(), maps: url_(n.maps), pesanWA: teks_(n.pesanWA, 300).trim(),
      sosmed: (Array.isArray(n.sosmed) ? n.sosmed : []).slice(0, 8).map(x => ({nama: teks_(x.nama, 30).trim(), url: url_(x.url)})).filter(x => x.nama && x.url),
      jam: n.jam.map(j => ({label: teks_(j.label, 40).trim(), hari: (Array.isArray(j.hari) ? j.hari : []).map(Number).filter(h => h >= 0 && h <= 6), buka: jam_(j.buka), tutup: jam_(j.tutup)})),
      istirahat: n.istirahat ? {mulai: jam_(n.istirahat.mulai), selesai: jam_(n.istirahat.selesai)} : null,
      haji: nar(n.haji), wakaf: nar(n.wakaf), bimbingan: nar(n.bimbingan), halal: nar(n.halal)};
    if (!o.wa) throw new Error("Nomor WhatsApp wajib diisi.");
    return o;
  }
}
/* Statistik pemakaian (anonim, tanpa data pribadi): tab "Statistik" berisi tanggal | json hitungan.
   Satu baris per hari (WIB); baris yang lebih tua dari 400 hari dihapus otomatis. */
const T_STAT = "Statistik", HARI_STAT = 400;
function hariWib_(d){ return Utilities.formatDate(d || new Date(), "Asia/Jakarta", "yyyy-MM-dd"); }
function tglSel_(v){ return v instanceof Date ? hariWib_(v) : String(v || ""); }
function catat_(data){
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Data tidak valid.");
  const bersih = {}; let n = 0;
  Object.keys(data).forEach(k => {
    const v = Math.floor(Number(data[k]));
    if (!(k === "buka" || k === "unik" || /^[latk]:[^\u0000-\u001f<>]{1,80}$/.test(k)) || !(v >= 1) || ++n > 60) return;
    bersih[k] = Math.min(v, 500);
  });
  if (!n) return;
  const l = LockService.getScriptLock(); if (!l.tryLock(5000)) throw new Error("Sibuk.");
  try { const s = tab_(T_STAT), hari = hariWib_(), last = s.getLastRow();
    let row = 0, cur = {};
    if (last >= 1 && tglSel_(s.getRange(last, 1).getValue()) === hari) { row = last; try { cur = JSON.parse(s.getRange(last, 2).getValue()) || {}; } catch (e) { cur = {}; } }
    Object.keys(bersih).forEach(k => { if (Object.prototype.hasOwnProperty.call(cur, k)) cur[k] += bersih[k]; else if (Object.keys(cur).length < 200) cur[k] = bersih[k]; });
    const js = JSON.stringify(cur);
    if (row) s.getRange(row, 2).setValue(js);
    else { const r = last + 1; s.getRange(r, 1).setNumberFormat("@").setValue(hari); s.getRange(r, 2).setValue(js);
      const batas = hariWib_(new Date(Date.now() - HARI_STAT * 864e5)), a = s.getRange(1, 1, r, 1).getValues(); let k = 0;
      while (k < a.length - 1 && tglSel_(a[k][0]) < batas) k++;
      if (k > 0) s.deleteRows(1, k); }
  } finally { l.releaseLock(); }
}
function statistik_(hari){
  hari = Math.max(1, Math.min(HARI_STAT, Math.floor(Number(hari)) || 30));
  const s = tab_(T_STAT), last = s.getLastRow(); if (last < 1) return [];
  const dari = Math.max(1, last - hari + 1), v = s.getRange(dari, 1, last - dari + 1, 2).getValues(), batas = hariWib_(new Date(Date.now() - (hari - 1) * 864e5)), o = [];
  v.forEach(r => { const t = tglSel_(r[0]); if (/^\d{4}-\d{2}-\d{2}$/.test(t) && t >= batas) { try { o.push({t: t, d: JSON.parse(r[1]) || {}}); } catch (e) {} } });
  return o;
}
function doGet(){ return json_({ok:true, rekap:semua_()}); }
/* Sesi admin: login memberi token acak; yang disimpan di HP hanya token (di server hanya hash-nya).
   Token berlaku 30 hari sejak terakhir dipakai, berhenti berlaku bila ADMIN_PIN diganti atau admin menekan Keluar. */
const HARI_SESI = 30;
function sha_(t){ return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t).map(b => ("0" + (b & 255).toString(16)).slice(-2)).join(""); }
function pin_(){ return PropertiesService.getScriptProperties().getProperty("ADMIN_PIN"); }
function sesi_(fn){ const l = LockService.getScriptLock(); l.waitLock(10000);
  try { const P = PropertiesService.getScriptProperties(), t = JSON.parse(P.getProperty("SESI") || "{}"), now = Date.now(), ph = sha_(pin_() || "");
    Object.keys(t).forEach(k => { if (t[k].e < now || t[k].p !== ph) delete t[k]; });
    const r = fn(t, now, ph); P.setProperty("SESI", JSON.stringify(t)); return r; } finally { l.releaseLock(); } }
function tokenOk_(token){ return sesi_((t, now) => { const h = sha_(String(token || "")); if (!t[h]) return false; t[h].e = now + HARI_SESI * 864e5; return true; }); }
function doPost(e){
  try {
    const b = JSON.parse(e.postData.contents), c = CacheService.getScriptCache();
    if (b.aksi === "masuk") {
      if (Number(c.get("gagal")||0) >= 5) return json_({ok:false, pesan:"Terlalu banyak percobaan salah. Coba lagi 15 menit lagi."});
      if (!pin_()) return json_({ok:false, pesan:"ADMIN_PIN belum diatur di Apps Script."});
      if (b.pin !== pin_()) { c.put("gagal", String(Number(c.get("gagal")||0)+1), 900); return json_({ok:false, pesan:"Kata sandi salah."}); }
      c.remove("gagal");
      const token = Utilities.getUuid() + Utilities.getUuid();
      sesi_((t, now, ph) => { t[sha_(token)] = {e: now + HARI_SESI * 864e5, p: ph};
        const ks = Object.keys(t).sort((x, y) => t[x].e - t[y].e); while (ks.length > 20) delete t[ks.shift()]; });
      return json_({ok:true, token:token});
    }
    /* publik: daftar layanan yang disembunyikan admin (tanpa token) */
    if (b.aksi === "tampilan") { const P = PropertiesService.getScriptProperties(), sb = P.getProperty("SEMBUNYI"); return json_({ok:true, sembunyi: sb ? JSON.parse(sb) : [], gaya: P.getProperty("GAYA_STAT") || "a"}); }
    if (b.aksi === "pengaturan") return json_({ok:true, peng: pengaturan_()});
    /* publik: pencatatan pemakaian anonim (hanya angka hitungan, tanpa identitas) */
    if (b.aksi === "catat") { catat_(b.data); return json_({ok:true}); }
    if (!tokenOk_(b.token)) return json_({ok:false, sesi:false, pesan:"Sesi admin berakhir. Masuk lagi."});
    if (b.aksi === "cek") return json_({ok:true});
    if (b.aksi === "statistik") return json_({ok:true, hariIni: hariWib_(), data: statistik_(b.hari)});
    if (b.aksi === "keluar") { sesi_(t => { delete t[sha_(String(b.token))]; }); return json_({ok:true}); }
    if (b.aksi === "unggah") {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.bulan)) throw new Error("Bulan tidak valid");
      validasi_(b.rekap); simpan_(b.bulan, b.rekap); return json_({ok:true});
    }
    if (b.aksi === "hapus") {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.bulan)) throw new Error("Bulan tidak valid");
      if (!hapus_(b.bulan)) throw new Error("Rekap bulan itu tidak ditemukan.");
      return json_({ok:true});
    }
    if (b.aksi === "simpanTampilan") {
      if (!Array.isArray(b.sembunyi) || b.sembunyi.length > 300) throw new Error("Data tidak valid.");
      const js = JSON.stringify(b.sembunyi.map(String).filter(x => x.length > 0 && x.length <= 200));
      if (js.length > 8000) throw new Error("Terlalu banyak item yang disembunyikan.");
      const P = PropertiesService.getScriptProperties(); P.setProperty("SEMBUNYI", js);
      if (b.gaya === "a" || b.gaya === "d") P.setProperty("GAYA_STAT", b.gaya); /* gaya tampilan statistik: a = Zamrud Terang, d = Dasbor Bento */
      return json_({ok:true});
    }
    if (b.aksi === "simpanPengaturan") { const cap = simpanPeng_(String(b.kunci), bersih_(String(b.kunci), b.nilai)); return json_({ok:true, cap}); }
    throw new Error("Aksi tidak dikenal");
  } catch (err) { return json_({ok:false, pesan:String(err.message || err)}); }
}
/* Jalur kedua: tempel data mentah ke tab "Data" (baris 1 = judul kolom), lalu menu Portal KUA > Hitung dari tab Data. */
function onOpen(){ SpreadsheetApp.getUi().createMenu("Portal KUA").addItem("Hitung dari tab Data", "hitungDariTab").addToUi(); }
function hitungDariTab(){
  const v = tab_(T_DATA).getDataRange().getValues(), h = v[0];
  const rows = v.slice(1).map(r => { const o = {}; h.forEach((k,i) => { const x = r[i]; o[k] = x instanceof Date ? Utilities.formatDate(x, "Asia/Jakarta", "dd-MM-yyyy") : x; }); return o; });
  const hasil = hitungRekap(rows), ui = SpreadsheetApp.getUi(), bulan = bulanDari(rows);
  const t = ui.prompt("Bulan rekap (YYYY-MM)", hasil.jumlah + " pernikahan terdeteksi (tanpa isbat). Bulan:", ui.ButtonSet.OK_CANCEL);
  if (t.getSelectedButton() !== ui.Button.OK) return;
  const b = t.getResponseText().trim() || bulan;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b)) { ui.alert("Format bulan harus YYYY-MM"); return; }
  simpan_(b, hasil.rekap); ui.alert("Rekap " + b + " tersimpan: " + hasil.jumlah + " pernikahan.");
}

/*HITUNG-AWAL*/
const DESA_WULUHAN = [["AMPEL","Ampel"],["DUKUHDEMPOK","Dukuhdempok"],["DUKUH DEMPOK","Dukuhdempok"],["GLUNDENGAN","Glundengan"],["KESILIR","Kesilir"],["LOJEJER","Lojejer"],["TAMANSARI","Tamansari"],["TANJUNGREJO","Tanjungrejo"],["TANJUNG REJO","Tanjungrejo"],["TANJUNGRREJO","Tanjungrejo"]];
function desaDari(a){ a = String(a||"").toUpperCase(); if (a.indexOf("WULUHAN") < 0) return undefined;
  let d = "", p = -1; DESA_WULUHAN.forEach(([k,v]) => { const i = a.lastIndexOf(k); if (i > p) { p = i; d = v; } }); return d; }
function judul(s){ return String(s||"").toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).trim() || "Lainnya"; }
function pend(s){ s = String(s||"").toUpperCase();
  if (/SLTP/.test(s)) return "SMP"; if (/SLTA/.test(s)) return "SMA";
  if (/DIPLOMA IV|STRATA I\b/.test(s)) return "D4/S1"; if (/DIPLOMA III|AKADEMI/.test(s)) return "D3";
  if (/DIPLOMA I|DIPLOMA II/.test(s)) return "D1/D2"; if (/STRATA II|STRATA III/.test(s)) return "S2/S3";
  if (/SD|SEKOLAH/.test(s)) return "SD ke bawah"; return "Lainnya"; }
function bulanDari(rows){ const c = {}; rows.forEach(x => { const m = String(x["Tanggal Nikah"]).match(/(\d{2})[-\/](\d{2})[-\/](\d{4})/);
  if (m && !String(x["Tanggal Isbat"]).trim()) { const k = m[3]+"-"+m[2]; c[k] = (c[k]||0)+1; } });
  return Object.keys(c).sort((a,b) => c[b]-c[a])[0] || ""; }
/* Aturan: isbat tidak dihitung; akad di KUA bila Tempat Nikah memuat "PAHLAWAN" (Jl. Pahlawan 85);
   desa = desa istri bila istri dari Wuluhan, lalu desa suami, lalu lokasi akad. */
function hitungRekap(rows){
  const r = rows.filter(x => String(x["Nama Suami"]||"").trim() && !String(x["Tanggal Isbat"]||"").trim());
  const o = {kantor:0, luar:0, desa:{},
    usia:{"Di bawah 19":[0,0],"19–21":[0,0],"22–35":[0,0],"Di atas 35":[0,0]},
    status:{"Belum Kawin":[0,0],"Cerai Hidup":[0,0],"Cerai Mati":[0,0]},
    pendidikan:{"SD ke bawah":[0,0],"SMP":[0,0],"SMA":[0,0],"D4/S1":[0,0]}};
  const tambah = (m,k,i) => { (m[k] = m[k] || [0,0])[i]++; };
  r.forEach(x => {
    if (String(x["Tempat Nikah"]||"").toUpperCase().indexOf("PAHLAWAN") >= 0) o.kantor++; else o.luar++;
    const di = desaDari(x["Alamat Istri"]), ds = desaDari(x["Alamat Suami"]), dt = desaDari(x["Tempat Nikah"]);
    const d = (di !== undefined ? di : ds !== undefined ? ds : dt) || "Lainnya"; o.desa[d] = (o.desa[d]||0)+1;
    [["Suami",0],["Istri",1]].forEach(([p,i]) => { const u = Number(x["Usia "+p]);
      tambah(o.usia, u<19 ? "Di bawah 19" : u<=21 ? "19–21" : u<=35 ? "22–35" : "Di atas 35", i);
      tambah(o.status, judul(x["Status "+p]), i); tambah(o.pendidikan, pend(x["Pendidikan "+p]), i); });
  });
  return {rekap:o, jumlah:r.length};
}
/*HITUNG-AKHIR*/

const ILTIMAS = {
  SESSION_TTL_SECONDS: 21600,
  MAX_BODY_CHARS: 180000,
  MAX_PHOTO_BYTES: 120000,
  MAX_CELL_CHARS: 45000,
  MAX_USAGE_KEYS: 100,
  REKAP_SHEET: "Rekap",
  SETTINGS_SHEET: "Pengaturan",
  DISPLAY_SHEET: "Tampilan",
  USAGE_SHEET: "Pemakaian",
  PHOTO_FOLDER_PROPERTY: "PHOTO_FOLDER_ID",
  SETTINGS_KEYS: ["pengumuman", "kontak", "periode", "zakat", "bimbingan", "pegawai", "hijriyah", "kartu"]
};

function setupIltimas() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Buka Apps Script dari Spreadsheet ILTIMAS Gumukmas, lalu jalankan setupIltimas.");
  console.log("Menautkan Spreadsheet ILTIMAS.");
  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", ss.getId());
  [
    [ILTIMAS.REKAP_SHEET, ["bulan", "data"]],
    [ILTIMAS.SETTINGS_SHEET, ["kunci", "data", "cap"]],
    [ILTIMAS.DISPLAY_SHEET, ["data", "cap"]],
    [ILTIMAS.USAGE_SHEET, ["tanggal", "data"]]
  ].forEach(function(sheet) {
    ensureSheet_(ss, sheet[0], sheet[1]);
    console.log("Tab siap: " + sheet[0]);
  });
  console.log("Struktur ILTIMAS siap. Selanjutnya jalankan setAdminPassword untuk menetapkan kata sandi admin.");
}

function setAdminPassword() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    "Kata sandi Admin ILTIMAS",
    "Masukkan kata sandi unik minimal 16 karakter. Jangan gunakan kata sandi akun Google.",
    ui.ButtonSet.OK_CANCEL
  );
  if (response.getSelectedButton() !== ui.Button.OK) return;
  const password = response.getResponseText();
  if (password.length < 16 || password.length > 256) {
    ui.alert("Kata sandi harus berisi 16–256 karakter.");
    return;
  }
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    ADMIN_PASSWORD_SALT: salt,
    ADMIN_PASSWORD_HASH: passwordHash_(password, salt)
  });
  console.log("Kata sandi Admin ILTIMAS berhasil disimpan sebagai hash di Script Properties.");
}

function setupFotoPegawai() {
  const props = PropertiesService.getScriptProperties();
  const existingId = props.getProperty(ILTIMAS.PHOTO_FOLDER_PROPERTY);
  if (existingId) {
    DriveApp.getFolderById(existingId);
    console.log("Folder foto pegawai ILTIMAS sudah disiapkan.");
    return;
  }
  const folder = DriveApp.createFolder("Foto Pegawai ILTIMAS Gumukmas");
  folder.setSharing(DriveApp.Access.ANYONE, DriveApp.Permission.VIEW);
  props.setProperty(ILTIMAS.PHOTO_FOLDER_PROPERTY, folder.getId());
  console.log("Folder foto pegawai ILTIMAS siap.");
}

function doGet() {
  try {
    return jsonOutput_({ok: true, rekap: readRekap_()});
  } catch (error) {
    return jsonOutput_({ok: false, pesan: error.message || "Backend belum siap."});
  }
}

function doPost(event) {
  try {
    const raw = event && event.postData && event.postData.contents || "";
    if (!raw || raw.length > ILTIMAS.MAX_BODY_CHARS) return jsonOutput_({ok: false, pesan: "Permintaan kosong atau terlalu besar."});
    const request = JSON.parse(raw);
    if (!request || typeof request !== "object" || Array.isArray(request)) return jsonOutput_({ok: false, pesan: "Format permintaan tidak valid."});
    return jsonOutput_(dispatch_(request));
  } catch (error) {
    return jsonOutput_({ok: false, pesan: error.message || "Permintaan gagal diproses."});
  }
}

function dispatch_(request) {
  switch (request.aksi) {
    case "masuk": return login_(request.pin);
    case "cek": return {ok: validSession_(request.token)};
    case "keluar": CacheService.getScriptCache().remove(sessionKey_(request.token)); return {ok: true};
    case "pengaturan": return {ok: true, peng: readSettings_()};
    case "tampilan": return readDisplay_();
    case "catat": return recordUsage_(request.data);
    case "statistik":
      if (!validSession_(request.token)) return noSession_();
      return readUsageStats_(request.hari);
    case "simpanPengaturan":
      if (!validSession_(request.token)) return noSession_();
      return saveSetting_(request.kunci, request.nilai);
    case "simpanTampilan":
      if (!validSession_(request.token)) return noSession_();
      return saveDisplay_(request.sembunyi, request.gaya);
    case "unggah":
      if (!validSession_(request.token)) return noSession_();
      return saveRekap_(request.bulan, request.rekap);
    case "unggahFotoPegawai":
      if (!validSession_(request.token)) return noSession_();
      return saveEmployeePhoto_(request.nama, request.data);
    case "hapus":
      if (!validSession_(request.token)) return noSession_();
      return deleteRekap_(request.bulan);
    default: return {ok: false, pesan: "Aksi tidak dikenal."};
  }
}

function login_(password) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty("ADMIN_PASSWORD_SALT");
  const expected = props.getProperty("ADMIN_PASSWORD_HASH");
  if (!salt || !expected) return {ok: false, pesan: "Kata sandi Admin belum disiapkan. Jalankan setAdminPassword di Apps Script."};
  if (typeof password !== "string" || password.length > 256 || !constantTimeEqual_(passwordHash_(password, salt), expected)) {
    return {ok: false, pesan: "Kata sandi tidak benar."};
  }
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put(sessionKey_(token), expected, ILTIMAS.SESSION_TTL_SECONDS);
  return {ok: true, token: token};
}

function passwordHash_(password, salt) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ":" + password,
    Utilities.Charset.UTF_8
  );
  return Utilities.base64Encode(bytes);
}

function constantTimeEqual_(a, b) {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function sessionKey_(token) {
  if (typeof token !== "string" || !/^[0-9a-f-]{72}$/i.test(token)) return "iltimas-session-invalid";
  return "iltimas-session-" + token;
}

function validSession_(token) {
  const key = sessionKey_(token);
  if (key === "iltimas-session-invalid") return false;
  const cache = CacheService.getScriptCache();
  const hash = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD_HASH");
  if (!hash || cache.get(key) !== hash) return false;
  cache.put(key, hash, ILTIMAS.SESSION_TTL_SECONDS);
  return true;
}

function noSession_() {
  return {ok: false, sesi: false, pesan: "Sesi admin berakhir. Silakan masuk kembali."};
}

function saveRekap_(month, data) {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !validRekap_(data)) {
    return {ok: false, pesan: "Bulan atau format rekap tidak valid."};
  }
  const encoded = encode_(data);
  if (encoded.length > ILTIMAS.MAX_CELL_CHARS) return {ok: false, pesan: "Data rekap melebihi batas ukuran."};
  withLock_(function() {
    upsertRow_(getSheet_(ILTIMAS.REKAP_SHEET, ["bulan", "data"]), 1, month, [month, encoded]);
  });
  return {ok: true};
}

function validRekap_(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (!isCount_(data.kantor) || !isCount_(data.luar)) return false;
  if (!isCountMap_(data.desa)) return false;
  return ["usia", "status", "pendidikan"].every(function(key) {
    const group = data[key];
    if (!group || typeof group !== "object" || Array.isArray(group)) return false;
    return Object.keys(group).length <= 100 && Object.keys(group).every(function(label) {
      const pair = group[label];
      return Array.isArray(pair) && pair.length === 2 && pair.every(isCount_);
    });
  });
}

function isCount_(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function isCountMap_(value) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length <= 1000 &&
    Object.keys(value).every(function(key) { return key.length <= 100 && isCount_(value[key]); });
}

function readRekap_() {
  return readKeyValueSheet_(ILTIMAS.REKAP_SHEET, ["bulan", "data"]);
}

function deleteRekap_(month) {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return {ok: false, pesan: "Bulan rekap tidak valid."};
  return withLock_(function() {
    const sheet = getSheet_(ILTIMAS.REKAP_SHEET, ["bulan", "data"]);
    const rows = sheet.getDataRange().getValues();
    const matches = [];
    for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === month) matches.push(i + 1);
    if (!matches.length) return {ok: false, pesan: "Rekap bulan tersebut tidak ditemukan."};
    if (rows.filter(function(row, i) { return i > 0 && row[0]; }).length <= 1) return {ok: false, pesan: "Minimal satu bulan rekap harus tersisa."};
    matches.reverse().forEach(function(row) { sheet.deleteRow(row); });
    return {ok: true};
  });
}

function saveSetting_(key, value) {
  if (ILTIMAS.SETTINGS_KEYS.indexOf(key) < 0 || !value || typeof value !== "object") {
    return {ok: false, pesan: "Jenis pengaturan atau nilainya tidak valid."};
  }
  const encoded = encode_(value);
  if (encoded.length > ILTIMAS.MAX_CELL_CHARS) return {ok: false, pesan: "Pengaturan melebihi batas ukuran."};
  const cap = Date.now();
  withLock_(function() {
    upsertRow_(getSheet_(ILTIMAS.SETTINGS_SHEET, ["kunci", "data", "cap"]), 1, key, [key, encoded, cap]);
  });
  return {ok: true, cap: cap};
}

function saveEmployeePhoto_(name, base64) {
  if (typeof name !== "string" || !name.trim() || name.length > 160 ||
      typeof base64 !== "string" || base64.length > Math.ceil(ILTIMAS.MAX_PHOTO_BYTES * 4 / 3) + 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return {ok: false, pesan: "Nama pegawai atau data foto tidak valid."};
  }
  const folderId = PropertiesService.getScriptProperties().getProperty(ILTIMAS.PHOTO_FOLDER_PROPERTY);
  if (!folderId) return {ok: false, pesan: "Penyimpanan foto belum disiapkan. Jalankan setupFotoPegawai di Apps Script."};
  const bytes = Utilities.base64Decode(base64);
  if (!bytes.length || bytes.length > ILTIMAS.MAX_PHOTO_BYTES) {
    return {ok: false, pesan: "Ukuran foto setelah kompresi harus maksimal 120 KB."};
  }

  return withLock_(function() {
    const sheet = getSheet_(ILTIMAS.SETTINGS_SHEET, ["kunci", "data", "cap"]);
    const rows = sheet.getDataRange().getValues();
    let oldPhotos = {};
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === "fotoPegawai" && rows[i][1]) {
        oldPhotos = parseObject_(rows[i][1]);
        break;
      }
    }

    const folder = DriveApp.getFolderById(folderId);
    const file = folder.createFile(Utilities.newBlob(bytes, "image/jpeg", "foto-pegawai.jpg"));
    try {
      file.setSharing(DriveApp.Access.ANYONE, DriveApp.Permission.VIEW);
      const photos = Object.assign({}, oldPhotos);
      const oldId = photos[name] && photos[name].id;
      photos[name] = {id: file.getId(), url: "https://drive.google.com/uc?export=view&id=" + file.getId()};
      const encoded = encode_(photos);
      if (encoded.length > ILTIMAS.MAX_CELL_CHARS) throw new Error("Daftar foto pegawai melebihi batas ukuran.");
      upsertRow_(sheet, 1, "fotoPegawai", ["fotoPegawai", encoded, Date.now()]);
      if (oldId && oldId !== file.getId()) {
        try {
          const previous = DriveApp.getFileById(oldId);
          const parents = previous.getParents();
          let belongsToFolder = false;
          while (parents.hasNext()) if (parents.next().getId() === folderId) belongsToFolder = true;
          if (belongsToFolder) previous.setTrashed(true);
        } catch (error) {
          console.log("Foto lama pegawai tidak dapat dihapus: " + error.message);
          return {ok: true, foto: photos[name], pesan: "Foto baru tersimpan, tetapi foto lama tidak dapat dibersihkan dari Drive."};
        }
      }
      return {ok: true, foto: photos[name]};
    } catch (error) {
      file.setTrashed(true);
      throw error;
    }
  });
}

function readSettings_() {
  const sheet = getSheet_(ILTIMAS.SETTINGS_SHEET, ["kunci", "data", "cap"]);
  const rows = sheet.getDataRange().getValues();
  const settings = {};
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || "");
    if ((ILTIMAS.SETTINGS_KEYS.indexOf(key) < 0 && key !== "fotoPegawai") || !rows[i][1]) continue;
    try {
      settings[key] = {nilai: JSON.parse(rows[i][1]), cap: Number(rows[i][2]) || 0};
    } catch (error) {
      throw new Error("Data pengaturan " + key + " di Spreadsheet tidak dapat dibaca.");
    }
  }
  return settings;
}

function saveDisplay_(hidden, style) {
  if (!Array.isArray(hidden) || hidden.length > 200 ||
      !hidden.every(function(id) { return typeof id === "string" && id.length <= 160; }) ||
      (style !== "a" && style !== "d")) {
    return {ok: false, pesan: "Pengaturan tampilan tidak valid."};
  }
  const cap = Date.now();
  withLock_(function() {
    const sheet = getSheet_(ILTIMAS.DISPLAY_SHEET, ["data", "cap"]);
    const row = [encode_({sembunyi: Array.from(new Set(hidden)), gaya: style}), cap];
    sheet.getRange(2, 1, 1, 2).setValues([row]);
  });
  return {ok: true, cap: cap};
}

function readDisplay_() {
  const sheet = getSheet_(ILTIMAS.DISPLAY_SHEET, ["data", "cap"]);
  if (sheet.getLastRow() < 2) return {ok: true, sembunyi: [], gaya: "a"};
  try {
    const data = JSON.parse(sheet.getRange(2, 1).getValue());
    return {ok: true, sembunyi: data.sembunyi || [], gaya: data.gaya === "d" ? "d" : "a"};
  } catch (error) {
    return {ok: false, pesan: "Pengaturan tampilan di Spreadsheet tidak dapat dibaca."};
  }
}

function recordUsage_(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).length > ILTIMAS.MAX_USAGE_KEYS) {
    return {ok: false, pesan: "Data pemakaian tidak valid."};
  }
  const clean = {};
  Object.keys(data).forEach(function(key) {
    const value = data[key];
    if (!/^(buka|unik|[lakt]:[\w .@/-]{1,78})$/.test(key) || !isCount_(value) || value > 100) return;
    clean[key.slice(0, 82)] = value;
  });
  if (!Object.keys(clean).length) return {ok: true};
  const date = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd");
  withLock_(function() {
    const sheet = getSheet_(ILTIMAS.USAGE_SHEET, ["tanggal", "data"]);
    const rows = sheet.getDataRange().getValues();
    let rowIndex = -1;
    for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === date) { rowIndex = i + 1; break; }
    const day = rowIndex < 0 ? {} : parseObject_(rows[rowIndex - 1][1]);
    Object.keys(clean).forEach(function(key) { day[key] = (Number(day[key]) || 0) + clean[key]; });
    const encoded = encode_(day);
    if (rowIndex < 0) sheet.appendRow([date, encoded]);
    else sheet.getRange(rowIndex, 2).setValue(encoded);
  });
  return {ok: true};
}

function readUsageStats_(days) {
  const range = [7, 30, 90].indexOf(Number(days)) >= 0 ? Number(days) : 30;
  const today = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd");
  const start = new Date(Date.parse(today + "T00:00:00Z") - (range - 1) * 86400000);
  const firstDay = Utilities.formatDate(start, "Asia/Jakarta", "yyyy-MM-dd");
  const rows = readKeyValueRows_(ILTIMAS.USAGE_SHEET, ["tanggal", "data"]);
  const data = rows.filter(function(row) {
    return typeof row[0] === "string" && row[0] >= firstDay && row[0] <= today;
  }).map(function(row) { return {t: row[0], d: parseObject_(row[1])}; });
  return {ok: true, hari: range, hariIni: today, data: data};
}

function readKeyValueSheet_(name, headers) {
  const result = {};
  readKeyValueRows_(name, headers).forEach(function(row) {
    try {
      result[String(row[0])] = JSON.parse(row[1]);
    } catch (error) {
      throw new Error("Data rekap bulan " + String(row[0]) + " di Spreadsheet tidak dapat dibaca.");
    }
  });
  return result;
}

function readKeyValueRows_(name, headers) {
  const sheet = getSheet_(name, headers);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
}

function upsertRow_(sheet, keyColumn, key, values) {
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const keys = sheet.getRange(2, keyColumn, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === key) {
        sheet.getRange(i + 2, 1, 1, values.length).setValues([values]);
        return;
      }
    }
  }
  sheet.appendRow(values);
}

function getSheet_(name, headers) {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("Spreadsheet belum ditautkan. Jalankan setupIltimas dari Apps Script.");
  const ss = SpreadsheetApp.openById(id);
  return ensureSheet_(ss, name, headers);
}

function ensureSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  return sheet;
}

function parseObject_(value) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch (error) {
    throw new Error("Data statistik di Spreadsheet tidak dapat dibaca.");
  }
  throw new Error("Data statistik di Spreadsheet tidak valid.");
}

function encode_(value) {
  return JSON.stringify(value);
}

function withLock_(callback) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error("Server sedang sibuk. Coba lagi sebentar.");
  try { return callback(); } finally { lock.releaseLock(); }
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

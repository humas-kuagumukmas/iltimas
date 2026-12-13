/* Service worker Portal KUA Wuluhan: agar bisa dibuka offline.
   Naikkan VERSI setiap kali file portal diperbarui besar-besaran. */
const VERSI = "kua-v1";
const INTI = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
const FONT = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(INTI)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  const sama = u.origin === location.origin, font = FONT.includes(u.hostname);
  if (!sama && !font) return; /* tautan luar dan layanan pihak lain tidak disentuh */
  if (r.mode === "navigate") {
    /* halaman: coba jaringan dulu supaya selalu terbaru, jika offline pakai salinan tersimpan */
    e.respondWith(fetch(r).then(res => { const salin = res.clone(); caches.open(VERSI).then(c => c.put("./index.html", salin)); return res; })
      .catch(() => caches.match("./index.html").then(x => x || caches.match("./"))));
    return;
  }
  /* aset lain (ikon, font): pakai salinan tersimpan, perbarui diam-diam di belakang */
  e.respondWith(caches.match(r).then(ada => {
    const baru = fetch(r).then(res => { if (res && (res.ok || res.type === "opaque")) { const salin = res.clone(); caches.open(VERSI).then(c => c.put(r, salin)); } return res; }).catch(() => ada);
    return ada || baru;
  }));
});

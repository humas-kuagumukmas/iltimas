/* Service worker PUNAKAWAN: mode offline untuk halaman utama.
   Naikkan angka VERSI setiap kali index.html diperbarui agar HP mengambil versi baru. */
const VERSI = "punakawan-v34";
const INTI = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(INTI)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const satuAsal = url.origin === self.location.origin;
  const font = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!satuAsal && !font) return; /* data layanan daring (mis. rekap) selalu lewat jaringan */

  /* halaman: jaringan dulu, cadangan dari cache saat offline */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(r => {
        const salin = r.clone();
        caches.open(VERSI).then(c => c.put("./index.html", salin));
        return r;
      }).catch(() => caches.match("./index.html").then(r => r || caches.match("./")))
    );
    return;
  }

  /* aset lain: pakai cache, perbarui di belakang layar */
  e.respondWith(
    caches.match(req).then(ada => {
      const ambil = fetch(req).then(r => {
        if (r && (r.ok || r.type === "opaque")) { const salin = r.clone(); caches.open(VERSI).then(c => c.put(req, salin)); }
        return r;
      }).catch(() => ada);
      return ada || ambil;
    })
  );
});

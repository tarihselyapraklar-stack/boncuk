// Boncuk — çevrimdışı önbellek (service worker)
// Kendi dosyalarımız: önce ağ, olmazsa önbellek. Böylece güncellemeler hemen gelir,
// internet kesilince de gözler açılmaya devam eder.
// Dış kütüphaneler (Claude SDK, yüz algılama modeli): önce önbellek, çünkü sürümleri sabit.

const SURUM = 'boncuk-v2';
const DOSYALAR = [
  './', './index.html', './beyin.js', './kamera.js', './kedi-ses.js', './manifest.webmanifest',
  './simge/simge-192.png', './simge/simge-512.png', './simge/simge-maskable-512.png',
];
const DIS_KAYNAKLAR = ['esm.sh', 'cdn.jsdelivr.net', 'storage.googleapis.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(adlar => Promise.all(adlar.filter(a => a !== SURUM).map(a => caches.delete(a))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const istek = e.request;
  if (istek.method !== 'GET') return;            // Claude API çağrıları (POST) hiç önbelleğe girmez
  const url = new URL(istek.url);

  if (url.origin === location.origin) {
    e.respondWith(
      fetch(istek)
        .then(cevap => {
          const kopya = cevap.clone();
          caches.open(SURUM).then(c => c.put(istek, kopya));
          return cevap;
        })
        .catch(() => caches.match(istek, { ignoreSearch: true }))
    );
    return;
  }

  if (DIS_KAYNAKLAR.includes(url.hostname)) {
    e.respondWith(
      caches.match(istek).then(kayitli => kayitli || fetch(istek).then(cevap => {
        if (cevap.ok) { const kopya = cevap.clone(); caches.open(SURUM).then(c => c.put(istek, kopya)); }
        return cevap;
      }))
    );
  }
});

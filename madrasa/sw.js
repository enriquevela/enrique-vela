// Template: vite.config.js fills in the version and the file list on every build.
const CACHE = 'madrasa-57ae0da153de-v';
const FILES = ["./","apple-touch-icon.png","assets/alegreya-sans-latin-400-italic-rmlAbObI.woff2","assets/alegreya-sans-latin-400-normal-DtLlO8BS.woff2","assets/alegreya-sans-latin-500-normal-DS713u5J.woff2","assets/alegreya-sans-latin-700-normal-DEbcy2sF.woff2","assets/alegreya-sans-latin-ext-400-italic-DX574ivH.woff2","assets/alegreya-sans-latin-ext-400-normal-D7N6b6bd.woff2","assets/alegreya-sans-latin-ext-500-normal-TH5u60nj.woff2","assets/alegreya-sans-latin-ext-700-normal-HuHd3-Mg.woff2","assets/amiri-arabic-400-normal-D0NIBXga.woff2","assets/amiri-arabic-700-normal-D8FrblyB.woff2","assets/amiri-latin-400-normal-Czk41Rjn.woff2","assets/amiri-latin-700-normal-DIjoEGk6.woff2","assets/amiri-latin-ext-400-normal-C9hoIjPx.woff2","assets/amiri-latin-ext-700-normal-ByFuOT8o.woff2","assets/index-CJtTQfOq.css","assets/index-CpEP_XXW.js","icon-192.png","icon-512.png","manifest.webmanifest","tile.svg"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('madrasa-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const cachedPage = () => caches.open(CACHE).then((c) => c.match('./'));
// The page: the newest one if the network answers within 3 seconds, otherwise the saved one.
const page = async (req) => {
  const saved = await cachedPage();
  try {
    const net = fetch(req.url, { cache: 'no-cache' });
    const r = await (saved ? Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000))]) : net);
    if (r.ok) return r;
    return saved || r;
  } catch (err) {
    if (saved) return saved;
    throw err;
  }
};
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') e.respondWith(page(request));
  else e.respondWith(caches.open(CACHE).then((c) => c.match(request)).then((hit) => hit || fetch(request)));
});

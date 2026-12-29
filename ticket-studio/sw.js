// 離線用的 service worker（安裝成電腦上的 App 之後，沒有網路也能打開）。
// 自己網站的檔案「網路優先」：有網路就拿最新版，所以改版後不會卡在舊版；沒網路才用存起來的。
// CDN 的程式庫和字型網址裡有版本號，內容不會變，存一次就一直用。
const CACHE = "ticket-studio-v3"; // 改了 SHELL 的內容才需要改版號
const SHELL = [
  "./", "index.html", "stage.html", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
  // 下載 PDF／ZIP、QR Code 用的程式庫（和 index.html 的 <script> 同一個網址）
  "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js",
  // 以下是程式本身；新增檔案沒列到也沒關係，有網路時打開過一次就會存起來
  "css/base.css", "css/design.css", "css/dialogs.css", "css/draw.css", "css/shell.css", "css/tokens.css", "js/ai.js", "js/background.js", "js/codes.js", "js/constants.js", "js/cover.js", "js/draw.js", "js/editor.js", "js/fields.js", "js/files.js", "js/fonts.js", "js/generator.js", "js/geometry.js", "js/grid.js", "js/icons.js", "js/info.js", "js/main.js", "js/namegrid.js", "js/numbers.js", "js/output.js", "js/preview.js", "js/projector.js", "js/pwa.js", "js/refresh.js", "js/render.js", "js/settings.js", "js/shell.js", "js/show.js", "js/showlist.js", "js/simple.js", "js/stage.js", "js/stagelink.js", "js/state.js", "js/util.js",
];
const CDN = /^https:\/\/(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener("install", (e) => {
  // 一個檔案抓不到不要讓整個安裝失敗
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // AI 畫背景等 POST 請求不經過這裡
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("index.html"))));
  } else if (CDN.test(req.url)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
});

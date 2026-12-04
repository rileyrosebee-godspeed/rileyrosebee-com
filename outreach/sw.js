// Outreach offline support. Scope: /outreach/ only.
// Keeps the page shell (no private data) for no-signal use. Audit PDFs are kept
// in a separate cache on this device only, and cleared on sign-out.
// All other /outreach/api/ requests go straight to the network, never cached here.
const SHELL = "outreach-shell-v5";
const PDF = "outreach-pdf";
const ASSETS = ["/outreach/", "/outreach/app.css?v=5", "/outreach/app.js?v=5", "/outreach/manifest.webmanifest",
  "/outreach/icon.svg", "/outreach/icon-180.png", "/outreach/icon-192.png", "/outreach/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("outreach-shell-") && k !== SHELL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function pdf(req) {
  const cache = await caches.open(PDF);
  try {
    const res = await fetch(req);
    if (res.status === 200) await cache.put(req, res.clone());
    else if (res.status === 401 || res.status === 404) await cache.delete(req);
    return res;
  } catch {
    const hit = await cache.match(req);
    return hit || new Response("This audit is not saved on this phone yet. Open it once with signal.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

async function shell(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") await cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req) || (req.mode === "navigate" ? await cache.match("/outreach/") : null);
    return hit || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/outreach/")) return;
  if (url.pathname.startsWith("/outreach/api/pdf/") || url.pathname === "/outreach/api/map") { e.respondWith(pdf(req)); return; }
  if (url.pathname.startsWith("/outreach/api/")) return;
  e.respondWith(shell(req));
});

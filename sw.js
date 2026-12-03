// Service worker de Ada: guarda la app en el telÃ©fono para que abra sin
// internet (iPhone instalado en la pantalla de inicio, Android, PC).
//
// Â· Lo que cambia en cada versiÃ³n (index.html, flutter_bootstrap.js,
//   version.json, manifest) se pide primero a la red, con 4 s de espera
//   como mÃ¡ximo: con mala seÃ±al no se queda trabada, abre lo guardado.
// Â· El resto lleva su huella en el nombre (main.dart.<hash>.js, assets) o no
//   cambia (canvaskit): se sirve de lo guardado y, si falta, de la red.
// Â· tool\publicar.ps1 pone aquÃ­ abajo el nÃºmero de versiÃ³n; al cambiar, el telÃ©fono baja
//   la versiÃ³n nueva en segundo plano y borra la anterior.
'use strict';

const VERSION = '1.1.0+12';
const CACHE = `ada-${VERSION}`;
const DE_RED = /(^|\/)(index\.html|flutter_bootstrap\.js|version\.json|manifest\.json|precache_manifest\.json)$/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const base = ['./', 'index.html', 'flutter_bootstrap.js', 'flutter.js', 'manifest.json', 'favicon.png', 'icons/Icon-192.png', 'icons/apple-touch-icon.png'];
    let entradas = [];
    try {
      const r = await fetch('precache_manifest.json', { cache: 'no-store' });
      const m = await r.json();
      // Solo lo que usa Safari/Chrome con JavaScript: sin las variantes de
      // canvaskit para Chromium ni skwasm (se guardan si algÃºn dÃ­a se piden).
      entradas = m.entries.map((e) => e.url).filter((u) => !u.startsWith('canvaskit/chromium/') && !u.includes('skwasm'));
    } catch (_) {}
    // De a uno: si un archivo falla, el resto igual queda guardado.
    await Promise.all([...base, ...entradas].map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ada-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function primeroRed(request) {
  const cache = await caches.open(CACHE);
  try {
    const r = await Promise.race([
      fetch(request, { cache: 'no-cache' }),
      new Promise((_, no) => setTimeout(() => no(new Error('lento')), 4000)),
    ]);
    if (r.ok) cache.put(request, r.clone());
    return r;
  } catch (_) {
    return (await cache.match(request, { ignoreSearch: true })) ||
      (request.mode === 'navigate' ? await cache.match('index.html') : undefined) ||
      Response.error();
  }
}

async function primeroGuardado(request) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(request);
  if (guardado) return guardado;
  const r = await fetch(request);
  if (r.ok) cache.put(request, r.clone());
  return r;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Atena, GitHub: directo a la red
  const ruta = url.pathname;
  event.respondWith(request.mode === 'navigate' || ruta.endsWith('/') || DE_RED.test(ruta) ? primeroRed(request) : primeroGuardado(request));
});

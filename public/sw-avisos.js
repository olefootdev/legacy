/* Olefoot — avisos no celular (Fase 1). Só recebe o aviso e abre a tela certa; não guarda cache. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  const titulo = typeof d.titulo === 'string' ? d.titulo : 'Olefoot';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: typeof d.corpo === 'string' ? d.corpo : '',
    icon: '/favicon/olefoot-192.png',
    badge: '/favicon/olefoot-192.png',
    tag: typeof d.tipo === 'string' ? d.tipo : 'olefoot',
    data: { url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
    for (const c of lista) if ('focus' in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

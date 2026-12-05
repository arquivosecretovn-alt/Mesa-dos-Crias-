// Mesa dos Crias: service worker mínimo (deixa instalar como app e mostra avisos).
// Não guarda cache das páginas: o site sempre carrega a versão mais nova.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* rede normal */ });
// tocar no aviso abre (ou foca) o app
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all.length) { all[0].focus(); return; }
    await self.clients.openWindow('/');
  })());
});

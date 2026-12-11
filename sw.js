// Service worker del sitio.
// Hoy: muestra las notificaciones de reservas del admin y abre Reservas al tocarlas.
// Más adelante: aquí se recibirán las notificaciones push enviadas desde el servidor (evento "push").

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const adminUrl = new URL("/admin/", self.location.origin).href;
  const target = (event.notification.data && event.notification.data.url) || `${adminUrl}#bookings`;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const admin = windows.find((w) => w.url.startsWith(adminUrl));
      if (admin) {
        await admin.focus();
        admin.postMessage({ type: "open-bookings" });
        return;
      }
      await self.clients.openWindow(target);
    })()
  );
});

// Alertas de reservas nuevas en el admin: suena el audio del negocio y aparece una notificación del sistema.
// Con Supabase, admin/main.js descarga los datos cada 20 s y llama a checkNow(): detecta reservas de cualquier teléfono.
// Sin servidor (npx serve) detecta las hechas en este mismo navegador, vía el evento "storage".
// El admin tiene que estar abierto: con el navegador cerrado no suena (para eso harían falta notificaciones push).
import { appointments, settings } from "../core/store.js";
import { formatTime, formatLongDate, keyToDate } from "../core/schedule.js";

const PREF = "bw:admin:alerts"; // "on" | "off"
const DATA_KEY = "bw:data:v1";
// Rutas relativas a este archivo, para que funcionen igual en localhost y en Vercel
const SOUND_URL = new URL("../../audio/audio.mp3", import.meta.url).href;
const SW_URL = new URL("../../../sw.js", import.meta.url).href;

let audio = null;
let known = new Set();
let started = false;
let handlers = { onNew: () => {}, onOpen: () => {} };

export const isEnabled = () => localStorage.getItem(PREF) === "on";
export const permission = () => ("Notification" in window ? Notification.permission : "unsupported");

/** Reservas pendientes que todavía no se habían visto. */
export function findNewBookings(knownIds, list) {
  return list.filter((a) => !knownIds.has(a.id) && a.status === "pending");
}

function sound() {
  if (!audio) {
    audio = new Audio(SOUND_URL);
    audio.preload = "auto";
  }
  return audio;
}

/** Reproduce el audio de alerta. Devuelve false si el navegador lo bloqueó. */
export async function playSound() {
  const a = sound();
  a.currentTime = 0;
  a.muted = false;
  try {
    await a.play();
    return true;
  } catch {
    return false;
  }
}

async function swRegistration() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(SW_URL);
  } catch {
    return null;
  }
}

async function showSystemNotification(a) {
  if (permission() !== "granted") return;
  const title = `Nueva reserva · ${settings.get().businessName}`;
  const opts = {
    body: `${a.clientName} · ${a.serviceName} con ${a.barberName}\n${formatLongDate(keyToDate(a.date))} · ${formatTime(a.time, true)}`,
    tag: `booking-${a.id}`,
    renotify: true,
    requireInteraction: true, // en PC queda visible hasta que el dueño la cierre
    data: { url: new URL("../../../admin/#bookings", import.meta.url).href },
  };
  // En Android, las notificaciones solo se pueden mostrar desde el service worker
  const reg = await swRegistration();
  if (reg && reg.showNotification) return reg.showNotification(title, opts);
  try {
    new Notification(title, opts);
  } catch {
    /* navegador sin soporte */
  }
}

/** Debe llamarse desde un clic: desbloquea el audio (suena una vez de prueba) y pide permiso de notificaciones. */
export async function enable() {
  const played = await playSound();
  let perm = permission();
  if (perm === "default") perm = await Notification.requestPermission();
  await swRegistration();
  localStorage.setItem(PREF, "on");
  return { played, permission: perm };
}

export function disable() {
  localStorage.setItem(PREF, "off");
}

/** Busca reservas nuevas; si las hay, suena el audio, muestra la notificación y avisa al admin. */
export function checkNow() {
  const list = appointments.all();
  const fresh = findNewBookings(known, list);
  list.forEach((a) => known.add(a.id));
  if (!fresh.length) return [];
  if (isEnabled()) {
    playSound();
    fresh.forEach(showSystemNotification);
  }
  handlers.onNew(fresh);
  return fresh;
}

export function startWatching({ onNew, onOpen }) {
  handlers = { onNew, onOpen };
  known = new Set(appointments.all().map((a) => a.id));
  if (started) return;
  started = true;

  // El sitio guarda las reservas en localStorage; otra pestaña recibe este evento al instante
  window.addEventListener("storage", (e) => {
    if (e.key === DATA_KEY) checkNow();
  });

  // Los navegadores bloquean el sonido hasta que el usuario toca la página: se desbloquea con el primer toque
  document.addEventListener(
    "pointerdown",
    () => {
      const a = sound();
      a.muted = true;
      a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; });
    },
    { once: true }
  );

  // Al tocar la notificación, el service worker pide abrir Reservas
  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data && e.data.type === "open-bookings") handlers.onOpen();
    });
  }
  if (isEnabled()) swRegistration();
}

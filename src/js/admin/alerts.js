// Alertas de reservas nuevas en el admin: suena el audio del negocio y aparece una notificación del sistema.
// Con Supabase, admin/main.js descarga los datos cada 5 s y llama a checkNow(): detecta reservas de cualquier teléfono.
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

// Audio con Web Audio: una vez desbloqueado por un toque, suena al instante y sin depender de la pestaña activa.
let ctx = null;
let rawSound = null; // bytes del mp3, descargados de antemano para que no haya demora
let decoded = null;
let pendingSound = false; // llegó una reserva con el audio bloqueado: suena en el próximo toque

function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  return ctx;
}

function preloadSound() {
  if (rawSound) return;
  rawSound = fetch(SOUND_URL).then((r) => r.arrayBuffer()).catch(() => null);
}

async function playWithContext() {
  const c = getCtx();
  if (!c) return false;
  if (c.state !== "running") {
    // Si el navegador no lo permite, resume() queda sin resolver: no se espera más de medio segundo
    await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 500))]);
  }
  if (c.state !== "running") return false;
  preloadSound();
  if (!decoded) {
    const bytes = await rawSound;
    if (!bytes) return false;
    decoded = await c.decodeAudioData(bytes.slice(0));
  }
  const src = c.createBufferSource();
  src.buffer = decoded;
  src.connect(c.destination);
  src.start(0);
  return true;
}

/** Reproduce el audio de alerta. Devuelve false si el navegador lo bloqueó. */
export async function playSound() {
  try {
    if (await playWithContext()) return true;
  } catch {
    /* se intenta con la etiqueta de audio */
  }
  try {
    if (!audio) audio = new Audio(SOUND_URL);
    audio.currentTime = 0;
    audio.muted = false;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

/** Primer toque o tecla: desbloquea el audio y, si había una reserva esperando, la hace sonar. */
function unlockAudio() {
  const c = getCtx();
  if (!c) return;
  c.resume().then(() => {
    if (c.state !== "running") return;
    ["pointerdown", "keydown", "touchstart"].forEach((t) => document.removeEventListener(t, unlockAudio, true));
    if (pendingSound && isEnabled()) {
      pendingSound = false;
      playSound();
    }
  }).catch(() => {});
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
    playSound().then((ok) => { if (!ok) pendingSound = true; });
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
  // y se sigue intentando en cada toque hasta que el navegador lo permita
  preloadSound();
  ["pointerdown", "keydown", "touchstart"].forEach((t) => document.addEventListener(t, unlockAudio, true));

  // Al tocar la notificación, el service worker pide abrir Reservas
  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data && e.data.type === "open-bookings") handlers.onOpen();
    });
  }
  if (isEnabled()) swRegistration();
}

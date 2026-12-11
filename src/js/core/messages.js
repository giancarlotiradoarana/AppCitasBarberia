// Mensajes de WhatsApp: el que el cliente envía al negocio y la confirmación que el negocio envía al cliente.
import { money, formatDuration } from "./utils.js";
import { formatTime, formatLongDate, keyToDate } from "./schedule.js";
import { formatPhone } from "./validate.js";

/**
 * Enlace para abrir un chat con el mensaje escrito. number: solo dígitos con código de país (ej. 51987654321).
 * Se usa api.whatsapp.com/send en vez de wa.me: la redirección de wa.me daña los emojis en más casos.
 */
export const whatsappUrl = (number, text) =>
  `https://api.whatsapp.com/send?phone=${number}&text=${encodeURIComponent(text)}`;

/**
 * ¿Se pueden usar emojis en el mensaje?
 * WhatsApp de escritorio (Windows/Mac) y WhatsApp Web cambian los emojis de un enlace por "◆",
 * y no hay forma de evitarlo desde la página. En el celular sí llegan bien.
 */
export function canUseEmoji() {
  if (typeof navigator === "undefined") return false;
  if (navigator.userAgentData && typeof navigator.userAgentData.mobile === "boolean") return navigator.userAgentData.mobile;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
}

/** Línea "👤 Nombre: Juan" (celular) o "*Nombre:* Juan" (PC, sin emojis). */
const line = (icons, emoji, label, value) => (icons ? `${emoji} ${label}: ${value}` : `*${label}:* ${value}`);

/** Cliente -> negocio, al pulsar "Confirmar cita". */
export function buildBookingMessage({ business, barber, service, date, time, name, phone, icons = canUseEmoji() }) {
  return [
    `¡Hola ${business}! Quiero reservar una cita:`,
    "",
    line(icons, "👤", "Nombre", name),
    line(icons, "📱", "WhatsApp", formatPhone(phone)),
    line(icons, "💈", "Barbero", barber.name),
    line(icons, "✂️", "Servicio", `${service.name} (${formatDuration(service.duration)})`),
    line(icons, "📅", "Día", formatLongDate(keyToDate(date))),
    line(icons, "🕒", "Hora", formatTime(time, true)),
    line(icons, "💵", "Precio", money(service.price, service.priceMax)),
    "",
    "*¿Me la confirman, por favor?*",
  ].join("\n");
}

/** Negocio -> cliente, después de la cita: pide la calificación con un enlace único. */
export function buildReviewRequestMessage(a, link, icons = canUseEmoji()) {
  const first = String(a.clientName || "").split(" ")[0];
  return [
    `¡Gracias por venir, *${first}*!${icons ? " 💈" : ""}`,
    "",
    `¿Cómo te fue con ${a.barberName}? Tu opinión nos ayuda a mejorar.`,
    `Califícanos aquí${icons ? " ⭐" : ""} (toma 10 segundos):`,
    link,
  ].join("\n");
}

/** Negocio -> cliente, al pulsar "Confirmar y avisar" en Admin → Reservas. `a` es la cita guardada. */
export function buildConfirmationMessage(a, icons = canUseEmoji()) {
  const day = formatLongDate(keyToDate(a.date));
  const Day = day.charAt(0).toUpperCase() + day.slice(1);
  if (!icons) {
    return [
      `¡Perfecto, *${a.clientName}*! Tu reserva quedó *confirmada*.`,
      "",
      `*Hora:* ${formatTime(a.time, true)}`,
      `*Día:* ${Day}`,
      `*Servicio:* ${a.serviceName} con ${a.barberName}`,
      `*Precio:* ${money(a.price, a.priceMax)}`,
      "",
      "¡Te esperamos!",
      "Si necesitas moverla o cancelarla, escríbenos por aquí.",
    ].join("\n");
  }
  return [
    `¡Perfecto, *${a.clientName}*! Tu reserva quedó confirmada ✅`,
    "",
    `🕒 *${formatTime(a.time, true)}*`,
    `📅 *${Day}*`,
    `✂️ ${a.serviceName} con ${a.barberName}`,
    `💵 ${money(a.price, a.priceMax)}`,
    "",
    "Te esperamos 💈",
    "Si necesitas moverla o cancelarla, escríbenos por aquí.",
  ].join("\n");
}

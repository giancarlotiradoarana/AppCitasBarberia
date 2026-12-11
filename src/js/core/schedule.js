// Lógica de horarios: días disponibles, turnos y cálculo de horas libres.
// No depende del DOM ni del almacenamiento, para poder probarla aparte.

const pad = (n) => String(n).padStart(2, "0");

/** "14:30" -> 870 (minutos desde medianoche) */
export const toMin = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + (m || 0);
};

/** 870 -> "14:30" */
export const toHHMM = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** Fecha local -> "2026-12-09" (sin problemas de zona horaria) */
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "2026-12-09" -> Date local */
export const keyToDate = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const WEEKDAYS_SHORT = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
const WEEKDAYS_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

/** Los próximos `daysAhead` días desde hoy, marcando cuáles abre el negocio. */
export function getDays(schedule, from = new Date()) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return Array.from({ length: schedule.daysAhead }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    return { date, key: dateKey(date), open: schedule.days.includes(date.getDay()) };
  });
}

/**
 * Horas de un día agrupadas por turno.
 * Se listan todas las horas que empiezan antes del cierre del turno.
 * Una hora está disponible si no choca con otra cita del barbero y (si es hoy) todavía no pasó.
 * busy: [{ start, end }] en minutos.
 */
export function getSlots({ schedule, date, duration, busy = [], now = new Date() }) {
  const isToday = dateKey(date) === dateKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const step = Math.max(5, Number(schedule.interval) || 30);
  const dur = Math.max(5, Number(duration) || 30);

  const blocks = schedule.blocks
    .filter((b) => b.start && b.end && toMin(b.start) < toMin(b.end))
    .sort((a, b) => toMin(a.start) - toMin(b.start));

  // Si un turno empieza justo cuando termina el anterior (sin pausa),
  // un servicio puede empezar en uno y terminar en el siguiente.
  const closingOf = (i) => {
    let end = toMin(blocks[i].end);
    for (let j = i + 1; j < blocks.length && toMin(blocks[j].start) <= end; j++) end = Math.max(end, toMin(blocks[j].end));
    return end;
  };

  return blocks
    .map((b, i) => {
      const blockEnd = toMin(b.end);
      const closing = closingOf(i);
      const slots = [];
      // Se ofrece toda hora que empiece antes del cierre, sin importar cuánto dure el servicio.
      // (closing se sigue usando para que los turnos sin pausa no se corten entre sí)
      for (let t = toMin(b.start); t < blockEnd && t < closing; t += step) {
        const past = isToday && t <= nowMin;
        const taken = busy.some((x) => t < x.end && x.start < t + dur);
        // reason: por qué no se puede elegir ("past" = ya pasó, "taken" = el barbero tiene una cita)
        slots.push({ time: toHHMM(t), available: !past && !taken, reason: past ? "past" : taken ? "taken" : null });
      }
      return { label: b.label, slots };
    })
    .filter((g) => g.slots.length);
}

/** Primera hora libre de un día (o null). groups: resultado de getSlots. */
export const nextFreeTime = (groups) => {
  for (const g of groups) for (const s of g.slots) if (s.available) return s.time;
  return null;
};

/** ¿La fecha y hora ya pasaron? (para revalidar justo antes de reservar) */
export const isPastDateTime = (key, hhmm, now = new Date()) => {
  const d = keyToDate(key);
  d.setMinutes(toMin(hhmm));
  return d <= now;
};

/** "14:00" -> "2:00" · con sufijo: "2:00 p. m." */
export function formatTime(hhmm, withSuffix = false) {
  const [h, m] = hhmm.split(":").map(Number);
  const text = `${h % 12 || 12}:${pad(m)}`;
  return withSuffix ? `${text} ${h < 12 ? "a. m." : "p. m."}` : text;
}

/** Date -> "miércoles 9 de diciembre" */
export const formatLongDate = (d) => `${WEEKDAYS_LONG[d.getDay()]} ${d.getDate()} de ${formatMonth(d)}`;

// Lista fija: Intl cambia mayúsculas según el navegador.
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const formatMonth = (d) => MONTHS[d.getMonth()];

/** [1,2,3,4,5,6] -> "Abrimos de lunes a sábado" */
export function openDaysLabel(days) {
  const ordered = MONDAY_FIRST.filter((d) => days.includes(d));
  if (!ordered.length) return "Cerrado temporalmente";
  if (ordered.length === 7) return "Abrimos de lunes a domingo";
  const pos = ordered.map((d) => MONDAY_FIRST.indexOf(d));
  const contiguous = pos.every((p, i) => i === 0 || p === pos[i - 1] + 1);
  const names = ordered.map((d) => WEEKDAYS_LONG[d]);
  if (ordered.length === 1) return `Abrimos los ${names[0]}`;
  if (contiguous) return `Abrimos de ${names[0]} a ${names[names.length - 1]}`;
  return `Abrimos ${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

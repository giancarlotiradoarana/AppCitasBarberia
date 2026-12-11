// Funciones públicas que usa la web de reservas (sin sesión).
//   GET  /api/public?from=YYYY-MM-DD&to=YYYY-MM-DD  -> catálogo + horas ocupadas (sin datos de clientes)
//   POST /api/public  { barberId, serviceId, date, time, name, phone } -> { id }
//
// La creación de reservas usa la función create_booking() de la base de datos, que toma precio, duración
// y nombres desde la BD y rechaza horas cruzadas o pasadas aunque dos clientes confirmen a la vez.
import { sb, HttpError } from "./_lib/supabase.js";
import { json } from "./_lib/auth.js";
import { fromDb } from "./_lib/mapping.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

const ERRORS = {
  SLOT_TAKEN: [409, "Esa hora se acaba de ocupar. Elige otra, por favor."],
  TIME_PASSED: [409, "Esa hora ya pasó. Elige otra, por favor."],
  TOO_FAR: [400, "Solo se puede reservar con hasta 60 días de anticipación."],
  BARBER_NOT_FOUND: [400, "Ese barbero ya no está disponible."],
  SERVICE_NOT_OFFERED: [400, "Ese barbero ya no ofrece este servicio."],
};

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const range = DATE.test(from || "") && DATE.test(to || "") ? { p_from: from, p_to: to } : null;

    const [settings, roles, employees, categories, services, busy, ratings] = await Promise.all([
      sb("/rest/v1/app_settings?id=eq.1&select=data"),
      sb("/rest/v1/roles?select=*&order=position"),
      sb("/rest/v1/employees?select=*&active=eq.true&order=position"),
      sb("/rest/v1/categories?select=*&order=position"),
      sb("/rest/v1/services?select=*&order=position"),
      range ? sb("/rest/v1/rpc/get_busy_slots", { method: "POST", body: range }) : Promise.resolve([]),
      sb("/rest/v1/rpc/get_barber_ratings", { method: "POST", body: {} }).catch(() => []),
    ]);

    const data = fromDb({ settings: settings[0]?.data, roles, employees, categories, services });
    // Promedio por barbero (solo número y cantidad). Si aún no se ejecutó ratings.sql, se omite.
    for (const r of ratings || []) {
      const e = data.employees.find((x) => x.id === r.barber_id);
      if (e) e.rating = { average: Number(r.average), total: r.total };
    }
    // Solo barbero, día, hora y duración: nunca nombre ni WhatsApp del cliente
    data.busy = (busy || []).map((b) => ({ barberId: b.barber_id, date: b.day, time: String(b.start_time).slice(0, 5), duration: b.duration }));
    return json(data);
  } catch (e) {
    return json({ error: e.message }, e.status || 500);
  }
}

export async function POST(request) {
  try {
    let b;
    try {
      b = await request.json();
    } catch {
      throw new HttpError(400, "Solicitud inválida.");
    }
    const ok =
      b && typeof b.barberId === "string" && typeof b.serviceId === "string" &&
      DATE.test(b.date || "") && TIME.test(b.time || "") &&
      typeof b.name === "string" && b.name.trim().length >= 2 && b.name.length <= 40 &&
      /^519\d{8}$/.test(b.phone || "");
    if (!ok) throw new HttpError(400, "Revisa los datos de la reserva.");

    try {
      const id = await sb("/rest/v1/rpc/create_booking", {
        method: "POST",
        body: {
          p_barber_id: b.barberId,
          p_service_id: b.serviceId,
          p_day: b.date,
          p_start: b.time,
          p_client_name: b.name.trim(),
          p_client_phone: b.phone,
        },
      });
      return json({ id });
    } catch (e) {
      const code = Object.keys(ERRORS).find((k) => String(e.message).includes(k));
      if (code) throw new HttpError(...ERRORS[code]);
      throw e;
    }
  } catch (e) {
    return json({ error: e.message, code: e.code }, e.status || 500);
  }
}

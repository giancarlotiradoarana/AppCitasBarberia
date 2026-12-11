// Calificación de una cita por el cliente (enlace que se envía por WhatsApp después de la cita).
//   GET  /api/review?c=<código>  -> { clientName, barberName, barberPhoto, serviceName, date, time, alreadyRated }
//   POST /api/review { c, rating, mood, comment } -> { id }
// El código identifica una sola cita; la base de datos impide calificarla dos veces.
import { sb, HttpError } from "./_lib/supabase.js";
import { json } from "./_lib/auth.js";

const TOKEN = /^[a-f0-9]{20,64}$/;

const ERRORS = {
  NOT_FOUND: [404, "Este enlace no es válido o la cita fue cancelada."],
  CANCELLED: [404, "Esta cita fue cancelada."],
  NOT_YET: [409, "Podrás calificar cuando haya pasado tu cita."],
  ALREADY_RATED: [409, "Ya calificaste esta cita. ¡Gracias!"],
};

export async function GET(request) {
  try {
    const c = new URL(request.url).searchParams.get("c") || "";
    if (!TOKEN.test(c)) throw new HttpError(...ERRORS.NOT_FOUND);
    const rows = await sb("/rest/v1/rpc/get_review_target", { method: "POST", body: { p_token: c } });
    const r = rows && rows[0];
    if (!r) throw new HttpError(...ERRORS.NOT_FOUND);
    return json({
      clientName: r.client_name,
      barberName: r.barber_name,
      barberPhoto: r.barber_photo,
      serviceName: r.service_name,
      date: r.day,
      time: String(r.start_time).slice(0, 5),
      alreadyRated: r.already_rated,
    });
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
    const rating = Number(b && b.rating);
    const mood = b && b.mood != null ? Number(b.mood) : null;
    const comment = typeof (b && b.comment) === "string" ? b.comment.trim().slice(0, 500) : "";
    if (!TOKEN.test(String(b && b.c))) throw new HttpError(...ERRORS.NOT_FOUND);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, "Elige de 1 a 5 estrellas.");
    if (mood !== null && (!Number.isInteger(mood) || mood < 1 || mood > 5)) throw new HttpError(400, "Respuesta inválida.");

    try {
      const id = await sb("/rest/v1/rpc/submit_review", {
        method: "POST",
        body: { p_token: b.c, p_rating: rating, p_mood: mood, p_comment: comment },
      });
      return json({ id });
    } catch (e) {
      const code = Object.keys(ERRORS).find((k) => String(e.message).includes(k));
      if (code) throw new HttpError(...ERRORS[code]);
      throw e;
    }
  } catch (e) {
    return json({ error: e.message }, e.status || 500);
  }
}

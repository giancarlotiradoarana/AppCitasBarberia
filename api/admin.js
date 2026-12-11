// Funciones del panel de administración. Todas exigen la sesión firmada de /api/login.
//   GET  /api/admin                                   -> todos los datos, incluidas las citas
//   POST /api/admin { action: "saveSettings", settings }
//   POST /api/admin { action: "saveCatalog", roles, employees, categories, services }
//   POST /api/admin { action: "setStatus", id, status }
//   POST /api/admin { action: "deleteAppointment", id }
//   POST /api/admin { action: "uploadImage", dataUrl, folder } -> { url }
import { requireAdmin, json } from "./_lib/auth.js";
import { sb, HttpError, SUPABASE_URL } from "./_lib/supabase.js";
import { fromDb, roleToDb, employeeToDb, categoryToDb, serviceToDb } from "./_lib/mapping.js";

const BUCKET = "fotos";
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const STATUSES = new Set(["pending", "confirmed", "cancelled"]);
const SAFE_ID = /^[\w-]{1,64}$/;

function guard(request) {
  if (!requireAdmin(request)) throw new HttpError(401, "Sesión vencida. Vuelve a entrar.");
}

export async function GET(request) {
  try {
    guard(request);
    const [settings, roles, employees, categories, services, appointments, reviews] = await Promise.all([
      sb("/rest/v1/app_settings?id=eq.1&select=data"),
      sb("/rest/v1/roles?select=*&order=position"),
      sb("/rest/v1/employees?select=*&order=position"),
      sb("/rest/v1/categories?select=*&order=position"),
      sb("/rest/v1/services?select=*&order=position"),
      sb("/rest/v1/appointments?select=*&order=day.desc,start_time.desc&limit=5000"),
      // Si todavía no se ejecutó reviews.sql, la tabla no existe: el admin sigue funcionando sin opiniones
      sb("/rest/v1/reviews?select=*&order=created_at.desc&limit=5000").catch(() => []),
    ]);
    return json(fromDb({ settings: settings[0]?.data, roles, employees, categories, services, appointments, reviews }));
  } catch (e) {
    return json({ error: e.message }, e.status || 500);
  }
}

export async function POST(request) {
  try {
    guard(request);
    let body;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400, "Solicitud inválida.");
    }
    const handler = ACTIONS[body && body.action];
    if (!handler) throw new HttpError(400, "Acción desconocida.");
    return json((await handler(body)) || { ok: true });
  } catch (e) {
    return json({ error: e.message }, e.status || 500);
  }
}

const ACTIONS = {
  async saveSettings({ settings }) {
    if (!settings || typeof settings !== "object") throw new HttpError(400, "Ajustes inválidos.");
    // La contraseña del admin nunca se guarda en la BD (vive en ADMIN_PASSWORD)
    const { adminPassword, ...data } = settings;
    await sb("/rest/v1/app_settings?on_conflict=id", {
      method: "POST",
      body: { id: 1, data, updated_at: new Date().toISOString() },
      headers: { prefer: "resolution=merge-duplicates,return=minimal" },
    });
  },

  // Orden: primero lo que otros referencian (roles, categorías), y se borra en orden inverso
  async saveCatalog({ roles, employees, categories, services }) {
    const r = (roles || []).map(roleToDb);
    const c = (categories || []).map(categoryToDb);
    const s = (services || []).map(serviceToDb);
    const e = (employees || []).map(employeeToDb);
    await upsert("roles", r);
    await upsert("categories", c);
    await upsert("services", s);
    await upsert("employees", e);
    await removeMissing("employees", e);
    await removeMissing("services", s);
    await removeMissing("categories", c);
    await removeMissing("roles", r);
  },

  async setStatus({ id, status }) {
    if (!SAFE_ID.test(String(id)) || !STATUSES.has(status)) throw new HttpError(400, "Datos inválidos.");
    await sb(`/rest/v1/appointments?id=eq.${id}`, { method: "PATCH", body: { status }, headers: { prefer: "return=minimal" } });
  },

  async deleteReview({ id }) {
    if (!SAFE_ID.test(String(id))) throw new HttpError(400, "Datos inválidos.");
    await sb(`/rest/v1/reviews?id=eq.${id}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
  },

  async deleteAppointment({ id }) {
    if (!SAFE_ID.test(String(id))) throw new HttpError(400, "Datos inválidos.");
    await sb(`/rest/v1/appointments?id=eq.${id}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
  },

  // Recibe la imagen ya reducida en el navegador (data URL) y la guarda en Supabase Storage
  async uploadImage({ dataUrl, folder = "general" }) {
    const m = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
    if (!m) throw new HttpError(400, "La imagen debe ser PNG, JPG o WEBP.");
    const bytes = Buffer.from(m[3], "base64");
    if (bytes.length > MAX_IMAGE_BYTES) throw new HttpError(400, "La imagen pesa demasiado (máximo 3 MB).");
    const dir = /^[a-z-]{1,20}$/.test(folder) ? folder : "general";
    const ext = m[2] === "jpeg" ? "jpg" : m[2];
    const path = `${dir}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await sb(`/storage/v1/object/${BUCKET}/${path}`, {
      method: "POST",
      body: bytes,
      raw: true,
      headers: { "content-type": m[1], "cache-control": "31536000", "x-upsert": "false" },
    });
    return { url: `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}` };
  },
};

/** Inserta o actualiza filas por id. */
async function upsert(table, rows) {
  if (rows.some((r) => !SAFE_ID.test(String(r.id)))) throw new HttpError(400, `Hay un identificador inválido en ${table}.`);
  if (!rows.length) return;
  await sb(`/rest/v1/${table}?on_conflict=id`, {
    method: "POST",
    body: rows,
    headers: { prefer: "resolution=merge-duplicates,return=minimal" },
  });
}

/** Borra las filas que ya no están en la lista (lo que el admin eliminó). */
async function removeMissing(table, rows) {
  const keep = rows.map((r) => `"${r.id}"`).join(",");
  await sb(`/rest/v1/${table}?${keep ? `id=not.in.(${keep})` : "id=not.is.null"}`, {
    method: "DELETE",
    headers: { prefer: "return=minimal" },
  });
}

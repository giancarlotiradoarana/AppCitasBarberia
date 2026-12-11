// Acceso a Supabase desde el servidor (funciones de Vercel). Nunca llega al navegador.
// Usa la clave privada SUPABASE_SECRET_KEY: salta RLS, así que solo se llama tras validar la sesión del admin.
//
// Las claves nuevas (sb_secret_…, sb_publishable_…) NO son JWT: van solo en el header "apikey".
// https://supabase.com/docs/guides/functions/auth-headers

const env = (...names) => names.map((n) => process.env[n]).find(Boolean) || "";

export const SUPABASE_URL = env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL").replace(/\/+$/, "");
const SECRET = env("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
const PUBLISHABLE = env("SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");

/** Datos que el navegador SÍ puede conocer (URL y clave pública). */
export const publicConfig = () => ({ url: SUPABASE_URL, key: PUBLISHABLE });

export function assertConfigured() {
  const missing = [];
  if (!SUPABASE_URL) missing.push("SUPABASE_URL");
  if (!SECRET) missing.push("SUPABASE_SECRET_KEY");
  if (missing.length) throw new HttpError(500, `Falta configurar en Vercel: ${missing.join(", ")}.`);
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Llama a la API de Supabase con la clave privada. path: "/rest/v1/services?id=eq.x", "/storage/v1/object/…" */
export async function sb(path, { method = "GET", body, headers = {}, raw = false } = {}) {
  assertConfigured();
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: {
      apikey: SECRET,
      ...(body !== undefined && !raw ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = (data && (data.message || data.error || data.msg)) || `Supabase respondió ${res.status}`;
    throw new HttpError(res.status === 401 ? 500 : 400, `Base de datos: ${msg}`);
  }
  return data;
}

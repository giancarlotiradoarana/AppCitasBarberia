// Utilidades de sesión del admin. Corre solo en el servidor (Vercel); nunca llega al navegador.
// Los archivos que empiezan con "_" dentro de /api no se publican como funciones.
import { createHmac, timingSafeEqual } from "node:crypto";

const b64 = (s) => Buffer.from(s).toString("base64url");

/** Firma { role, exp } con ADMIN_SESSION_SECRET: el navegador no puede falsificarlo ni alargarlo. */
export function signSession(payload, secret) {
  const body = b64(JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

/** Devuelve el contenido de la sesión si la firma es válida y no venció; si no, null. */
export function verifySession(token, secret) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString());
    return data && data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/** Compara textos en tiempo constante (evita adivinar la contraseña midiendo cuánto tarda la respuesta). */
export function safeEqual(a, b) {
  const ha = createHmac("sha256", "cmp").update(String(a)).digest();
  const hb = createHmac("sha256", "cmp").update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

/** Lee "Authorization: Bearer <token>" de una petición y la valida. Para las futuras funciones protegidas. */
export function requireAdmin(request) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return secret ? verifySession(token, secret) : null;
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

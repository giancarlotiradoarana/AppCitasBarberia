// POST /api/login  { password }  ->  { token, exp }
// La contraseña real está en la variable de entorno ADMIN_PASSWORD (Vercel → Settings → Environment Variables).
import { signSession, safeEqual, json } from "./_lib/auth.js";

const SESSION_HOURS = 8;

export async function POST(request) {
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!password || !secret) {
    return json({ error: "Falta configurar ADMIN_PASSWORD y ADMIN_SESSION_SECRET en Vercel." }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Solicitud inválida." }, 400);
  }
  const given = body && typeof body.password === "string" ? body.password : "";

  if (!given || given.length > 200 || !safeEqual(given, password)) {
    // Pequeña espera ante un error: hace mucho más lento probar contraseñas al azar
    await new Promise((r) => setTimeout(r, 700));
    return json({ error: "Contraseña incorrecta." }, 401);
  }

  const exp = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  return json({ token: signSession({ role: "admin", exp }, secret), exp });
}

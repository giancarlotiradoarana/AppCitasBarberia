// GET /api/session  (Authorization: Bearer <token>)  ->  { ok: true, exp } | 401
// El admin lo usa al abrirse para confirmar que la sesión guardada sigue siendo válida.
import { requireAdmin, json } from "./_lib/auth.js";

export function GET(request) {
  const session = requireAdmin(request);
  return session ? json({ ok: true, exp: session.exp }) : json({ error: "Sesión vencida o inválida." }, 401);
}

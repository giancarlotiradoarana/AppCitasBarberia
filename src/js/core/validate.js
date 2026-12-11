// Validación del nombre del cliente: solo letras y espacios, con forma de nombre real.
// No depende del DOM, para poder probarla aparte.

const VOWEL = "aeiouyáéíóúàèìòùäëïöüâêîôû";
const HAS_VOWEL = new RegExp(`[${VOWEL}]`, "i");
const FIVE_CONSONANTS = new RegExp(`[^${VOWEL}]{5,}`, "i");

// Palabras que no son nombres (pruebas, teclado, relleno)
const JUNK = new Set([
  "asd", "asdf", "asdasd", "qwe", "qwer", "qwerty", "zxc", "test", "tester", "prueba",
  "abc", "abcd", "nombre", "apellido", "cliente", "usuario", "nadie", "ninguno",
  "hola", "jaja", "jeje", "null", "undefined", "admin", "anonimo", "anónimo",
]);

// Partículas de apellidos que van en minúscula: "María de la Cruz"
const PARTICLES = new Set(["de", "del", "la", "las", "los"]);

const capitalize = (w) => w.charAt(0).toLocaleUpperCase("es") + w.slice(1).toLocaleLowerCase("es");

/**
 * Valida y da formato a un nombre.
 * Devuelve { ok: true, value: "Andrés Pérez" } o { ok: false, code, error }.
 */
export function validateName(raw) {
  const value = String(raw ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
  const fail = (code, error) => ({ ok: false, code, error });

  if (!value) return fail("empty", "Escribe tu nombre para la reserva.");
  if (/\d/.test(value)) return fail("digits", "El nombre no puede tener números.");
  if (!/^[\p{L}\p{M} ]+$/u.test(value)) return fail("chars", "Usa solo letras, sin símbolos ni emojis.");
  if (value.length > 40) return fail("long", "El nombre es muy largo (máximo 40 letras).");

  const words = value.split(" ");
  if (words.length > 4) return fail("words", "Escribe solo tu nombre y apellido.");
  if (words.some((w) => [...w].length < 2)) return fail("short", "Escribe tu nombre completo, sin iniciales.");

  const lower = value.toLocaleLowerCase("es");
  const looksFake =
    /(\p{L})\1\1/u.test(lower) || //            "aaa", "Juaaan"
    /(\p{L}{2,3})\1{2,}/u.test(lower) || //     "jajaja", "nanana"
    words.some((w) => !HAS_VOWEL.test(w)) || // "Bcdfg"
    words.some((w) => FIVE_CONSONANTS.test(w)) || // "Sdfghj"
    words.some((w) => JUNK.has(w.toLocaleLowerCase("es")));
  if (looksFake) return fail("fake", "Escribe tu nombre real, por favor.");

  const pretty = words
    .map((w, i) => (i > 0 && PARTICLES.has(w.toLocaleLowerCase("es")) ? w.toLocaleLowerCase("es") : capitalize(w)))
    .join(" ");
  return { ok: true, value: pretty };
}

/**
 * Celular de Perú: 9 dígitos que empiezan con 9. Acepta "+51", espacios y guiones.
 * Devuelve { ok: true, value: "51987654321" } o { ok: false, code, error }.
 */
export function validatePhone(raw) {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("51")) digits = digits.slice(2);
  const fail = (code, error) => ({ ok: false, code, error });

  if (!digits) return fail("empty", "Escribe tu número de WhatsApp.");
  if (digits.length > 9) return fail("long", "El número tiene más de 9 dígitos.");
  if (digits.length < 9) return fail("short", "Faltan dígitos: el celular tiene 9.");
  if (!digits.startsWith("9")) return fail("prefix", "Los celulares en Perú empiezan con 9.");
  if (/^9(\d)\1{7}$/.test(digits) || digits === "987654321" || digits === "912345678") {
    return fail("fake", "Escribe tu número real, por favor.");
  }
  return { ok: true, value: `51${digits}` };
}

/** "51987654321" -> "+51 987 654 321" */
export const formatPhone = (full) => {
  const d = String(full || "").replace(/\D/g, "");
  const local = d.startsWith("51") && d.length === 11 ? d.slice(2) : d;
  return `+51 ${local.replace(/(\d{3})(?=\d)/g, "$1 ")}`;
};

/** Errores que conviene avisar mientras se escribe (los demás, al terminar). */
export const isTypingError = (code) => code === "digits" || code === "chars" || code === "long" || code === "words";

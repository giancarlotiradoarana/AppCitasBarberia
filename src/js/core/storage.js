// Capa de persistencia. Hoy usa localStorage; para pasar a un backend (Supabase, Firebase, etc.)
// solo hay que reemplazar load() y save() manteniendo la misma forma de los datos.

const KEY = "bw:data:v1";
const VERSION = 14;

// Fotos de ejemplo de Unsplash (uso libre). Se pueden reemplazar desde el admin.
const unsplash = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=70`;

const CATEGORIES = [
  { id: "c-cortes", name: "Cortes", icon: "✂️", image: unsplash("photo-1599351431202-1e0f0137899a") },
  { id: "c-barba", name: "Barba y cejas", icon: "🧔", image: unsplash("photo-1599011176306-4a96f1516d4d") },
  { id: "c-disenos", name: "Diseños y color", icon: "🔥", image: unsplash("photo-1605497788044-5a32c7078486") },
  { id: "c-facial", name: "Facial", icon: "✨", image: unsplash("photo-1640870071070-5cc384c49885") },
];

// [categoría, nombre, precio, precio máximo (rango) o null, duración en minutos]
const SERVICES = [
  ["c-cortes", "Corte degradado + cejas + Opcional (detalles)", 25, null, 40],
  ["c-cortes", "Corte clásico + cejas", 25, null, 40],
  ["c-cortes", "Corte tijera adultos", 20, null, 40],
  ["c-cortes", "Corte tijera niños", 20, null, 30],
  ["c-barba", "Corte + barba", 30, null, 60],
  ["c-barba", "Corte + barba + diseño", 30, null, 60],
  ["c-barba", "Pura barba", 15, null, 30],
  ["c-barba", "Cejas + barba", 17, null, 30],
  ["c-barba", "Perfilado de cejas", 7, null, 15],
  ["c-barba", "Remarcadito", 10, null, 20],
  ["c-disenos", "Diseños", 7, null, 15],
  ["c-disenos", "Mechones con tinte", 30, 40, 90],
  ["c-disenos", "Iluminaciones", 60, null, 120],
  ["c-disenos", "Ondulación", 60, null, 120],
  ["c-facial", "Mascarilla facial", 30, null, 30],
].map(([categoryId, name, price, priceMax, duration], i) => ({
  id: `sv-${i + 1}`,
  categoryId,
  name,
  description: "",
  price,
  priceMax,
  duration,
  image: "",
  caption: "",
}));

// Fotos de Pexels (uso libre, sin atribución obligatoria).
const pexels = (id) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=800`;

// Una foto distinta por servicio, en el mismo orden que SERVICES (sin repetir).
// Cada una se eligió por la descripción publicada de la foto.
const SERVICE_IMAGES = [
  unsplash("photo-1599351431202-1e0f0137899a"), // Corte degradado: barbero recortando cabello con navaja
  unsplash("photo-1503951914875-452162b0f3f1"), // Corte clásico: cliente en silla de barbero
  // Corte tijera adultos: imagen elegida por el cliente (Freepik Premium, requiere licencia)
  "https://img.freepik.com/fotos-premium/tijeras-corte-pelo-hombres-peluqueria_158388-4004.jpg",
  unsplash("photo-1521490683712-35a1cb235d1c"), // Corte tijera niños: niño cortándose el pelo (elegida por el cliente)
  unsplash("photo-1599011176306-4a96f1516d4d"), // Corte + barba: barbero recortando barba con tijera
  // Corte + barba + diseño: elegida por el cliente (Unsplash+, requiere suscripción)
  "https://plus.unsplash.com/premium_photo-1661382196658-9f835c21d6e9?auto=format&fit=crop&w=800&q=70",
  unsplash("photo-1517832606299-7ae9b720a186"), // Pura barba: recorte de barba con tijera
  pexels(5568412),  // Cejas + barba: primer plano de recorte de barba
  pexels(32351040), // Perfilado de cejas: detalle de perfilado de rostro
  pexels(11333875), // Remarcadito: primer plano con máquina de contorno
  unsplash("photo-1568339434343-2a640a1a9946"), // Diseños: elegida por el cliente
  // Mechones con tinte: elegida por el cliente (Pinterest, autor y licencia desconocidos)
  "https://i.pinimg.com/736x/e7/1b/42/e71b42fdd7b5e927d19b763902724da1.jpg",
  // Iluminaciones: elegida por el cliente (Pinterest, autor y licencia desconocidos)
  "https://i.pinimg.com/736x/31/84/24/318424cd58829bf99658addbc576f73c.jpg",
  pexels(16466403), // Ondulación: hombre con cabello rizado
  // Mascarilla facial: elegida por el cliente (miniatura de Bing, 474x315; origen y licencia desconocidos)
  "https://tse4.mm.bing.net/th/id/OIP.RxY20NrThe5lsOZv2A7YigHaE7?pid=ImgDetMain",
];
SERVICES.forEach((s, i) => (s.image = SERVICE_IMAGES[i]));

const ALL_SERVICE_IDS = SERVICES.map((s) => s.id);

export const DEFAULTS = {
  version: VERSION,
  settings: {
    businessName: "WENDEADPOOL",
    tagline: "Barbería · Pueblo Nuevo",
    whatsapp: "",
    currency: "S/",
    // La contraseña del admin ya no vive aquí: es la variable ADMIN_PASSWORD de Vercel (ver api/login.js).
    // Horario de atención (se edita en Admin → Horario). days: 0 = domingo … 6 = sábado
    schedule: {
      days: [0, 1, 2, 3, 4, 5, 6],
      blocks: [
        { label: "Mañana", start: "08:00", end: "12:00" },
        { label: "Tarde", start: "12:00", end: "18:00" },
        { label: "Noche", start: "18:00", end: "22:00" },
      ],
      interval: 30,
      daysAhead: 28, // 4 semanas; el cliente las recorre con las flechas < >
    },
    theme: {
      primary: "#f26f1b",
      gradTop: "#f27a22",
      gradMid: "#8a4a2a",
      bg: "#121a2b",
      text: "#f7efe8",
      buttonBg: "#f26f1b",
      buttonText: "#ffffff",
    },
  },
  roles: [
    { id: "r-barber", name: "Barbero", isBarber: true },
    { id: "r-recep", name: "Recepcionista", isBarber: false },
    { id: "r-admin", name: "Administrador", isBarber: false },
  ],
  employees: [
    { id: "e-1", name: "Mateo", roleId: "r-barber", title: "Barbero profesional", photo: "", active: true, serviceIds: ALL_SERVICE_IDS },
    { id: "e-2", name: "Santiago", roleId: "r-barber", title: "Barbero profesional", photo: "", active: true, serviceIds: ALL_SERVICE_IDS },
    { id: "e-3", name: "Andrés", roleId: "r-barber", title: "Barbero profesional", photo: "", active: true, serviceIds: ALL_SERVICE_IDS },
  ],
  categories: CATEGORIES,
  services: SERVICES,
  appointments: [],
};

const clone = (o) => JSON.parse(JSON.stringify(o));

/** Actualiza datos guardados con versiones anteriores sin perder empleados, fotos ni ajustes. */
function migrate(data, base) {
  const from = data.version || 1;
  if (from >= VERSION) return data;
  if (from < 2) {
    // v1 -> v2: categorías, servicios por barbero y moneda en soles
    data.categories = base.categories;
    data.services = base.services; // los servicios de v1 eran de ejemplo
    data.employees = (data.employees || []).map((e) => ({ ...e, serviceIds: e.serviceIds ?? ALL_SERVICE_IDS }));
    data.settings = { ...data.settings, currency: "S/" };
  }
  if (from < 3) {
    // v2 -> v3: imagen por categoría (solo si todavía no tiene una)
    data.categories = (data.categories || []).map((c) => {
      const def = base.categories.find((b) => b.id === c.id);
      return { ...c, image: c.image ?? (def ? def.image : "") };
    });
  }
  if (from < 4) {
    // v3 -> v4: foto propia por servicio (solo si el servicio todavía no tiene una)
    data.services = (data.services || []).map((s) => {
      const def = base.services.find((b) => b.id === s.id);
      return { ...s, image: s.image || (def ? def.image : "") };
    });
  }
  if (from < 12) {
    // v4 -> v12: actualiza las fotos de ejemplo de los servicios.
    // Solo toca URLs de ejemplo; las fotos subidas desde el admin (data:) se conservan.
    data.services = (data.services || []).map((s) => {
      const def = base.services.find((b) => b.id === s.id);
      const isSample = !s.image || /^https:\/\/((images|plus)\.unsplash\.com|images\.pexels\.com|img\.freepik\.com|i\.pinimg\.com|tse\d\.mm\.bing\.net)\//.test(s.image);
      return def && isSample ? { ...s, image: def.image } : s;
    });
  }
  if (from < 13) {
    // v12 -> v13: horario de 8:00 a 22:00. Solo reemplaza el horario de ejemplo anterior,
    // no uno que el dueño haya cambiado desde el admin.
    const sch = data.settings && data.settings.schedule;
    const oldDefault = sch && JSON.stringify(sch.blocks) ===
      JSON.stringify([{ label: "Mañana", start: "09:00", end: "12:00" }, { label: "Tarde", start: "14:00", end: "19:00" }]);
    if (!sch || oldDefault) data.settings = { ...data.settings, schedule: base.settings.schedule };
  }
  if (from < 14) {
    // v13 -> v14: abre de lunes a domingo y muestra 4 semanas.
    // Solo si sigue el horario de ejemplo (lunes a sábado, 7 días visibles).
    const sch = data.settings && data.settings.schedule;
    if (sch && [...sch.days].sort().join() === "1,2,3,4,5,6" && sch.daysAhead === 7) {
      data.settings.schedule = { ...sch, days: [0, 1, 2, 3, 4, 5, 6], daysAhead: 28 };
    }
  }
  data.version = VERSION;
  return data;
}

export function load() {
  const base = clone(DEFAULTS);
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const data = migrate(JSON.parse(raw), base);
    // La contraseña ahora vive en Vercel: se borra la copia vieja que pudiera quedar en el navegador
    if (data.settings && "adminPassword" in data.settings) {
      delete data.settings.adminPassword;
      localStorage.setItem(KEY, JSON.stringify(data));
    }
    return {
      ...base,
      ...data,
      settings: {
        ...base.settings,
        ...data.settings,
        theme: { ...base.settings.theme, ...(data.settings && data.settings.theme) },
      },
    };
  } catch {
    return base;
  }
}

export function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    throw new Error("No hay espacio para guardar. Usa imágenes más pequeñas.");
  }
}

export function reset() {
  localStorage.removeItem(KEY);
}

// Repositorios: único punto de acceso a los datos para las páginas y el admin.
import { load, save } from "./storage.js";
import { toMin } from "./schedule.js";

// Id único también entre dispositivos (la base de datos lo usa como clave)
const uid = () =>
  globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function collection(name) {
  return {
    all: () => load()[name],
    get: (id) => load()[name].find((x) => x.id === id),
    add(item) {
      const data = load();
      const created = { id: uid(), ...item };
      data[name].push(created);
      save(data);
      return created;
    },
    update(id, patch) {
      const data = load();
      const i = data[name].findIndex((x) => x.id === id);
      if (i === -1) return;
      data[name][i] = { ...data[name][i], ...patch };
      save(data);
    },
    remove(id) {
      const data = load();
      data[name] = data[name].filter((x) => x.id !== id);
      save(data);
    },
    /** Sube (-1) o baja (+1) un elemento en el orden de la lista. */
    move(id, dir) {
      const data = load();
      const arr = data[name];
      const i = arr.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      save(data);
    },
  };
}

export const roles = collection("roles");
export const employees = collection("employees");
export const services = collection("services");
export const categories = collection("categories");
export const appointments = collection("appointments");
export const reviews = collection("reviews");

export const settings = {
  get: () => load().settings,
  update(patch) {
    const data = load();
    data.settings = { ...data.settings, ...patch };
    save(data);
  },
  updateTheme(theme) {
    const data = load();
    data.settings.theme = { ...data.settings.theme, ...theme };
    save(data);
  },
};

/** Servicios que ofrece un barbero, agrupados por categoría (en el orden de las categorías). */
export function getMenuForBarber(barberId) {
  const data = load();
  const emp = data.employees.find((e) => e.id === barberId);
  const offered = new Set((emp && emp.serviceIds) || []);
  return data.categories
    .map((category) => ({
      category,
      services: data.services.filter((s) => s.categoryId === category.id && offered.has(s.id)),
    }))
    .filter((g) => g.services.length);
}

/** Una cita ocupa su hora mientras no esté cancelada (pendiente o confirmada). */
export const blocksTime = (a) => a.status !== "cancelled";

/**
 * Rangos ocupados (en minutos) de un barbero en un día.
 * Una reserva ocupa la hora apenas se hace; solo al cancelarla vuelve a quedar libre.
 */
export function getBusy(barberId, dateKey) {
  return load()
    .appointments.filter((a) => a.barberId === barberId && a.date === dateKey && blocksTime(a))
    .map((a) => {
      const start = toMin(a.time);
      return { start, end: start + (Number(a.duration) || 30) };
    });
}

/** Empleados activos cuyo rol está marcado como "barbero". */
export function getBarbers() {
  const data = load();
  const barberRoles = new Set(data.roles.filter((r) => r.isBarber).map((r) => r.id));
  return data.employees.filter((e) => e.active && barberRoles.has(e.roleId));
}

// Traduce entre las columnas de la BD (snake_case) y los objetos que usa la web (camelCase).
// La web mantiene el mismo formato que tenía con localStorage, así que las pantallas no cambian.

const num = (v) => (v === null || v === undefined ? null : Number(v));

export const roleFromDb = (r) => ({ id: r.id, name: r.name, isBarber: r.is_barber });
export const roleToDb = (r, i) => ({ id: r.id, name: r.name, is_barber: !!r.isBarber, position: i });

export const employeeFromDb = (e) => ({
  id: e.id, name: e.name, roleId: e.role_id, title: e.title, photo: e.photo_url,
  active: e.active, serviceIds: e.service_ids || [],
});
export const employeeToDb = (e, i) => ({
  id: e.id, name: e.name, role_id: e.roleId || null, title: e.title || "", photo_url: e.photo || "",
  active: e.active !== false, service_ids: e.serviceIds || [], position: i,
});

export const categoryFromDb = (c) => ({ id: c.id, name: c.name, icon: c.icon, image: c.image_url });
export const categoryToDb = (c, i) => ({ id: c.id, name: c.name, icon: c.icon || "", image_url: c.image || "", position: i });

export const serviceFromDb = (s) => ({
  id: s.id, categoryId: s.category_id, name: s.name, description: s.description, caption: s.caption,
  price: num(s.price), priceMax: num(s.price_max), duration: s.duration, image: s.image_url,
});
export const serviceToDb = (s, i) => ({
  id: s.id, category_id: s.categoryId || null, name: s.name, description: s.description || "", caption: s.caption || "",
  price: Number(s.price) || 0, price_max: s.priceMax ? Number(s.priceMax) : null, duration: Number(s.duration) || 30,
  image_url: s.image || "", position: i,
});

export const appointmentFromDb = (a) => ({
  id: a.id, barberId: a.barber_id, barberName: a.barber_name, serviceId: a.service_id, serviceName: a.service_name,
  price: num(a.price), priceMax: num(a.price_max), duration: a.duration,
  date: a.day, time: String(a.start_time).slice(0, 5),
  clientName: a.client_name, clientPhone: a.client_phone, status: a.status, createdAt: a.created_at,
  reviewToken: a.review_token || null, // solo lo ve el admin: va en el enlace para calificar
});

export const reviewFromDb = (r) => ({
  id: r.id, appointmentId: r.appointment_id, barberId: r.barber_id, barberName: r.barber_name,
  serviceName: r.service_name, clientName: r.client_name, rating: r.rating, mood: r.mood,
  comment: r.comment, createdAt: r.created_at,
});

export function fromDb({ settings, roles = [], employees = [], categories = [], services = [], appointments, reviews }) {
  const data = {
    settings: settings || {},
    roles: roles.map(roleFromDb),
    employees: employees.map(employeeFromDb),
    categories: categories.map(categoryFromDb),
    services: services.map(serviceFromDb),
  };
  if (appointments) data.appointments = appointments.map(appointmentFromDb);
  if (reviews) data.reviews = reviews.map(reviewFromDb);
  return data;
}

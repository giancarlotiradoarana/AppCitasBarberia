// Sección "Opiniones": calificaciones que dejan los clientes desde el enlace que se les envía por WhatsApp.
import { reviews, getBarbers } from "../core/store.js";
import { esc } from "../core/utils.js";
import { confirmDelete, notifySaved } from "./ui.js";

const MOOD = { 1: "😞", 2: "😐", 3: "🙂", 4: "😄", 5: "🤩" };
const stars = (n) => `<span class="stars-txt" aria-label="${n} de 5">${"★".repeat(n)}<span>${"★".repeat(5 - n)}</span></span>`;
const avg = (list) => (list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0);
const fmt = (n) => n.toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Resumen reutilizable (también lo usa el dashboard). */
export function reviewSummary(list = reviews.all()) {
  const byBarber = new Map();
  for (const r of list) {
    const g = byBarber.get(r.barberName) || [];
    g.push(r);
    byBarber.set(r.barberName, g);
  }
  return {
    count: list.length,
    average: avg(list),
    dist: [5, 4, 3, 2, 1].map((n) => ({ n, count: list.filter((r) => r.rating === n).length })),
    barbers: [...byBarber.entries()]
      .map(([name, g]) => ({ name, count: g.length, average: avg(g) }))
      .sort((a, b) => b.average - a.average || b.count - a.count),
  };
}
export { stars, fmt };

let filterBarber = "all";
let filterStars = "all";

export const reviewsSection = {
  title: "Opiniones",
  render(el, refresh) {
    const all = reviews.all();
    const list = all
      .filter((r) => filterBarber === "all" || r.barberName === filterBarber)
      .filter((r) => filterStars === "all" || (filterStars === "low" ? r.rating <= 3 : r.rating === Number(filterStars)));
    const sum = reviewSummary(list);
    const names = [...new Set([...getBarbers().map((b) => b.name), ...all.map((r) => r.barberName)])];

    el.innerHTML = `
      <div class="review-sum">
        <div class="review-sum__avg">
          <strong>${sum.count ? fmt(sum.average) : "—"}</strong>
          ${sum.count ? stars(Math.round(sum.average)) : ""}
          <small>${sum.count} opinión${sum.count === 1 ? "" : "es"}</small>
        </div>
        <ul class="review-sum__dist">
          ${sum.dist.map((d) => `<li><span>${d.n} ★</span><span class="rank__bar"><i style="width:${sum.count ? (d.count / sum.count) * 100 : 0}%"></i></span><span>${d.count}</span></li>`).join("")}
        </ul>
        <ul class="review-sum__barbers">
          ${sum.barbers.map((b) => `<li><span>${esc(b.name)}</span><span><strong>${fmt(b.average)}</strong> ★ · ${b.count}</span></li>`).join("") || "<li>Aún no hay opiniones por barbero.</li>"}
        </ul>
      </div>

      <div class="panel-box">
        <div class="report-head">
          <h3>Opiniones de los clientes</h3>
          <div class="actions">
            <select id="rf-barber" class="mini-select">
              <option value="all">Todos los barberos</option>
              ${names.map((n) => `<option value="${esc(n)}" ${filterBarber === n ? "selected" : ""}>${esc(n)}</option>`).join("")}
            </select>
            <select id="rf-stars" class="mini-select">
              ${[["all", "Todas las estrellas"], ["5", "5 estrellas"], ["4", "4 estrellas"], ["low", "3 o menos (para mejorar)"]].map(([v, l]) => `<option value="${v}" ${filterStars === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="review-list">
          ${list.map((r) => `
            <article class="review-item">
              <header>
                ${stars(r.rating)} ${r.mood ? `<span class="review-item__mood" title="Cómo se sintió">${MOOD[r.mood]}</span>` : ""}
                <time>${new Date(r.createdAt).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" })}</time>
              </header>
              <p class="review-item__comment">${r.comment ? esc(r.comment) : '<span class="review-item__none">Sin comentario</span>'}</p>
              <footer>
                <span><strong>${esc(r.clientName)}</strong> · ${esc(r.serviceName)} con ${esc(r.barberName)}</span>
                <button class="btn-danger" type="button" data-del="${r.id}">Eliminar</button>
              </footer>
            </article>`).join("") || `<p class="dash-empty">${all.length ? "No hay opiniones con estos filtros." : "Todavía no hay opiniones. Cuando una cita pase, pulsa «Pedir calificación» en Reservas."}</p>`}
        </div>
      </div>`;

    el.querySelector("#rf-barber").onchange = (e) => { filterBarber = e.target.value; refresh(); };
    el.querySelector("#rf-stars").onchange = (e) => { filterStars = e.target.value; refresh(); };
    el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      const r = reviews.get(b.dataset.del);
      if (!confirmDelete("esta opinión")) return;
      reviews.remove(b.dataset.del);
      refresh();
      notifySaved("Opinión eliminada", r ? `${r.clientName} · ${r.rating} ★` : "");
    }));
  },
};

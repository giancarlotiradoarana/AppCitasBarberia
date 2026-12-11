// Dashboard: resumen del negocio con datos reales de reservas, servicios y barberos.
import { appointments, getBarbers, services, settings } from "../core/store.js";
import { esc, money } from "../core/utils.js";
import { formatTime, formatLongDate, keyToDate, dateKey, WEEKDAYS_SHORT } from "../core/schedule.js";
import { formatPhone } from "../core/validate.js";
import { STATUS } from "./bookings.js";
import { icon } from "./icons.js";
import { reviewSummary, stars, fmt } from "./reviews.js";
import { reviews } from "../core/store.js";

const active = (a) => a.status !== "cancelled";
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/** Ingreso estimado de una cita (en rangos se toma el precio mínimo). */
const revenue = (list) => list.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
/** Igual, pero con el precio máximo de los servicios con rango (ej. S/ 30 - 40). */
const revenueMax = (list) => list.reduce((sum, a) => sum + (Number(a.priceMax) || Number(a.price) || 0), 0);
/** "S/ 45" o, si hay servicios con rango, "S/ 45 - 55". */
const moneyRange = (list) => money(revenue(list), revenueMax(list));

/** Cambio porcentual contra el periodo anterior: "+20%", "-5%" o "Nuevo". */
function change(now, before) {
  if (!before) return now ? "Nuevo" : "Sin cambios";
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? "Sin cambios" : `${p > 0 ? "+" : ""}${p}% vs. 7 días antes`;
}

/** Mini gráfico de barras (los últimos 5 días) para el pie de cada tarjeta. */
const spark = (values) => {
  const max = Math.max(1, ...values);
  return `<span class="spark" aria-hidden="true">${values.map((v) => `<i style="height:${Math.max(15, (v / max) * 100)}%"></i>`).join("")}</span>`;
};

export const dashboard = {
  title: "Dashboard",
  render(el, refresh, go) {
    const now = new Date();
    const today = dateKey(now);
    const all = appointments.all();
    const live = all.filter(active);

    // Semanas: los 7 días que terminan hoy y los 7 anteriores
    const inRange = (a, from, to) => a.date >= dateKey(from) && a.date <= dateKey(to);
    const thisWeek = live.filter((a) => inRange(a, addDays(now, -6), now));
    const lastWeek = live.filter((a) => inRange(a, addDays(now, -13), addDays(now, -7)));
    const perDay = (filterFn, days = 5) =>
      Array.from({ length: days }, (_, i) => dateKey(addDays(now, i - days + 1))).map((k) => live.filter((a) => a.date === k && filterFn(a)).length);

    const todays = live.filter((a) => a.date === today);
    const pending = all.filter((a) => a.status === "pending" && a.date >= today);
    const upcoming = live.filter((a) => a.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const confirmedWeek = thisWeek.filter((a) => a.status === "confirmed");

    const s = settings.get();
    const user = "Administrador";

    // ---------- Opiniones ----------
    const rv = reviewSummary();
    const weekAgo = addDays(now, -7).toISOString();
    const lastLow = reviews.all().find((r) => r.rating <= 3 && r.createdAt >= weekAgo); // ya vienen ordenadas, la más reciente primero

    // ---------- Caja de hoy ----------
    // Una cita "ya atendida" es la que empezó antes de esta hora; el resto es lo que falta por cobrar.
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const doneToday = todays.filter((a) => a.time <= nowHHMM);
    const restToday = todays.filter((a) => a.time > nowHHMM);
    const todayTotal = revenue(todays);
    const progress = todayTotal ? Math.round((revenue(doneToday) / todayTotal) * 100) : 0;
    const perBarberToday = getBarbers()
      .map((b) => ({ name: b.name, list: todays.filter((a) => a.barberId === b.id) }))
      .filter((x) => x.list.length)
      .sort((x, y) => revenue(y.list) - revenue(x.list));
    const yesterday = live.filter((a) => a.date === dateKey(addDays(now, -1)));

    // ---------- Tarjetas de cabecera ----------
    const next = upcoming.find((a) => a.date > today || a.time > `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    const hello = now.getHours() < 12 ? "Buenos días" : now.getHours() < 19 ? "Buenas tardes" : "Buenas noches";

    // ---------- KPIs ----------
    const kpis = [
      { tone: "blue", icon: "calendar", value: thisWeek.length, label: "Reservas (últimos 7 días)", foot: change(thisWeek.length, lastWeek.length), series: perDay(() => true), go: "bookings" },
      { tone: "orange", icon: "alert", value: pending.length, label: "Pendientes por confirmar", foot: pending.length ? "Requieren tu respuesta" : "Todo al día", series: perDay((a) => a.status === "pending"), go: "bookings" },
      { tone: "green", icon: "check", value: confirmedWeek.length, label: "Confirmadas (últimos 7 días)", foot: change(confirmedWeek.length, lastWeek.filter((a) => a.status === "confirmed").length), series: perDay((a) => a.status === "confirmed"), go: "bookings" },
      { tone: "amber", icon: "money", value: moneyRange(thisWeek), label: "Ingresos estimados (7 días)", foot: change(revenue(thisWeek), revenue(lastWeek)), series: Array.from({ length: 5 }, (_, i) => revenue(live.filter((a) => a.date === dateKey(addDays(now, i - 4))))), go: "bookings" },
    ];

    // ---------- Gráfico: reservas de los próximos 7 días por barbero ----------
    const barbers = getBarbers();
    const days = Array.from({ length: 7 }, (_, i) => addDays(now, i));
    const PALETTE = ["#3f51b5", "#f26f1b", "#4caf50", "#ff9800", "#9c27b0", "#00bcd4"];
    const colorOf = (i) => PALETTE[i % PALETTE.length];
    const columns = days.map((d) => {
      const k = dateKey(d);
      return { d, parts: barbers.map((b) => live.filter((a) => a.date === k && a.barberId === b.id).length) };
    });
    const maxCol = Math.max(1, ...columns.map((c) => c.parts.reduce((x, y) => x + y, 0)));
    const ticks = [maxCol, Math.round(maxCol / 2), 0].filter((v, i, arr) => arr.indexOf(v) === i);

    // ---------- Ranking de servicios (últimos 30 días y próximas) ----------
    const since = dateKey(addDays(now, -30));
    const counts = {};
    live.filter((a) => a.date >= since).forEach((a) => (counts[a.serviceId] = (counts[a.serviceId] || 0) + 1));
    const ranking = services.all()
      .map((sv) => ({ sv, n: counts[sv.id] || 0 }))
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);
    const topN = Math.max(1, ...ranking.map((r) => r.n));

    el.innerHTML = `
      <div class="dash-hero">
        <div class="hero-card">
          <div>
            <p class="hero-card__title">${hello}, <strong>${esc(user)}</strong></p>
            <p class="hero-card__sub">Citas para hoy · ${esc(formatLongDate(now))}</p>
          </div>
          <span class="hero-card__num">${todays.length}</span>
        </div>
        <div class="hero-card">
          <div>
            <p class="hero-card__title">Próxima cita</p>
            <p class="hero-card__sub">${next ? `${esc(next.clientName)} · ${esc(next.barberName)} · ${next.date === today ? "hoy" : esc(formatLongDate(keyToDate(next.date)))}` : "No hay citas próximas"}</p>
          </div>
          <span class="hero-card__num">${next ? formatTime(next.time, true) : "—"}</span>
        </div>
      </div>

      <section class="cash">
        <div class="cash__main">
          <span class="cash__icon">${icon("money", 26)}</span>
          <div>
            <p class="cash__label">Caja de hoy</p>
            <p class="cash__total">${moneyRange(todays)}</p>
            <p class="cash__sub">${todays.length} cita${todays.length === 1 ? "" : "s"} · ${change(todayTotal, revenue(yesterday)).replace("7 días antes", "ayer")}</p>
          </div>
        </div>
        <div class="cash__split">
          <div class="cash__part cash__part--done">
            <small>Ya atendido</small>
            <strong>${moneyRange(doneToday)}</strong>
            <span>${doneToday.length} cita${doneToday.length === 1 ? "" : "s"}</span>
          </div>
          <div class="cash__part">
            <small>Por atender</small>
            <strong>${moneyRange(restToday)}</strong>
            <span>${restToday.length} cita${restToday.length === 1 ? "" : "s"}</span>
          </div>
          <div class="cash__bar" role="progressbar" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100" aria-label="Avance del día"><i style="width:${progress}%"></i></div>
        </div>
        <div class="cash__barbers">
          <small>Por barbero</small>
          ${perBarberToday.length ? `<ul>${perBarberToday.map((x) => `<li><span>${esc(x.name)}</span><span>${x.list.length} · <strong>${moneyRange(x.list)}</strong></span></li>`).join("")}</ul>` : `<p>Sin citas hoy</p>`}
        </div>
      </section>

      <div class="kpis">
        ${kpis.map((k) => `
          <button class="kpi kpi--${k.tone}" type="button" data-go="${k.go}">
            <span class="kpi__body">
              <span class="kpi__value">${k.value}</span>
              <span class="kpi__label">${k.label}</span>
              <span class="kpi__icon">${icon(k.icon, 34)}</span>
            </span>
            <span class="kpi__foot"><span>${esc(k.foot)}</span>${spark(k.series)}</span>
          </button>`).join("")}
      </div>

      <div class="dash-grid">
        <section class="dash-panel">
          <header class="dash-panel__head">
            <h3>Próximas reservas</h3>
            <span class="actions">
              <button class="dash-link" type="button" data-go="reports">${icon("chart", 14)} Reportes</button>
              <button class="dash-link" type="button" data-go="bookings">Ver todas ${icon("arrow", 14)}</button>
            </span>
          </header>
          <div class="dash-table">
            <table>
              <thead><tr><th>Cliente</th><th>Servicio</th><th>Barbero</th><th>Día</th><th>Hora</th><th>Estado</th></tr></thead>
              <tbody>${upcoming.slice(0, 8).map((a) => {
                const st = STATUS[a.status] || STATUS.pending;
                const d = keyToDate(a.date);
                return `<tr>
                  <td><span class="dash-client">${esc(a.clientName)}</span>${a.clientPhone ? `<small>${esc(formatPhone(a.clientPhone))}</small>` : ""}</td>
                  <td>${esc(a.serviceName)}</td>
                  <td>${esc(a.barberName)}</td>
                  <td>${a.date === today ? "<strong>Hoy</strong>" : `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()}`}</td>
                  <td>${formatTime(a.time, true)}</td>
                  <td><span class="tag" style="color:${st.color};border-color:${st.color}">${st.label}</span></td>
                </tr>`;
              }).join("") || `<tr><td colspan="6" class="dash-empty">Todavía no hay reservas próximas. Cuando un cliente reserve, aparecerá aquí.</td></tr>`}</tbody>
            </table>
          </div>
        </section>

        <section class="dash-panel">
          <header class="dash-panel__head"><h3>Agenda de los próximos 7 días</h3></header>
          ${barbers.length ? `<ul class="legend">${barbers.map((b, i) => `<li><i style="background:${colorOf(i)}"></i>${esc(b.name)}</li>`).join("")}</ul>` : ""}
          <div class="chart" role="img" aria-label="Reservas por día y barbero en los próximos 7 días">
            <div class="chart__axis">${ticks.map((t) => `<span>${t}</span>`).join("")}</div>
            <div class="chart__cols">
              ${columns.map((c) => {
                const total = c.parts.reduce((x, y) => x + y, 0);
                return `<div class="chart__col" title="${total} reserva${total === 1 ? "" : "s"}">
                  <div class="chart__bar">${c.parts.map((n, i) => (n ? `<i style="height:${(n / maxCol) * 100}%;background:${colorOf(i)}"></i>` : "")).join("")}</div>
                  <span class="chart__label">${dateKey(c.d) === today ? "Hoy" : WEEKDAYS_SHORT[c.d.getDay()]}</span>
                </div>`;
              }).join("")}
            </div>
          </div>
        </section>

        <section class="dash-panel">
          <header class="dash-panel__head"><h3>Servicios más pedidos</h3><small>Últimos 30 días</small></header>
          ${ranking.length ? `<ol class="rank">${ranking.map((r) => `
            <li>
              <span class="rank__name">${esc(r.sv.name)}</span>
              <span class="rank__bar"><i style="width:${(r.n / topN) * 100}%"></i></span>
              <span class="rank__n">${r.n}</span>
            </li>`).join("")}</ol>` : `<p class="dash-empty">Aún no hay suficientes reservas para mostrar el ranking.</p>`}
        </section>

        <section class="dash-panel">
          <header class="dash-panel__head">
            <h3>Opiniones de clientes</h3>
            <button class="dash-link" type="button" data-go="reviews">Ver todas ${icon("arrow", 14)}</button>
          </header>
          ${rv.count ? `
            <div class="dash-rating">
              <strong>${fmt(rv.average)}</strong>
              <div>${stars(Math.round(rv.average))}<small>${rv.count} opinión${rv.count === 1 ? "" : "es"}</small></div>
            </div>
            <ul class="health">${rv.barbers.slice(0, 4).map((b) => `<li><span style="flex:1">${esc(b.name)}</span><strong>${fmt(b.average)} ★</strong><small style="color:var(--muted)">(${b.count})</small></li>`).join("")}</ul>
            ${lastLow ? `<p class="dash-alert">${icon("alert", 14)} Última opinión baja: ${lastLow.rating} ★ de ${esc(lastLow.clientName)}${lastLow.comment ? ` — “${esc(lastLow.comment.slice(0, 80))}${lastLow.comment.length > 80 ? "…" : ""}”` : ""}</p>` : ""}`
          : `<p class="dash-empty">Aún no hay opiniones. Cuando una cita pase, pulsa «Pedir calificación» en Reservas.</p>`}
        </section>

        <section class="dash-panel">
          <header class="dash-panel__head"><h3>Estado del negocio</h3></header>
          <ul class="health">
            <li class="${s.whatsapp ? "ok" : "warn"}">${icon(s.whatsapp ? "check" : "alert", 16)} WhatsApp del negocio ${s.whatsapp ? `configurado (${esc(formatPhone(s.whatsapp))})` : "sin configurar"}
              ${s.whatsapp ? "" : `<button class="dash-link" type="button" data-go="business">Configurar</button>`}</li>
            <li class="${barbers.length ? "ok" : "warn"}">${icon(barbers.length ? "check" : "alert", 16)} ${barbers.length} barbero${barbers.length === 1 ? "" : "s"} activo${barbers.length === 1 ? "" : "s"}
              ${barbers.length ? "" : `<button class="dash-link" type="button" data-go="staff">Agregar</button>`}</li>
            <li class="${barbers.every((b) => b.photo) ? "ok" : "warn"}">${icon(barbers.every((b) => b.photo) ? "check" : "alert", 16)} ${barbers.filter((b) => !b.photo).length ? `${barbers.filter((b) => !b.photo).length} barbero(s) sin foto` : "Todos los barberos tienen foto"}
              ${barbers.every((b) => b.photo) ? "" : `<button class="dash-link" type="button" data-go="staff">Subir</button>`}</li>
            <li class="ok">${icon("check", 16)} ${services.all().length} servicios publicados</li>
          </ul>
        </section>
      </div>`;

    el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
  },
};

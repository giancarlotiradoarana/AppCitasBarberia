import { settings, getBusy } from "../core/store.js";
import { esc, formatDuration, fitText } from "../core/utils.js";
import { getDays, getSlots, formatTime, formatLongDate, formatMonth, openDaysLabel, keyToDate, dateKey, nextFreeTime, WEEKDAYS_SHORT } from "../core/schedule.js";
import { initParticles } from "./particles.js";

const $ = (id) => document.getElementById(id);
let particlesStarted = false;
let refreshTimer = null;
let state = { dateKey: null, time: null };

function renderSummary(barber, service, onChangeBarber) {
  const photo = barber.photo
    ? `<img class="mybarber__photo" src="${barber.photo}" alt="" />`
    : `<div class="mybarber__photo">${esc(barber.name.charAt(0).toUpperCase())}</div>`;
  $("dt-summary").innerHTML = `
    ${photo}
    <div class="mybarber__info"><small>${esc(service.name)} · ${formatDuration(service.duration)}</small><strong>${esc(barber.name)}</strong></div>
    <button class="mybarber__change" id="dt-change" type="button">Cambiar</button>`;
  fitText($("dt-summary").querySelector("strong"));
  $("dt-change").onclick = onChangeBarber;
}

function renderDays(days) {
  $("dt-days").innerHTML = days
    .map((d) => {
      const sel = d.key === state.dateKey;
      return `<button class="dt-day${sel ? " is-selected" : ""}" type="button" data-day="${d.key}" role="radio" aria-checked="${sel}" ${d.open ? "" : "disabled"} aria-label="${formatLongDate(d.date)}${d.open ? "" : " (cerrado)"}">
        <small>${WEEKDAYS_SHORT[d.date.getDay()]}</small><strong>${d.date.getDate()}</strong>
      </button>`;
    })
    .join("");
}

/** nextDay: { key, label } del próximo día con horas libres, para ofrecerlo si este ya no tiene. */
function renderSlots(groups, { isToday, nextDay }) {
  const hasAny = groups.some((g) => g.slots.some((s) => s.available));
  if (!hasAny) {
    const allPast = isToday && groups.every((g) => g.slots.every((s) => s.reason === "past"));
    $("dt-slots").innerHTML = `
      <div class="dt-empty">
        ${allPast ? "Por hoy ya cerramos la agenda. 🌙" : "No quedan horas libres este día."}
        ${nextDay ? `<br /><button class="dt-next" type="button" data-goto="${nextDay.key}">Ver ${esc(nextDay.label)} →</button>` : "<br />Prueba con otro día."}
      </div>`;
    return;
  }
  $("dt-slots").innerHTML = groups
    .map((g) => {
      // Turno que ya terminó hoy: un mensaje corto en vez de una lista de horas tachadas
      if (isToday && g.slots.every((s) => s.reason === "past")) {
        return `<div class="dt-block">
          <h3 class="dt-block__title">${esc(g.label)}</h3>
          <p class="dt-over">🕒 Este horario ya pasó por hoy.</p>
        </div>`;
      }
      return `
      <div class="dt-block">
        <h3 class="dt-block__title">${esc(g.label)}</h3>
        <div class="dt-times" role="radiogroup" aria-label="${esc(g.label)}">
          ${g.slots
            .map((s) => {
              const sel = s.time === state.time;
              const taken = s.reason === "taken";
              const past = s.reason === "past";
              const label = s.available ? "" : `aria-label="${formatTime(s.time, true)} (${taken ? "ocupado" : "ya pasó"})"`;
              return `<button class="dt-time${sel ? " is-selected" : ""}${taken ? " is-taken" : ""}${past ? " is-past" : ""}" type="button" data-time="${s.time}" data-reason="${s.reason || ""}" role="radio" aria-checked="${sel}" ${s.available ? "" : 'aria-disabled="true"'} ${label}>
                <span class="dt-time__hour">${formatTime(s.time)}</span>${taken ? '<span class="dt-time__tag">OCUPADO</span>' : ""}
              </button>`;
            })
            .join("")}
        </div>
      </div>`;
    })
    .join("");
}

let toastTimer = null;
function toast(text) {
  const el = $("dt-toast");
  el.textContent = text;
  el.hidden = false;
  el.classList.remove("is-in");
  void el.offsetWidth;
  el.classList.add("is-in");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 4500);
}

export function initDatetime({ barber, service, current, onChangeBarber, onContinue }) {
  if (!particlesStarted) {
    particlesStarted = true;
    initParticles($("particles-datetime"), () => $("view-datetime").classList.contains("is-active"));
  }

  const schedule = settings.get().schedule;
  const days = getDays(schedule);
  const slotsFor = (key) =>
    getSlots({ schedule, date: keyToDate(key), duration: service.duration, busy: getBusy(barber.id, key) });
  const isFree = (key, time) => slotsFor(key).some((g) => g.slots.some((s) => s.time === time && s.available));
  const hasFree = (key) => slotsFor(key).some((g) => g.slots.some((s) => s.available));

  // Conserva la elección anterior solo si sigue siendo válida
  state = { dateKey: null, time: null };
  if (current && current.date && days.some((d) => d.key === current.date && d.open)) {
    state.dateKey = current.date;
    if (current.time && isFree(current.date, current.time)) state.time = current.time;
  }
  // Por defecto: el primer día abierto que tenga horas libres
  if (!state.dateKey) {
    const first = days.find((d) => d.open && hasFree(d.key));
    state.dateKey = (first || days.find((d) => d.open) || {}).key || null;
  }

  // Semanas de 7 días: la que contiene el día elegido
  const PER_PAGE = 7;
  const pages = Math.max(1, Math.ceil(days.length / PER_PAGE));
  let page = Math.max(0, Math.floor(days.findIndex((d) => d.key === state.dateKey) / PER_PAGE));
  const pageDays = () => days.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);

  // Próximo día (después de `afterKey`) con horas libres: { key, label: "mañana" | "el sábado 12" }
  const nextAvailableDay = (afterKey = state.dateKey) => {
    const d = days.find((x) => x.key > afterKey && x.open && hasFree(x.key));
    if (!d) return null;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const label = d.key === dateKey(tomorrow) ? "mañana" : `el ${formatLongDate(d.date).replace(/ de \S+$/, "")}`;
    return { key: d.key, label };
  };

  const goToDay = (key) => {
    const i = days.findIndex((d) => d.key === key);
    if (i < 0) return;
    page = Math.floor(i / PER_PAGE);
    state.dateKey = key;
    state.time = null;
    $("dt-toast").hidden = true;
    renderAll();
    if (window.gsap) gsap.from(".dt-time, .dt-block", { opacity: 0, y: 10, duration: 0.3, stagger: 0.015, ease: "power2.out" });
  };

  const updateFooter = () => {
    $("dt-continue").disabled = !(state.dateKey && state.time);
    $("dt-picked").textContent = state.dateKey
      ? `${formatLongDate(keyToDate(state.dateKey))}${state.time ? " · " + formatTime(state.time, true) : ""}`
      : "";
  };

  const renderAll = () => {
    const shown = pageDays();
    // Mes del día elegido, o el de la semana visible si no hay ninguno
    const ref = state.dateKey ? keyToDate(state.dateKey) : shown[0] && shown[0].date;
    $("dt-month").textContent = ref ? formatMonth(ref) : "";
    renderDays(shown);
    $("dt-prev").disabled = page === 0;
    $("dt-next").disabled = page >= pages - 1;
    if (state.dateKey) {
      const isToday = state.dateKey === dateKey(new Date());
      renderSlots(slotsFor(state.dateKey), { isToday, nextDay: nextAvailableDay(state.dateKey) });
    } else $("dt-slots").innerHTML = `<p class="dt-empty">No hay días disponibles por ahora.</p>`;
    updateFooter();
  };

  renderSummary(barber, service, onChangeBarber);
  $("dt-open").textContent = openDaysLabel(schedule.days);
  renderAll();

  $("dt-days").onclick = (e) => {
    const btn = e.target.closest("[data-day]");
    if (!btn || btn.disabled || btn.dataset.day === state.dateKey) return;
    state.dateKey = btn.dataset.day;
    state.time = null;
    renderAll();
    if (window.gsap) gsap.from(".dt-time, .dt-empty", { opacity: 0, y: 10, duration: 0.3, stagger: 0.02, ease: "power2.out" });
  };

  // Cambiar de semana: elige el primer día abierto de la nueva semana
  const goWeek = (dir) => {
    const next = page + dir;
    if (next < 0 || next >= pages) return;
    page = next;
    const firstOpen = pageDays().find((d) => d.open && hasFree(d.key)) || pageDays().find((d) => d.open);
    state.dateKey = firstOpen ? firstOpen.key : null;
    state.time = null;
    renderAll();
    if (window.gsap) {
      gsap.from(".dt-day", { opacity: 0, x: dir * 24, duration: 0.3, stagger: 0.025, ease: "power2.out" });
      gsap.from(".dt-time, .dt-empty", { opacity: 0, y: 10, duration: 0.3, stagger: 0.015, ease: "power2.out" });
    }
  };
  $("dt-prev").onclick = () => goWeek(-1);
  $("dt-next").onclick = () => goWeek(1);

  // Deslizar la tira de días en el móvil también cambia de semana
  let startX = null;
  $("dt-days").ontouchstart = (e) => (startX = e.touches[0].clientX);
  $("dt-days").ontouchend = (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) goWeek(dx < 0 ? 1 : -1);
  };

  $("dt-slots").onclick = (e) => {
    // "Ver mañana →" cuando el día ya no tiene horas
    const go = e.target.closest("[data-goto]");
    if (go) return goToDay(go.dataset.goto);

    const btn = e.target.closest("[data-time]");
    if (!btn) return;

    // Hora no disponible: explicar por qué y sugerir la siguiente libre
    if (btn.getAttribute("aria-disabled") === "true") {
      const hour = formatTime(btn.dataset.time, true);
      const next = nextFreeTime(slotsFor(state.dateKey));
      // "p. m." ya termina en punto: no se agrega otro al final
      const tip = next ? ` La próxima hora libre es ${formatTime(next, true)}` : nextAvailableDay() ? ` Hoy ya no quedan horas: prueba ${nextAvailableDay().label}.` : "";
      toast(btn.dataset.reason === "past" ? `⏰ Las ${hour} ya pasaron.${tip}` : `🚫 Las ${hour} ya están ocupadas.${tip}`);
      btn.classList.remove("shake");
      void btn.offsetWidth;
      btn.classList.add("shake");
      return;
    }

    $("dt-toast").hidden = true;
    state.time = btn.dataset.time;
    $("dt-slots").querySelectorAll(".dt-time").forEach((b) => {
      const sel = b === btn;
      b.classList.toggle("is-selected", sel);
      b.setAttribute("aria-checked", sel);
    });
    updateFooter();
    if (window.gsap) gsap.fromTo(btn, { scale: 0.92 }, { scale: 1, duration: 0.3, ease: "back.out(3)" });
  };

  $("dt-continue").onclick = () => {
    if (!state.dateKey || !state.time) return;
    // Revalida: si el cliente dejó la pantalla abierta, la hora pudo pasar
    if (!isFree(state.dateKey, state.time)) {
      toast(`⏰ Las ${formatTime(state.time, true)} ya no están disponibles. Elige otra hora.`);
      state.time = null;
      renderAll();
      return;
    }
    onContinue({ date: state.dateKey, time: state.time });
  };

  // Refresca cada minuto mientras la pantalla está abierta, para que las horas pasadas se vayan cerrando
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (!$("view-datetime").classList.contains("is-active")) return clearInterval(refreshTimer);
    if (state.time && !isFree(state.dateKey, state.time)) {
      toast(`⏰ Las ${formatTime(state.time, true)} ya pasaron. Elige otra hora.`);
      state.time = null;
    }
    renderAll();
  }, 60 * 1000);

  if (window.gsap) {
    gsap.from("#dt-summary, #view-datetime .services__title, .dt-head", { opacity: 0, y: 16, duration: 0.45, stagger: 0.08, ease: "power3.out" });
    gsap.from(".dt-day", { opacity: 0, y: 14, duration: 0.4, stagger: 0.04, ease: "power3.out", delay: 0.15 });
  }
}

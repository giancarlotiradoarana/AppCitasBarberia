// Pantalla "Califica tu visita": la abre el cliente desde el enlace que le envía el negocio por WhatsApp.
import { formatTime, formatLongDate, keyToDate } from "../core/schedule.js";
import { esc } from "../core/utils.js";

const $ = (id) => document.getElementById(id);
const code = new URLSearchParams(location.search).get("c") || "";

const STAR_TEXT = ["", "Malo", "Regular", "Bueno", "Muy bueno", "¡Excelente!"];
const MOODS = [
  [1, "😞", "Mal"],
  [2, "😐", "Normal"],
  [3, "🙂", "Bien"],
  [4, "😄", "Feliz"],
  [5, "🤩", "Encantado"],
];
const STAR_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';

const state = { rating: 0, mood: null };

function showOnly(id) {
  ["rv-loading", "rv-form", "rv-done"].forEach((x) => ($(x).hidden = x !== id));
}

function done(icon, title, text, again = true) {
  $("rv-done-icon").textContent = icon;
  $("rv-done-title").textContent = title;
  $("rv-done-text").textContent = text;
  document.querySelector(".review__again").hidden = !again;
  showOnly("rv-done");
}

function renderStars() {
  $("rv-stars").innerHTML = [1, 2, 3, 4, 5]
    .map((n) => `<button type="button" class="star${n <= state.rating ? " is-on" : ""}" data-n="${n}" role="radio" aria-checked="${n === state.rating}" aria-label="${n} estrella${n === 1 ? "" : "s"}">${STAR_SVG}</button>`)
    .join("");
  $("rv-stars-label").textContent = state.rating ? STAR_TEXT[state.rating] : "Toca una estrella";
  $("rv-send").disabled = !state.rating;
}

function renderMoods() {
  $("rv-moods").innerHTML = MOODS.map(([n, emoji, label]) =>
    `<button type="button" class="mood${state.mood === n ? " is-on" : ""}" data-m="${n}" role="radio" aria-checked="${state.mood === n}"><span aria-hidden="true">${emoji}</span>${esc(label)}</button>`
  ).join("");
}

async function start() {
  if (!/^[a-f0-9]{20,64}$/.test(code)) {
    return done("🔗", "Enlace no válido", "Revisa que hayas abierto el enlace completo que te enviamos por WhatsApp.", true);
  }
  let info;
  try {
    const res = await fetch(`/api/review?c=${encodeURIComponent(code)}`);
    info = await res.json().catch(() => ({}));
    if (!res.ok) return done("🔗", "Enlace no válido", info.error || "No encontramos esta cita.");
  } catch {
    return done("📶", "Sin conexión", "Revisa tu internet y vuelve a abrir el enlace.", false);
  }
  if (info.alreadyRated) return done("💈", "¡Ya nos calificaste!", "Gracias por tu opinión. Nos ayuda a mejorar cada día.");

  // Datos de la cita
  $("rv-hello").textContent = `¡Hola, ${info.clientName}!`;
  const day = formatLongDate(keyToDate(info.date));
  $("rv-detail").textContent = `${info.serviceName} con ${info.barberName} · ${day.charAt(0).toUpperCase() + day.slice(1)}, ${formatTime(info.time, true)}`;
  if (info.barberPhoto) {
    $("rv-photo").src = info.barberPhoto;
    $("rv-photo").alt = info.barberName;
    $("rv-photo").hidden = false;
  } else {
    $("rv-initial").textContent = (info.barberName || "?").charAt(0).toUpperCase();
    $("rv-initial").hidden = false;
  }

  renderStars();
  renderMoods();
  showOnly("rv-form");

  $("rv-stars").onclick = (e) => {
    const b = e.target.closest("[data-n]");
    if (!b) return;
    state.rating = Number(b.dataset.n);
    renderStars();
    $("rv-stars").classList.remove("pop");
    void $("rv-stars").offsetWidth;
    $("rv-stars").classList.add("pop");
  };
  $("rv-moods").onclick = (e) => {
    const b = e.target.closest("[data-m]");
    if (!b) return;
    const n = Number(b.dataset.m);
    state.mood = state.mood === n ? null : n; // tocar de nuevo la deselecciona
    renderMoods();
  };
  $("rv-comment").oninput = (e) => ($("rv-count").textContent = e.target.value.length);

  $("rv-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!state.rating) return;
    const btn = $("rv-send");
    const label = btn.querySelector("span");
    btn.disabled = true;
    label.textContent = "Enviando…";
    $("rv-error").hidden = true;
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ c: code, rating: state.rating, mood: state.mood, comment: $("rv-comment").value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409 && /Ya calificaste/.test(data.error || "")) return done("💈", "¡Ya nos calificaste!", "Gracias por tu opinión.");
        throw new Error(data.error || "No se pudo enviar. Inténtalo de nuevo.");
      }
      const happy = state.rating >= 4;
      done(happy ? "🙌" : "🙏", "¡Gracias por tu opinión!",
        happy ? `Nos alegra que te haya gustado. ¡Te esperamos pronto!` : "Lo tendremos en cuenta para mejorar. ¡Gracias por decírnoslo!");
    } catch (ex) {
      $("rv-error").textContent = ex instanceof TypeError ? "Sin conexión. Revisa tu internet e inténtalo de nuevo." : ex.message;
      $("rv-error").hidden = false;
      btn.disabled = false;
      label.textContent = "Enviar calificación";
    }
  };
}

start();

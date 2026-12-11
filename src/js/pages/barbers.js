import { getBarbers, settings } from "../core/store.js";
import { esc } from "../core/utils.js";
import { initParticles } from "./particles.js";

const $ = (id) => document.getElementById(id);
let barbers = [];
let index = 0;
let stageObserver = null;

function whatsappHelpUrl() {
  const n = (settings.get().whatsapp || "").replace(/\D/g, "");
  return n ? `https://wa.me/${n}` : "#";
}

function renderPicker() {
  $("picker").innerHTML = barbers
    .map((b, i) => `<button class="picker__num${i === index ? " is-active" : ""}" data-i="${i}" aria-label="Barbero ${esc(b.name)}">${i + 1}</button>`)
    .join("");
}

/**
 * El nombre va en vertical: su largo depende de la altura de la pantalla, no del ancho.
 * En PC la ventana es más baja que un celular, así que se achica hasta caber en el escenario.
 */
function fitVerticalName(tries = 60) {
  const el = $("barber-name");
  const stage = $("stage");
  if (!el || !stage) return;
  if (!stage.clientHeight) {
    // La pantalla aún está oculta: se mide cuando aparezca
    if (tries > 0) requestAnimationFrame(() => fitVerticalName(tries - 1));
    return;
  }
  el.style.fontSize = "";
  const bottom = parseFloat(getComputedStyle(el).bottom) || 0;
  const available = stage.clientHeight - bottom - 28; // margen para que no toque el logo
  let size = parseFloat(getComputedStyle(el).fontSize);
  while (el.offsetHeight > available && size > 18) {
    size -= 2;
    el.style.fontSize = `${size}px`;
  }
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { placeName(); fitVerticalName(); }, 120);
});

/** "★ 4,8 · 32 opiniones" debajo del cargo. Se oculta si el barbero aún no tiene opiniones. */
function renderRating(b) {
  const el = $("barber-rating");
  const r = b.rating;
  if (!r || !r.total) {
    el.hidden = true;
    return;
  }
  const avg = r.average.toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  el.innerHTML = `<b aria-hidden="true">★</b><strong>${avg}</strong> · ${r.total} opinión${r.total === 1 ? "" : "es"}`;
  el.setAttribute("aria-label", `Calificación ${avg} de 5, ${r.total} opinión${r.total === 1 ? "" : "es"}`);
  el.hidden = false;
}

/** El nombre vertical va encima del cargo: si hay calificación, se sube para no tocarlos. */
function placeName(tries = 60) {
  const name = $("barber-name");
  const role = document.querySelector(".stage__role");
  if (!name || !role) return;
  if (!role.offsetHeight) {
    // La pantalla aún está oculta (pasa en PC al cargar): se reintenta cuando aparezca
    if (tries > 0) requestAnimationFrame(() => placeName(tries - 1));
    return;
  }
  name.style.bottom = `${role.offsetHeight + 28}px`;
  fitVerticalName();
}

// Al terminar de cargar las fuentes cambia el alto del cargo: se recoloca el nombre
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placeName());

function renderBarber(animate = true) {
  const b = barbers[index];
  const photo = $("barber-photo");
  const ph = $("barber-placeholder");
  $("barber-name").textContent = b.name;
  $("barber-role").textContent = b.title || "Barbero profesional";
  renderRating(b);
  placeName();
  fitVerticalName(); // vuelve a medir con la nueva posición
  $("watermark").textContent = (settings.get().businessName || "").slice(0, 4);

  if (b.photo) {
    photo.src = b.photo;
    photo.alt = b.name;
    photo.hidden = false;
    ph.hidden = true;
  } else {
    photo.removeAttribute("src");
    photo.hidden = true;
    ph.hidden = false;
    ph.textContent = b.name.charAt(0).toUpperCase();
  }
  renderPicker();

  if (animate && window.gsap) {
    gsap.fromTo([photo, ph], { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: 0.5, ease: "power3.out", overwrite: true });
    gsap.fromTo("#barber-name", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" });
  }
}

let ambientStarted = false;

function startAmbient() {
  if (ambientStarted) return;
  ambientStarted = true;
  initParticles($("particles"), () => $("view-barbers").classList.contains("is-active"));
  // Texto de fondo: va de izquierda a derecha y regresa, muy despacio.
  // GSAP carga con "defer" y puede llegar un poco después: se espera a que esté.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const startWatermark = () =>
    gsap.fromTo("#watermark", { xPercent: -12 }, { xPercent: 12, duration: 3.5, ease: "sine.inOut", repeat: -1, yoyo: true });
  if (window.gsap) startWatermark();
  else window.addEventListener("load", () => window.gsap && startWatermark(), { once: true });
}

export function initBarbers({ onContinue }) {
  startAmbient();
  barbers = getBarbers();
  const empty = barbers.length === 0;
  $("barbers-content").style.display = empty ? "none" : "contents";
  $("barbers-empty").hidden = !empty;
  $("help-link").href = whatsappHelpUrl();
  if (empty) return;

  index = Math.min(index, barbers.length - 1);
  renderBarber(false);

  // Si el escenario cambia de alto (ventana de PC, fuentes, imágenes), se vuelve a ajustar el nombre
  if (window.ResizeObserver && !stageObserver) {
    stageObserver = new ResizeObserver(() => placeName());
    stageObserver.observe($("stage"));
  }

  $("picker").onclick = (e) => {
    const btn = e.target.closest("[data-i]");
    if (!btn) return;
    index = Number(btn.dataset.i);
    renderBarber();
  };

  // Deslizar para cambiar de barbero en móvil
  let startX = null;
  const stage = $("stage");
  stage.ontouchstart = (e) => (startX = e.touches[0].clientX);
  stage.ontouchend = (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (Math.abs(dx) < 50) return;
    index = (index + (dx < 0 ? 1 : -1) + barbers.length) % barbers.length;
    renderBarber();
  };

  $("btn-book").onclick = () => onContinue(barbers[index]);
}

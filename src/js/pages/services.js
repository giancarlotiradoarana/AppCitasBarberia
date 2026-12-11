import { getMenuForBarber, getBarbers } from "../core/store.js";
import { esc, money, formatDuration } from "../core/utils.js";
import { initParticles } from "./particles.js";

const $ = (id) => document.getElementById(id);
let selectedId = null;
let particlesStarted = false;

function renderBarber(barber) {
  const photo = barber.photo
    ? `<img class="mybarber__photo" src="${barber.photo}" alt="" />`
    : `<div class="mybarber__photo">${esc(barber.name.charAt(0).toUpperCase())}</div>`;
  $("mybarber").innerHTML = `
    ${photo}
    <div class="mybarber__info"><small>Tu barbero</small><strong>${esc(barber.name)}</strong></div>
    <button class="mybarber__change" id="change-barber" type="button">Cambiar</button>`;
  fitName();
}

/** Reduce el tamaño del nombre hasta que quepa en una sola línea. */
function fitName() {
  const el = document.querySelector(".mybarber__info strong");
  if (!el) return;
  el.style.fontSize = "";
  const box = el.parentElement;
  let size = parseFloat(getComputedStyle(el).fontSize);
  // Si la pantalla aún está oculta no hay medidas: se reintenta al mostrarla
  if (!box.clientWidth) return requestAnimationFrame(fitName);
  while (el.scrollWidth > box.clientWidth && size > 12) {
    size -= 1;
    el.style.fontSize = `${size}px`;
  }
}

function renderList(menu) {
  $("svc-list").innerHTML = menu
    .map(
      ({ category, services: items }) => `
      <h3 class="svc-cat">${category.icon ? `<span>${esc(category.icon)}</span>` : ""}${esc(category.name)}</h3>
      ${items
        .map(
          (s) => `
      <button class="svc${s.id === selectedId ? " is-selected" : ""}" type="button" data-id="${s.id}" role="radio" aria-checked="${s.id === selectedId}">
        <span class="svc__row">
          <span class="svc__radio"></span>
          <span class="svc__info">
            <span class="svc__name">${esc(s.name)}</span>
            ${s.description ? `<span class="svc__desc">${esc(s.description)}</span>` : ""}
          </span>
          <span class="svc__meta">
            <span class="svc__price">${money(s.price, s.priceMax)}</span>
            <span class="svc__time">${formatDuration(s.duration)}</span>
          </span>
        </span>
        ${(s.image || category.image)
          ? `<span class="svc__media"><span class="svc__media-inner">
              <img src="${esc(s.image || category.image)}" alt="" loading="lazy" />
              ${s.caption ? `<span class="svc__caption"><i></i>${esc(s.caption)}</span>` : ""}
            </span></span>`
          : ""}
      </button>`
        )
        .join("")}`
    )
    .join("");
}

function openSheet(currentBarber, onPick) {
  const sheet = $("sheet");
  const list = getBarbers();
  $("sheet-list").innerHTML = list
    .map((b) => `
      <button class="opt${b.id === currentBarber.id ? " is-current" : ""}" type="button" data-id="${b.id}">
        ${b.photo
          ? `<img class="opt__photo" src="${b.photo}" alt="" />`
          : `<span class="opt__photo">${esc(b.name.charAt(0).toUpperCase())}</span>`}
        <span class="opt__name">${esc(b.name)}</span>
      </button>`)
    .join("");

  const close = () => {
    if (window.gsap) {
      gsap.to(".sheet__panel", { yPercent: 100, duration: 0.25, ease: "power2.in" });
      gsap.to(".sheet__backdrop", { opacity: 0, duration: 0.25, onComplete: () => (sheet.hidden = true) });
    } else sheet.hidden = true;
  };

  sheet.querySelectorAll("[data-close]").forEach((el) => (el.onclick = close));
  $("sheet-list").onclick = (e) => {
    const btn = e.target.closest("[data-id]");
    if (!btn) return;
    const picked = list.find((b) => b.id === btn.dataset.id);
    close();
    if (picked && picked.id !== currentBarber.id) onPick(picked);
  };

  sheet.hidden = false;
  if (window.gsap) {
    gsap.fromTo(".sheet__backdrop", { opacity: 0 }, { opacity: 1, duration: 0.25 });
    gsap.fromTo(".sheet__panel", { yPercent: 100 }, { yPercent: 0, duration: 0.35, ease: "power3.out" });
  }
}

/** Muestra en el botón "Continuar" el precio del servicio elegido. */
function updatePrice(list, animate) {
  const el = $("continue-price");
  const s = list.find((x) => x.id === selectedId);
  el.hidden = !s;
  if (!s) return;
  el.textContent = money(s.price, s.priceMax);
  if (animate && window.gsap) gsap.fromTo(el, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: "back.out(2.5)" });
}

export function initServices({ barber, current, onPickBarber, onContinue }) {
  if (!particlesStarted) {
    particlesStarted = true;
    initParticles($("particles-services"), () => $("view-services").classList.contains("is-active"));
  }

  const menu = getMenuForBarber(barber.id);
  const list = menu.flatMap((g) => g.services);
  selectedId = current && list.some((s) => s.id === current.id) ? current.id : null;

  renderBarber(barber);
  renderList(menu);
  $("services-empty").hidden = list.length > 0;
  $("btn-continue").disabled = !selectedId;
  updatePrice(list, false);

  $("change-barber").onclick = () => openSheet(barber, onPickBarber);

  $("svc-list").onclick = (e) => {
    const btn = e.target.closest("[data-id]");
    if (!btn) return;
    if (btn.dataset.id === selectedId) return;
    selectedId = btn.dataset.id;
    const scroller = document.querySelector(".services__scroll");
    const keep = scroller.scrollTop;
    renderList(menu);
    scroller.scrollTop = keep;
    $("btn-continue").disabled = false;
    updatePrice(list, true);

    // La tarjeta elegida arranca cerrada y se despliega
    const card = document.querySelector(`.svc[data-id="${selectedId}"]`);
    const media = card && card.querySelector(".svc__media");
    if (media) {
      card.classList.remove("is-selected");
      void card.offsetHeight;
      card.classList.add("is-selected");
      setTimeout(() => card.scrollIntoView({ behavior: "smooth", block: "nearest" }), 420);
    }
  };

  $("btn-continue").onclick = () => {
    const service = list.find((s) => s.id === selectedId);
    if (service) onContinue(service);
  };

  if (window.gsap) {
    gsap.from(".svc, .svc-cat", { opacity: 0, y: 24, duration: 0.5, stagger: 0.05, ease: "power3.out", delay: 0.1 });
    gsap.from(".mybarber, .services__title", { opacity: 0, y: 16, duration: 0.5, stagger: 0.1, ease: "power3.out" });
  }
}

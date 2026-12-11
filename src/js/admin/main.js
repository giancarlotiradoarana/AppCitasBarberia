import { settings, appointments, employees, getBarbers, services } from "../core/store.js";
import { applyTheme } from "../core/theme.js";
import { esc } from "../core/utils.js";
import { dateKey } from "../core/schedule.js";
import { $ } from "./ui.js";
import { staff, rolesSection, appearance, business } from "./sections.js";
import { dashboard } from "./dashboard.js";
import { servicesSection } from "./catalog.js";
import { scheduleSection } from "./schedule.js";
import { bookingsSection } from "./bookings.js";
import { reportsSection } from "./reports.js";
import { icon } from "./icons.js";
import * as alerts from "./alerts.js";
import { init as initData, refresh as refreshData, onChange as onDataChange, isRemote } from "../core/storage.js";
import { formatTime } from "../core/schedule.js";

// Sesión firmada por el servidor (/api/login). Se guarda solo mientras la pestaña esté abierta.
const SESSION = "bw:admin:token";
const getToken = () => {
  try {
    const t = JSON.parse(sessionStorage.getItem(SESSION));
    return t && t.exp > Date.now() ? t.token : null;
  } catch {
    return null;
  }
};
const saveToken = (data) => sessionStorage.setItem(SESSION, JSON.stringify(data));
const clearToken = () => sessionStorage.removeItem(SESSION);
const root = document.getElementById("admin-root");

const pendingCount = () => {
  const today = dateKey(new Date());
  return appointments.all().filter((a) => a.status === "pending" && a.date >= today).length;
};

// badge: número junto a la opción del menú (como en el diseño de referencia)
const SECTIONS = [
  { id: "dashboard", icon: "grid", ...dashboard },
  { id: "bookings", icon: "calendar", ...bookingsSection, badge: () => ({ n: pendingCount(), tone: "orange" }) },
  { id: "reports", icon: "chart", ...reportsSection },
  { id: "staff", icon: "users", ...staff, badge: () => ({ n: getBarbers().length, tone: "green" }) },
  { id: "roles", icon: "shield", ...rolesSection },
  { id: "services", icon: "scissors", ...servicesSection, badge: () => ({ n: services.all().length, tone: "blue" }) },
  { id: "schedule", icon: "clock", ...scheduleSection },
  { id: "appearance", icon: "droplet", ...appearance },
  { id: "business", icon: "sliders", ...business },
];

function renderLogin() {
  root.innerHTML = `
    <div class="login">
      <form class="login__card" id="login">
        <img class="login__logo" src="../src/icon/logo.png" alt="Barbería Wendeadpool" width="251" height="151" />
        <h1>Administración</h1>
        <p>Ingresa la contraseña para continuar.</p>
        <div class="field">
          <label for="pw">Contraseña</label>
          <div class="pw-field">
            <input type="password" id="pw" name="pw" autocomplete="current-password" autofocus required />
            <button type="button" class="pw-toggle" id="pw-toggle" aria-label="Mostrar contraseña" aria-pressed="false">${icon("eye", 20)}</button>
          </div>
        </div>
        <p id="err" style="color:#e53935;font-size:.85rem;margin-bottom:1rem" hidden></p>
        <button class="btn-a" style="width:100%" type="submit" id="login-btn">Entrar</button>
        <p style="margin-top:1rem;font-size:.8rem"><a href="../" style="color:var(--muted)">← Volver al sitio</a></p>
      </form>
    </div>`;
  // Ojito: muestra u oculta la contraseña sin perder lo escrito ni el foco
  $("#pw-toggle").onclick = () => {
    const input = $("#pw");
    const btn = $("#pw-toggle");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.innerHTML = icon(show ? "eyeOff" : "eye", 20);
    btn.setAttribute("aria-pressed", String(show));
    btn.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  };

  $("#login").onsubmit = async (e) => {
    e.preventDefault();
    const err = $("#err");
    const btn = $("#login-btn");
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = "Verificando…";
    try {
      // La contraseña se valida en el servidor contra la variable ADMIN_PASSWORD de Vercel
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: e.target.pw.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No se pudo iniciar sesión.");
      saveToken(data);
      await enterApp();
    } catch (ex) {
      err.textContent = ex instanceof TypeError || /JSON|Unexpected/.test(ex.message)
        ? "No se pudo conectar con el servidor. Si estás en tu PC, inicia el proyecto con «npx vercel dev»."
        : ex.message;
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = "Entrar";
    }
  };
}

/** Al abrir el admin con una sesión guardada, el servidor confirma que sigue siendo válida. */
async function start() {
  const token = getToken();
  if (!token) return renderLogin();
  try {
    const res = await fetch("/api/session", { headers: { authorization: `Bearer ${token}` } });
    if (res.ok) return enterApp();
  } catch {
    /* sin conexión con el servidor: se pide entrar de nuevo */
  }
  clearToken();
  renderLogin();
}

/** Descarga los datos del negocio (incluidas las citas) con la sesión y abre el panel. */
async function enterApp() {
  root.innerHTML = `<div class="login"><p style="position:relative;color:#fff;font-weight:600">Cargando datos…</p></div>`;
  try {
    await initData({ mode: "admin", token: getToken() });
  } catch (e) {
    clearToken();
    renderLogin();
    if (e.status !== 401) {
      $("#err").textContent = e.message;
      $("#err").hidden = false;
    }
    return;
  }
  applyTheme();
  renderApp();
}

function renderApp(current = "dashboard") {
  const s = settings.get();
  root.innerHTML = `
    <div class="layout">
      <aside class="sidebar" id="sidebar">
        <div class="sidebar__brand">${esc(s.businessName)}</div>
        <div class="profile">
          <span class="profile__avatar">${esc((s.businessName || "A").charAt(0))}</span>
          <span class="profile__info"><strong>Administrador</strong><small>${esc(s.businessName)}</small></span>
        </div>
        <p class="sidebar__caption">Opciones</p>
        <nav class="nav" id="nav"></nav>
        <div class="sidebar__foot nav">
          <button type="button" id="visit">${icon("globe")}<span>Ver sitio</span></button>
          <button type="button" id="logout">${icon("logout")}<span>Salir</span></button>
        </div>
      </aside>
      <div class="sidebar__scrim" id="scrim"></div>

      <div class="shell">
        <header class="topbar-admin">
          <button class="topbar-admin__menu" id="menu" type="button" aria-label="Abrir menú">${icon("menu", 22)}</button>
          <h1 class="topbar-admin__title" id="title"></h1>
          <button class="topbar-admin__sound" id="sound" type="button"></button>
          <button class="topbar-admin__bell" id="bell" type="button" aria-label="Reservas pendientes">
            ${icon("bell", 20)}<span class="bell-badge" id="bell-badge" hidden></span>
          </button>
        </header>
        <main class="main" id="content"></main>
      </div>
      <div class="toasts" id="toasts" aria-live="polite"></div>
    </div>`;

  const closeMenu = () => document.body.classList.remove("menu-open");

  const renderNav = (id) => {
    $("#nav").innerHTML = SECTIONS.map((sec) => {
      const b = sec.badge && sec.badge();
      return `<button type="button" data-s="${sec.id}" class="${sec.id === id ? "is-active" : ""}">
        ${icon(sec.icon)}<span>${sec.title}</span>${b && b.n ? `<em class="badge badge--${b.tone}">${b.n}</em>` : ""}
      </button>`;
    }).join("");
    $("#nav").querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => show(b.dataset.s)));
    const n = pendingCount();
    $("#bell-badge").hidden = !n;
    $("#bell-badge").textContent = n > 9 ? "9+" : n;
  };

  let currentId = current;
  const show = (id) => {
    const sec = SECTIONS.find((x) => x.id === id);
    currentId = id;
    $("#title").textContent = sec.title;
    renderNav(id);
    closeMenu();
    // refresh vuelve a dibujar la sección (y los contadores del menú); go cambia de sección
    sec.render($("#content"), () => show(id), show);
    $("#content").scrollTop = 0;
  };

  $("#menu").onclick = () => document.body.classList.toggle("menu-open");
  $("#scrim").onclick = closeMenu;
  $("#bell").onclick = () => show("bookings");
  $("#visit").onclick = () => (location.href = "../");
  $("#logout").onclick = () => { clearInterval(pollTimer); clearToken(); renderLogin(); };

  // ---------- Alertas de reservas nuevas ----------
  const renderSound = () => {
    const on = alerts.isEnabled();
    const btn = $("#sound");
    btn.classList.toggle("is-on", on);
    btn.innerHTML = `${icon(on ? "volume" : "volumeOff", 20)}<span>${on ? "Alertas activas" : "Activar alertas"}</span>`;
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Toca para desactivar el sonido de reservas nuevas" : "Toca para que suene un aviso con cada reserva nueva";
  };
  $("#sound").onclick = async () => {
    if (alerts.isEnabled()) {
      alerts.disable();
      renderSound();
      return toast({ title: "Alertas desactivadas", body: "Ya no sonará el aviso de reservas nuevas." });
    }
    const r = await alerts.enable(); // el clic desbloquea el audio y suena una vez de prueba
    renderSound();
    const notes = [];
    if (!r.played) notes.push("El navegador bloqueó el sonido: revisa que la pestaña no esté silenciada.");
    if (r.permission === "denied") notes.push("Las notificaciones están bloqueadas para este sitio; actívalas desde el candado de la barra de direcciones.");
    if (r.permission === "unsupported") notes.push("Este navegador no muestra notificaciones del sistema; solo sonará el audio.");
    toast({ title: "Alertas activadas", body: notes.join(" ") || "Sonará este aviso y verás una notificación con cada reserva nueva." });
  };
  renderSound();

  alerts.startWatching({
    onNew(list) {
      renderNav(currentId); // actualiza los contadores del menú y la campana
      list.forEach((a) =>
        toast({
          title: "💈 Nueva reserva",
          body: `${a.clientName} · ${a.serviceName} con ${a.barberName} · ${formatTime(a.time, true)}`,
          action: "Ver",
          onAction: () => show("bookings"),
        })
      );
      // Si está mirando el dashboard o Reservas, se actualiza solo
      if (currentId === "dashboard" || currentId === "bookings") show(currentId);
    },
    onOpen: () => show("bookings"),
  });

  // Con la base de datos: revisa cada 20 s si entraron reservas desde cualquier teléfono
  clearInterval(pollTimer);
  if (isRemote()) {
    pollTimer = setInterval(async () => {
      if (document.hidden || document.querySelector(".modal.is-open")) return; // no interrumpe un formulario abierto
      try {
        await refreshData();
        alerts.checkNow();
      } catch (e) {
        if (e.status === 401) { clearToken(); renderLogin(); }
      }
    }, 20000);
  }
  offDataChange();
  offDataChange = onDataChange((ev) => {
    if (ev.type === "error") toast({ title: "No se pudo guardar", body: ev.message });
  });

  show(location.hash === "#bookings" ? "bookings" : current);
}

let pollTimer = null;
let offDataChange = () => {};

/** Aviso flotante abajo a la derecha. Se cierra solo a los 8 segundos. */
function toast({ title, body, action, onAction }) {
  const box = $("#toasts");
  if (!box) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<div><strong></strong><p></p></div>${action ? '<button type="button" class="toast__act"></button>' : ""}<button type="button" class="toast__x" aria-label="Cerrar">×</button>`;
  el.querySelector("strong").textContent = title;
  el.querySelector("p").textContent = body;
  if (action) {
    const b = el.querySelector(".toast__act");
    b.textContent = action;
    b.onclick = () => { onAction(); el.remove(); };
  }
  el.querySelector(".toast__x").onclick = () => el.remove();
  box.appendChild(el);
  setTimeout(() => el.remove(), 8000);
}

applyTheme();
start();

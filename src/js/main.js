import { applyTheme } from "./core/theme.js";
import { getBarbers } from "./core/store.js";
import { init as initData, refresh as refreshData } from "./core/storage.js";
import { initSplash } from "./pages/splash.js";
import { initBarbers } from "./pages/barbers.js";
import { playLetsGo } from "./pages/letsgo.js";
import { initServices } from "./pages/services.js";
import { initDatetime } from "./pages/datetime.js";
import { initConfirm } from "./pages/confirm.js";

const show = (id) => {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("is-active", v.id === id));
};

// Datos de la reserva en curso (se completarán en las siguientes pantallas)
export const booking = { barber: null, service: null, date: null, time: null };

let navToken = 0; // invalida transiciones automáticas pendientes si el usuario vuelve atrás

function goBarbers() {
  navToken++;
  initBarbers({
    onContinue(barber) {
      booking.barber = barber;
      const token = ++navToken;
      show("view-letsgo");
      playLetsGo(barber.name).then(() => {
        if (token === navToken) goServices();
      });
    },
  });
  show("view-barbers");
  if (window.gsap) gsap.from("#view-barbers", { opacity: 0, duration: 0.5 });
}

function goServices() {
  initServices({
    barber: booking.barber,
    current: booking.service,
    onPickBarber(barber) {
      booking.barber = barber;
      goServices(); // recarga la pantalla con el nuevo barbero
    },
    onContinue(service) {
      booking.service = service;
      goDatetime();
    },
  });
  show("view-services");
  if (window.gsap) gsap.from("#view-services", { opacity: 0, duration: 0.5 });
}

async function goDatetime() {
  // Horas ocupadas al día: otro cliente pudo reservar mientras este elegía
  await refreshData().catch(() => {});
  initDatetime({
    barber: booking.barber,
    service: booking.service,
    current: { date: booking.date, time: booking.time },
    onChangeBarber: goServices, // vuelve a servicios, donde se cambia barbero o servicio
    onContinue({ date, time }) {
      booking.date = date;
      booking.time = time;
      goConfirm();
    },
  });
  show("view-datetime");
  if (window.gsap) gsap.from("#view-datetime", { opacity: 0, duration: 0.5 });
}

function goConfirm() {
  initConfirm({
    barber: booking.barber,
    service: booking.service,
    date: booking.date,
    time: booking.time,
    onEdit: goDatetime,
    onTaken() {
      booking.time = null; // esa hora ya no está libre
      goDatetime();
    },
    onDone() {
      // Reserva enviada: se borra todo para el siguiente cliente
      Object.assign(booking, { barber: null, service: null, date: null, time: null });
      goBarbers();
    },
  });
  show("view-confirm");
  if (window.gsap) gsap.from("#view-confirm", { opacity: 0, duration: 0.5 });
}

// Flechas de volver: cada una regresa al paso anterior sin perder lo ya elegido
document.getElementById("letsgo-back").addEventListener("click", goBarbers);
document.getElementById("services-back").addEventListener("click", goBarbers); // salta "¡Vamos con…!"
document.getElementById("datetime-back").addEventListener("click", goServices);
document.getElementById("confirm-back").addEventListener("click", goDatetime);

// Los datos se piden apenas abre la página, en paralelo con la animación de la portada
const dataReady = initData({ mode: "public" }).catch(() => {});

let leftSplash = false;
async function leaveSplash() {
  if (leftSplash) return;
  leftSplash = true;
  await dataReady; // normalmente ya llegaron durante la portada
  goBarbers();
}

applyTheme();
show("view-splash");
initSplash().then(() => setTimeout(leaveSplash, 700));

// Mientras corre la portada, descarga los datos (barberos, servicios, horas ocupadas) y las fotos
dataReady.then(() => {
  applyTheme(); // colores guardados en la base de datos
  for (const b of getBarbers()) if (b.photo) new Image().src = b.photo;
});
document.getElementById("view-splash").addEventListener("click", leaveSplash);

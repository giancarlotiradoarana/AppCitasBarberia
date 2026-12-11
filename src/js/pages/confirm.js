import { settings, appointments, getBusy } from "../core/store.js";
import { money, formatDuration, fitText } from "../core/utils.js";
import { formatTime, formatLongDate, keyToDate, toMin, isPastDateTime } from "../core/schedule.js";
import { initParticles } from "./particles.js";
import { validateName, validatePhone, formatPhone, isTypingError } from "../core/validate.js";
import { buildBookingMessage, whatsappUrl } from "../core/messages.js";
import { createBooking } from "../core/storage.js";

const $ = (id) => document.getElementById(id);
let particlesStarted = false;

// Antes se recordaba el nombre del último cliente; se borra para que no aparezca en la siguiente reserva
localStorage.removeItem("bw:client-name");

/**
 * Conecta un campo con su validación y sus mensajes.
 * clean: quita lo que no se permite al escribir · format: cómo se ve una vez válido.
 */
function bindField({ input, box, msg, hint, validate, clean, cleanMsg, format, isTypingErr, onChange }) {
  const check = (mode) => {
    const r = validate(input.value);
    const filled = input.value.trim() !== "";
    const show = !r.ok && ((filled && (mode !== "typing" || isTypingErr(r.code))) || mode === "submit");
    box.classList.toggle("is-valid", r.ok);
    box.classList.toggle("is-error", show);
    input.setAttribute("aria-invalid", String(show));
    msg.textContent = r.ok ? "¡Listo!" : show ? r.error : hint;
    onChange(r);
    return r;
  };

  input.oninput = () => {
    const cleaned = clean(input.value);
    if (cleaned !== input.value) {
      const pos = input.selectionStart - (input.value.length - cleaned.length);
      input.value = cleaned;
      input.setSelectionRange(Math.max(0, pos), Math.max(0, pos));
      box.classList.add("is-error");
      msg.textContent = cleanMsg;
      return;
    }
    check("typing");
  };
  input.onblur = () => {
    const r = check("blur");
    if (r.ok) input.value = format(r.value);
  };

  // Siempre empieza vacío: cada reserva es para un cliente nuevo
  const reset = () => {
    input.value = "";
    box.classList.remove("shake");
    check("typing");
  };
  reset();

  const fail = () => {
    box.classList.remove("shake");
    void box.offsetWidth; // reinicia la animación
    box.classList.add("shake");
    input.focus();
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  return { check, fail, reset };
}

/**
 * Abre WhatsApp en otra pestaña sin dejar la página de la reserva.
 * (window.open con "noopener" siempre devuelve null, así que no sirve para saber si se bloqueó.)
 */
function openWhatsApp(url) {
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Si el navegador restaura la página al volver atrás, no debe mostrar los datos del cliente anterior
window.addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  ["cf-name", "cf-phone"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
});

/** ¿Otra reserva ocupó esta hora mientras el cliente decidía? */
function isTaken({ barber, service, date, time }) {
  const start = toMin(time);
  const end = start + (Number(service.duration) || 30);
  return getBusy(barber.id, date).some((b) => start < b.end && b.start < end);
}

export function initConfirm({ barber, service, date, time, onEdit, onTaken, onDone }) {
  if (!particlesStarted) {
    particlesStarted = true;
    initParticles($("particles-confirm"), () => $("view-confirm").classList.contains("is-active"));
  }

  const s = settings.get();
  const number = (s.whatsapp || "").replace(/\D/g, "");
  const hhmm = formatTime(time); // "10:30"
  const ampm = toMin(time) < 12 * 60 ? "A. M." : "P. M.";

  // Encabezado del ticket
  $("cf-barber").textContent = barber.name;
  fitText($("cf-barber"));
  $("cf-time").textContent = hhmm;
  $("cf-ampm").textContent = ampm;
  const photo = $("cf-photo");
  if (barber.photo) {
    photo.src = barber.photo;
    photo.hidden = false;
    $("cf-initial").hidden = true;
  } else {
    photo.removeAttribute("src");
    photo.hidden = true;
    $("cf-initial").hidden = false;
    $("cf-initial").textContent = barber.name.charAt(0).toUpperCase();
  }

  // Detalle
  $("cf-day").textContent = formatLongDate(keyToDate(date));
  $("cf-service").textContent = `${service.name} · ${formatDuration(service.duration)}`;
  $("cf-price").textContent = money(service.price, service.priceMax);

  const nameField = bindField({
    input: $("cf-name"),
    box: $("cf-namebox"),
    msg: $("cf-name-msg"),
    hint: "Solo letras. Así te llamaremos al llegar.",
    validate: validateName,
    clean: (v) => v.replace(/[^\p{L}\p{M} ]/gu, ""),
    cleanMsg: "Solo se permiten letras.",
    format: (v) => v, // validateName ya devuelve "Andrés Pérez"
    isTypingErr: isTypingError,
    onChange: (r) => ($("cf-client").textContent = r.ok ? r.value : "—"),
  });

  const phoneField = bindField({
    input: $("cf-phone"),
    box: $("cf-phonebox"),
    msg: $("cf-phone-msg"),
    hint: "Aquí te llegará la confirmación de tu cita.",
    validate: validatePhone,
    clean: (v) => v.replace(/[^\d ]/g, ""),
    cleanMsg: "Solo se permiten números.",
    format: (v) => formatPhone(v).replace("+51 ", ""), // "987 654 321"
    isTypingErr: (code) => code === "long" || code === "prefix",
    onChange: (r) => ($("cf-client-phone").textContent = r.ok ? formatPhone(r.value) : "—"),
  });

  // Enter en el nombre pasa al teléfono; en el teléfono, cierra el teclado.
  // Ojo: el manejador no debe devolver false, porque eso cancela la tecla y no se puede escribir.
  $("cf-name").onkeydown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    $("cf-phone").focus();
  };
  $("cf-phone").onkeydown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    $("cf-phone").blur();
  };

  const btn = $("cf-confirm");
  btn.classList.remove("is-done");
  btn.disabled = false;
  btn.querySelector("span").textContent = "Confirmar cita";
  $("cf-note").textContent = number
    ? "Te llevaremos a WhatsApp con tu reserva lista para enviar."
    : "⚠️ El negocio aún no configuró su WhatsApp (Admin → Negocio).";

  $("cf-edit").onclick = onEdit;

  btn.onclick = async () => {
    // Después de enviar, el botón sirve para empezar una reserva nueva
    if (btn.classList.contains("is-done")) return onDone();
    if (btn.disabled) return; // evita doble clic mientras se guarda

    const rn = nameField.check("submit");
    const rp = phoneField.check("submit");
    if (!rn.ok) return nameField.fail();
    if (!rp.ok) return phoneField.fail();
    const name = rn.value;
    const phone = rp.value; // "51987654321"
    $("cf-name").value = name;
    $("cf-phone").value = formatPhone(phone).replace("+51 ", "");
    if (!number) {
      alert("Este negocio todavía no tiene un número de WhatsApp configurado.");
      return;
    }
    if (isPastDateTime(date, time)) {
      alert(`Las ${formatTime(time, true)} ya pasaron. Elige otra hora, por favor.`);
      onTaken();
      return;
    }
    if (isTaken({ barber, service, date, time })) {
      alert("Esa hora se acaba de ocupar. Elige otra, por favor.");
      onTaken();
      return;
    }

    const text = buildBookingMessage({ business: s.businessName, barber, service, date, time, name, phone });
    const url = whatsappUrl(number, text);

    // 1) Se guarda en la base de datos. Ahí se revisa de nuevo que la hora siga libre.
    const label = btn.querySelector("span");
    btn.disabled = true;
    label.textContent = "Reservando…";
    try {
      const saved = await createBooking({ barberId: barber.id, serviceId: service.id, date, time, name, phone });
      if (!saved) {
        // Sin servidor (desarrollo local): se guarda en el navegador como antes
        appointments.add({
          barberId: barber.id, barberName: barber.name, serviceId: service.id, serviceName: service.name,
          price: service.price, priceMax: service.priceMax || null, duration: service.duration,
          date, time, clientName: name, clientPhone: phone, status: "pending", createdAt: new Date().toISOString(),
        });
      }
    } catch (e) {
      btn.disabled = false;
      label.textContent = "Confirmar cita";
      if (e.status === 409) {
        alert(e.message); // la hora se ocupó o ya pasó
        return onTaken();
      }
      $("cf-note").textContent = `⚠️ ${e.message || "No se pudo guardar la reserva. Revisa tu conexión e inténtalo de nuevo."}`;
      return;
    }
    btn.disabled = false;

    // 2) Se abre WhatsApp con la reserva lista para enviar
    openWhatsApp(url);

    // Limpia los datos del cliente: la reserva ya quedó guardada y enviada
    nameField.reset();
    phoneField.reset();
    $("cf-name").blur();
    $("cf-phone").blur();

    btn.classList.add("is-done");
    btn.querySelector("span").textContent = "Hacer otra reserva";
    $("cf-note").textContent = `✅ ¡Reserva enviada, ${name}! Si WhatsApp no se abrió, revisa que esté instalado.`;
  };

  if (window.gsap) {
    gsap.from("#view-confirm .services__title", { opacity: 0, y: 16, duration: 0.45, ease: "power3.out" });
    gsap.from(".ticket", { opacity: 0, y: 30, scale: 0.97, duration: 0.6, ease: "power3.out", delay: 0.1 });
    gsap.from(".ticket__time", { opacity: 0, x: -30, duration: 0.6, ease: "power3.out", delay: 0.35 });
    gsap.from(".ticket__photo, .ticket__initial", { opacity: 0, x: 40, duration: 0.6, ease: "power3.out", delay: 0.3 });
    gsap.from(".ticket__rows > div", { opacity: 0, y: 10, duration: 0.35, stagger: 0.07, ease: "power2.out", delay: 0.45 });
  }
}

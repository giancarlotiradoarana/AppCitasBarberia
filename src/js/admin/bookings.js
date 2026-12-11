// Sección "Reservas": citas recibidas desde la app. Toda reserva ocupa su hora; cancelar la libera.
import { appointments, reviews } from "../core/store.js";
import { esc, money, formatDuration } from "../core/utils.js";
import { formatTime, formatLongDate, keyToDate, dateKey, isPastDateTime } from "../core/schedule.js";
import { confirmDelete, notify as toast, notifySaved } from "./ui.js";
import { formatPhone } from "../core/validate.js";
import { buildConfirmationMessage, buildReviewRequestMessage, whatsappUrl } from "../core/messages.js";

export const STATUS = {
  pending: { label: "Pendiente", color: "#f5b942" },
  confirmed: { label: "Confirmada", color: "#25d366" },
  cancelled: { label: "Cancelada", color: "#ff7a7a" },
};

let filter = "upcoming"; // "upcoming" | "all"

/** ¿La cita ya empezó? (solo entonces se puede pedir la calificación) */
const isPast = (a) => isPastDateTime(a.date, a.time);

/** Botón o etiqueta de calificación de una cita. */
function reviewButton(a) {
  const r = reviews.all().find((x) => x.appointmentId === a.id);
  if (r) return `<span class="tag tag--stars" title="${esc(r.comment || "Sin comentario")}">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</span>`;
  if (a.status === "cancelled" || !isPast(a) || !a.clientPhone || !a.reviewToken) return "";
  return `<button class="btn-ghost" data-review="${a.id}">⭐ Pedir calificación</button>`;
}

export const bookingsSection = {
  title: "Reservas",
  render(el, refresh) {
    const today = dateKey(new Date());
    const show = filter;
    const all = [...appointments.all()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const list = show === "upcoming" ? all.filter((a) => a.date >= today && a.status !== "cancelled") : [...all].reverse();

    el.innerHTML = `
      <div class="actions" style="margin-bottom:1rem">
        <button class="${show === "upcoming" ? "btn-a" : "btn-ghost"}" data-filter="upcoming">Próximas</button>
        <button class="${show === "all" ? "btn-a" : "btn-ghost"}" data-filter="all">Todas</button>
      </div>
      <div class="panel-box" style="overflow-x:auto"><table class="tbl-bookings">
        <thead><tr><th>Día y hora</th><th>Cliente</th><th>Barbero</th><th>Servicio</th><th>Estado</th><th></th></tr></thead>
        <tbody>${list.map((a) => {
          const st = STATUS[a.status] || STATUS.pending;
          return `<tr>
            <td><strong>${esc(formatLongDate(keyToDate(a.date)))}</strong><br><span style="color:var(--muted)">${formatTime(a.time, true)}</span></td>
            <td>${esc(a.clientName)}${a.clientPhone ? `<br><span style="color:var(--muted)">${esc(formatPhone(a.clientPhone))}</span>` : ""}</td>
            <td>${esc(a.barberName)}</td>
            <td>${esc(a.serviceName)}<br><span style="color:var(--muted)">${money(a.price, a.priceMax)} · ${formatDuration(a.duration)}</span></td>
            <td><span class="tag" style="color:${st.color};border-color:${st.color}">${st.label}</span></td>
            <td class="actions">
              ${a.status !== "confirmed" && a.status !== "cancelled" ? `<button class="btn-ghost" data-ok="${a.id}">Confirmar${a.clientPhone ? " y avisar" : ""}</button>` : ""}
              ${a.status === "confirmed" && a.clientPhone ? `<button class="btn-ghost" data-resend="${a.id}">Reenviar WhatsApp</button>` : ""}
              ${reviewButton(a)}
              ${a.status !== "cancelled" && !isPast(a) ? `<button class="btn-danger" data-cancel="${a.id}">Cancelar</button>` : ""}
              ${a.status === "cancelled" ? `<button class="btn-danger" data-del="${a.id}">Eliminar</button>` : ""}
            </td>
          </tr>`;
        }).join("") || `<tr><td colspan="6" style="color:var(--muted)">${show === "upcoming" ? "No hay próximas reservas." : "Todavía no hay reservas."}</td></tr>`}</tbody>
      </table></div>
      <p style="color:var(--muted);font-size:.9rem">Cada reserva ocupa su hora apenas se hace (aparece como OCUPADO para ese barbero). Para liberarla, cancela la reserva. "Confirmar y avisar" abre el WhatsApp del cliente con la confirmación lista para enviar. Cuando la cita ya pasó, "Pedir calificación" le envía un enlace para que califique su visita (en "Todas" ves las pasadas).</p>`;

    el.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { filter = b.dataset.filter; refresh(); }));
    // Abre el chat del cliente con la confirmación escrita; el negocio solo pulsa "Enviar"
    const notify = (a) => {
      if (!a || !a.clientPhone) return;
      const url = whatsappUrl(a.clientPhone, buildConfirmationMessage(a));
      if (!window.open(url, "_blank", "noopener")) location.href = url;
    };

    const who = (a) => (a ? `${a.clientName} · ${formatTime(a.time, true)}` : "");

    el.querySelectorAll("[data-ok]").forEach((b) => (b.onclick = () => {
      const a = appointments.get(b.dataset.ok);
      appointments.update(b.dataset.ok, { status: "confirmed" });
      notify(appointments.get(b.dataset.ok)); // dentro del clic, para que el navegador no lo bloquee
      refresh();
      notifySaved("Reserva confirmada", a && a.clientPhone ? `${who(a)} · se abrió WhatsApp para avisarle` : who(a));
    }));
    // Pedir calificación: abre el WhatsApp del cliente con el enlace único de su cita
    el.querySelectorAll("[data-review]").forEach((b) => (b.onclick = () => {
      const a = appointments.get(b.dataset.review);
      if (!a || !a.reviewToken || !a.clientPhone) return;
      const link = new URL(`/calificar/?c=${a.reviewToken}`, location.origin).href;
      const url = whatsappUrl(a.clientPhone, buildReviewRequestMessage(a, link));
      if (!window.open(url, "_blank", "noopener")) location.href = url;
      toast("Se abrió WhatsApp", `Pulsa «Enviar» para pedirle la calificación a ${a.clientName}`, { tone: "info" });
    }));
    el.querySelectorAll("[data-resend]").forEach((b) => (b.onclick = () => {
      const a = appointments.get(b.dataset.resend);
      notify(a);
      toast("WhatsApp abierto", `Confirmación lista para enviar a ${a?.clientName || "el cliente"}`, { tone: "info" });
    }));
    el.querySelectorAll("[data-cancel]").forEach((b) => (b.onclick = () => {
      const a = appointments.get(b.dataset.cancel);
      if (confirm("¿Cancelar esta reserva? La hora quedará libre.")) {
        appointments.update(b.dataset.cancel, { status: "cancelled" });
        refresh();
        notifySaved("Reserva cancelada", `${who(a)} · la hora quedó libre`);
      }
    }));
    el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      const a = appointments.get(b.dataset.del);
      if (confirmDelete("esta reserva")) {
        appointments.remove(b.dataset.del);
        refresh();
        notifySaved("Reserva eliminada", who(a));
      }
    }));
  },
};

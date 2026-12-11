// Sección "Horario": días de atención, turnos, intervalo entre citas y días visibles.
import { settings } from "../core/store.js";
import { esc } from "../core/utils.js";
import { toMin } from "../core/schedule.js";
import { $, notifySaved, warn } from "./ui.js";

const DAYS = [
  [1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"],
];

export const scheduleSection = {
  title: "Horario",
  render(el, refresh) {
    const s = settings.get().schedule;

    el.innerHTML = `
      <form class="panel-box" id="f">
        <h3>Días de atención</h3>
        <div class="actions" style="margin-bottom:1.2rem">
          ${DAYS.map(([d, name]) => `<label class="check" style="width:auto"><input type="checkbox" name="day" value="${d}" ${s.days.includes(d) ? "checked" : ""} /><span>${name}</span></label>`).join("")}
        </div>

        <h3>Turnos</h3>
        <p style="color:var(--muted);font-size:.9rem;margin-bottom:.8rem">Cada turno aparece como un grupo de horas (ej. Mañana, Tarde). Déjalo vacío para quitarlo.</p>
        <div id="blocks">
          ${[...s.blocks, { label: "", start: "", end: "" }].map((b, i) => `
            <div class="grid-3" data-block>
              <div class="field"><label>Nombre</label><input name="label" value="${esc(b.label)}" placeholder="${i === s.blocks.length ? "Nuevo turno (opcional)" : ""}" /></div>
              <div class="field"><label>Desde</label><input name="start" type="time" value="${esc(b.start)}" /></div>
              <div class="field"><label>Hasta</label><input name="end" type="time" value="${esc(b.end)}" /></div>
            </div>`).join("")}
        </div>

        <div class="grid-2">
          <div class="field"><label>Intervalo entre horas (minutos)</label>
            <select name="interval">${[15, 20, 30, 45, 60].map((n) => `<option ${n === s.interval ? "selected" : ""}>${n}</option>`).join("")}</select>
          </div>
          <div class="field"><label>Días que se muestran al cliente</label>
            <input name="daysAhead" type="number" min="1" max="30" value="${s.daysAhead}" required />
          </div>
        </div>
        <p id="err" style="color:#ff7a7a;font-size:.85rem;margin-bottom:.8rem" hidden></p>
        <button class="btn-a" type="submit">Guardar horario</button>
      </form>
      <p style="color:var(--muted);font-size:.9rem">Se ofrecen todas las horas que empiezan antes del cierre (con 22:00 y cada 30 min, la última es 9:30 p. m.). Una hora se bloquea si el barbero ya tiene otra cita en ese momento.</p>`;

    $("#f", el).onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      const err = $("#err", el);
      const days = [...f.querySelectorAll('[name="day"]:checked')].map((c) => Number(c.value));
      const blocks = [...el.querySelectorAll("[data-block]")]
        .map((row) => ({
          label: row.querySelector('[name="label"]').value.trim(),
          start: row.querySelector('[name="start"]').value,
          end: row.querySelector('[name="end"]').value,
        }))
        .filter((b) => b.label || b.start || b.end);

      const bad = blocks.find((b) => !b.label || !b.start || !b.end || toMin(b.start) >= toMin(b.end));
      if (!days.length) return showErr("Elige al menos un día de atención.");
      if (!blocks.length) return showErr("Agrega al menos un turno.");
      if (bad) return showErr(`Revisa el turno "${bad.label || "sin nombre"}": necesita nombre y la hora de inicio debe ser antes que la de fin.`);

      blocks.sort((a, b) => toMin(a.start) - toMin(b.start));
      const daysAhead = Math.min(30, Math.max(1, Number(f.daysAhead.value) || 7));
      settings.update({ schedule: { days, blocks, interval: Number(f.interval.value), daysAhead } });
      refresh();
      const span = `${blocks[0].start} a ${blocks[blocks.length - 1].end}`;
      notifySaved("Horario guardado", `${days.length === 7 ? "Todos los días" : `${days.length} días a la semana`} · ${span}`);

      function showErr(msg) {
        err.textContent = msg;
        err.hidden = false;
        warn("Revisa el horario", msg);
      }
    };
  },
};

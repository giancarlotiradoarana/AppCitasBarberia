// Utilidades de UI compartidas por las secciones del admin.
import { esc } from "../core/utils.js";
import { flush, isRemote, onChange } from "../core/storage.js";

export const $ = (sel, root = document) => root.querySelector(sel);

/** Abre un modal con un formulario. fields: [{name,label,type,value,options,required}] */
export function openForm({ title, fields, onSubmit }) {
  const modal = document.createElement("div");
  modal.className = "modal is-open";
  modal.innerHTML = `
    <form class="modal__card">
      <h3>${esc(title)}</h3>
      ${fields.map(fieldHtml).join("")}
      <p class="form-error" style="color:#ff7a7a;font-size:.85rem;margin-bottom:.8rem" hidden></p>
      <div class="actions">
        <button class="btn-a" type="submit">Guardar</button>
        <button class="btn-ghost" type="button" data-cancel>Cancelar</button>
      </div>
    </form>`;
  document.body.appendChild(modal);

  const close = () => modal.remove();
  modal.addEventListener("click", (e) => e.target === modal && close());
  $("[data-cancel]", modal).onclick = close;

  $("form", modal).onsubmit = async (e) => {
    e.preventDefault();
    const values = {};
    for (const f of fields) {
      const el = e.target.elements[f.name];
      if (f.type === "checklist") values[f.name] = [...e.target.querySelectorAll(`[name="${f.name}"]:checked`)].map((c) => c.value);
      else if (f.type === "file") values[f.name] = el.files[0] || null;
      else if (f.type === "checkbox") values[f.name] = el.checked;
      else if (f.type === "number") values[f.name] = Number(el.value);
      else values[f.name] = el.value.trim();
    }
    try {
      await onSubmit(values);
      close();
    } catch (err) {
      const box = $(".form-error", modal);
      box.textContent = err.message;
      box.hidden = false;
    }
  };
  return close;
}

function fieldHtml(f) {
  const v = f.value ?? "";
  const req = f.required ? "required" : "";
  const step = f.step ? `step="${f.step}"` : "";
  if (f.type === "select") {
    return `<div class="field"><label>${esc(f.label)}</label><select name="${f.name}" ${req}>
      ${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value === v ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
    </select></div>`;
  }
  if (f.type === "checkbox") {
    return `<div class="field"><label><input type="checkbox" name="${f.name}" ${v ? "checked" : ""} style="width:auto;margin-right:.5rem" />${esc(f.label)}</label></div>`;
  }
  if (f.type === "checklist") {
    const selected = new Set(f.value || []);
    return `<div class="field"><label>${esc(f.label)}</label>
      <div class="checklist">
        ${f.groups.map((g) => `
          <fieldset>
            <legend>${esc(g.title)}</legend>
            ${g.items.map((it) => `<label class="check"><input type="checkbox" name="${f.name}" value="${esc(it.value)}" ${selected.has(it.value) ? "checked" : ""} /><span>${esc(it.label)}</span><small>${esc(it.meta || "")}</small></label>`).join("")}
          </fieldset>`).join("")}
      </div></div>`;
  }
  if (f.type === "file") {
    return `<div class="field"><label>${esc(f.label)}</label><input type="file" name="${f.name}" accept="image/*" />${f.hint ? `<small style="color:var(--muted)">${esc(f.hint)}</small>` : ""}</div>`;
  }
  return `<div class="field"><label>${esc(f.label)}</label><input name="${f.name}" type="${f.type || "text"}" value="${esc(v)}" ${f.type === "number" ? 'min="0"' : ""} ${step} ${req} />${f.hint ? `<small style="color:var(--muted)">${esc(f.hint)}</small>` : ""}</div>`;
}

export const confirmDelete = (what) => confirm(`¿Eliminar ${what}? Esta acción no se puede deshacer.`);

/* ---------------------------------------------------------------------
 * Avisos del admin
 *
 *   notify("Servicio agregado", "Corte clásico")        -> aviso verde
 *   notify("No se pudo guardar", msg, { tone: "error" }) -> aviso rojo
 *   notifySaved("Servicio agregado", "Corte clásico")   -> espera a que la base de datos
 *        confirme el guardado: muestra "Guardando…" y luego el aviso verde o, si falla, el rojo.
 * --------------------------------------------------------------------- */
const TONES = {
  success: { icon: "✓", ms: 3500 },
  error: { icon: "!", ms: 8000 },
  info: { icon: "i", ms: 4500 },
  loading: { icon: "", ms: 0 }, // se cierra al terminar el guardado
};

function container() {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.className = "toasts";
    box.setAttribute("aria-live", "polite");
    document.body.appendChild(box);
  }
  return box;
}

/** Muestra un aviso flotante. Devuelve funciones para cambiarlo o cerrarlo. */
export function notify(title, body = "", { tone = "success", action, onAction } = {}) {
  const el = document.createElement("div");
  el.setAttribute("role", tone === "error" ? "alert" : "status");
  el.innerHTML = `<span class="toast__icon"></span><div><strong></strong><p></p></div><button type="button" class="toast__x" aria-label="Cerrar">×</button>`;
  let timer = null;
  const close = () => {
    clearTimeout(timer);
    el.classList.add("is-out");
    setTimeout(() => el.remove(), 200);
  };
  const set = (t, b = "", opts = {}) => {
    const cfg = TONES[opts.tone || tone] || TONES.success;
    el.className = `toast toast--${opts.tone || tone}`;
    el.querySelector(".toast__icon").textContent = cfg.icon;
    el.querySelector("strong").textContent = t;
    const p = el.querySelector("p");
    p.textContent = b;
    p.hidden = !b;
    el.querySelector(".toast__act")?.remove();
    if (opts.action) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast__act";
      btn.textContent = opts.action;
      btn.onclick = () => { opts.onAction(); close(); };
      el.querySelector(".toast__x").before(btn);
    }
    clearTimeout(timer);
    if (cfg.ms) timer = setTimeout(close, cfg.ms);
  };
  el.querySelector(".toast__x").onclick = close;
  set(title, body, { tone, action, onAction });
  container().appendChild(el);
  return { set, close };
}

/** Espera a que el servidor confirme lo guardado y avisa del resultado. */
export async function notifySaved(title, body = "") {
  if (!isRemote()) return notify(title, body); // sin servidor se guarda en el navegador al instante
  const t = notify("Guardando…", body, { tone: "loading" });
  let failed = null;
  const off = onChange((ev) => { if (ev.type === "error") failed = ev.message; });
  try {
    await flush();
  } finally {
    off();
  }
  if (failed) t.set("No se pudo guardar", failed, { tone: "error" });
  else t.set(title, body, { tone: "success" });
  return !failed;
}

/** Reemplazo de alert() para avisos de validación (no se puede eliminar, falta algo, etc.). */
export const warn = (title, body = "") => notify(title, body, { tone: "error" });

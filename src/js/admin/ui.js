// Utilidades de UI compartidas por las secciones del admin.
import { esc } from "../core/utils.js";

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

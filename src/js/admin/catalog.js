// Sección "Servicios y precios": categorías + servicios.
import { services, categories, employees, settings } from "../core/store.js";
import { esc, money, formatDuration, readImage } from "../core/utils.js";
import { openForm, confirmDelete, $ } from "./ui.js";
import { uploadImage } from "../core/storage.js";

export const servicesSection = {
  title: "Servicios y precios",
  render(el, refresh) {
    const cats = categories.all();
    const svcs = services.all();

    const rows = cats
      .map((c, i) => {
        const items = svcs.filter((s) => s.categoryId === c.id);
        return `
          <tr class="cat-title">
            <td colspan="3">${esc(c.icon || "")} ${esc(c.name)}</td>
            <td class="actions">
              <button class="mini" data-cat-up="${c.id}" ${i === 0 ? "disabled" : ""} title="Subir">↑</button>
              <button class="mini" data-cat-down="${c.id}" ${i === cats.length - 1 ? "disabled" : ""} title="Bajar">↓</button>
              <button class="btn-ghost" data-cat-edit="${c.id}">Editar</button>
              <button class="btn-danger" data-cat-del="${c.id}">Eliminar</button>
            </td>
          </tr>
          ${items.map((s) => `
          <tr>
            <td>${esc(s.name)}</td><td>${money(s.price, s.priceMax)}</td><td>${formatDuration(s.duration)}</td>
            <td class="actions"><button class="btn-ghost" data-edit="${s.id}">Editar</button><button class="btn-danger" data-del="${s.id}">Eliminar</button></td>
          </tr>`).join("") || '<tr><td colspan="4" style="color:var(--muted)">Sin servicios en esta categoría</td></tr>'}`;
      })
      .join("");

    el.innerHTML = `
      <div class="actions" style="margin-bottom:1rem">
        <button class="btn-a" id="add">+ Nuevo servicio</button>
        <button class="btn-ghost" id="add-cat">+ Nueva categoría</button>
      </div>
      <div class="panel-box"><table>
        <thead><tr><th>Servicio</th><th>Precio</th><th>Duración</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="4">Crea primero una categoría</td></tr>'}</tbody>
      </table></div>
      <p style="color:var(--muted);font-size:.9rem">Para elegir qué servicios ofrece cada barbero, ve a Empleados → Editar.</p>`;

    const serviceForm = (s = {}) => {
      if (!cats.length) return alert("Primero crea una categoría.");
      openForm({
        title: s.id ? "Editar servicio" : "Nuevo servicio",
        fields: [
          { name: "categoryId", label: "Categoría", type: "select", options: cats.map((c) => ({ value: c.id, label: `${c.icon || ""} ${c.name}`.trim() })), value: s.categoryId },
          { name: "name", label: "Nombre", value: s.name, required: true },
          { name: "description", label: "Descripción corta (opcional)", value: s.description },
          { name: "caption", label: "Texto sobre la imagen (opcional, ej. Perfilado con máquina)", value: s.caption },
          { name: "image", label: "Imagen del servicio (opcional)", type: "file", hint: "Si no subes una, se usa la imagen de la categoría." },
          { name: "price", label: "Precio", type: "number", step: "any", value: s.price ?? 0, required: true },
          { name: "priceMax", label: "Precio máximo (solo si es un rango, ej. 30 - 40)", type: "number", step: "any", value: s.priceMax || "", hint: "Déjalo vacío si el precio es fijo." },
          { name: "duration", label: "Duración (minutos)", type: "number", value: s.duration ?? 30, required: true },
        ],
        async onSubmit(v) {
          const data = { ...v, priceMax: v.priceMax > v.price ? v.priceMax : null };
          if (v.image) data.image = await uploadImage(await readImage(v.image, 900), "servicios");
          else delete data.image; // conserva la imagen actual
          if (s.id) services.update(s.id, data);
          else {
            const created = services.add(data);
            // Un servicio nuevo se ofrece por defecto a todos los barberos activos
            employees.all().forEach((e) => employees.update(e.id, { serviceIds: [...(e.serviceIds || []), created.id] }));
          }
          refresh();
        },
      });
    };

    const categoryForm = (c = {}) =>
      openForm({
        title: c.id ? "Editar categoría" : "Nueva categoría",
        fields: [
          { name: "icon", label: "Emoji (opcional)", value: c.icon },
          { name: "name", label: "Nombre", value: c.name, required: true },
          { name: "image", label: "Imagen de la categoría", type: "file", hint: "Se muestra en los servicios de esta categoría que no tengan imagen propia." },
        ],
        async onSubmit(v) {
          const data = { icon: v.icon, name: v.name };
          if (v.image) data.image = await uploadImage(await readImage(v.image, 900), "categorias");
          if (c.id) categories.update(c.id, data); else categories.add({ image: "", ...data });
          refresh();
        },
      });

    $("#add", el).onclick = () => serviceForm();
    $("#add-cat", el).onclick = () => categoryForm();
    el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => serviceForm(services.get(b.dataset.edit))));
    el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      if (!confirmDelete("este servicio")) return;
      services.remove(b.dataset.del);
      employees.all().forEach((e) => employees.update(e.id, { serviceIds: (e.serviceIds || []).filter((id) => id !== b.dataset.del) }));
      refresh();
    }));
    el.querySelectorAll("[data-cat-edit]").forEach((b) => (b.onclick = () => categoryForm(categories.get(b.dataset.catEdit))));
    el.querySelectorAll("[data-cat-del]").forEach((b) => (b.onclick = () => {
      if (svcs.some((s) => s.categoryId === b.dataset.catDel)) return alert("Esta categoría tiene servicios. Elimínalos o muévelos antes.");
      if (confirmDelete("esta categoría")) { categories.remove(b.dataset.catDel); refresh(); }
    }));
    el.querySelectorAll("[data-cat-up]").forEach((b) => (b.onclick = () => { categories.move(b.dataset.catUp, -1); refresh(); }));
    el.querySelectorAll("[data-cat-down]").forEach((b) => (b.onclick = () => { categories.move(b.dataset.catDown, 1); refresh(); }));
  },
};

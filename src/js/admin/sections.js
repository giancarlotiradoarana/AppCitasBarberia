import { employees, roles, services, categories, settings } from "../core/store.js";
import { applyTheme, THEME_FIELDS } from "../core/theme.js";
import { esc, money, readImage } from "../core/utils.js";
import { openForm, confirmDelete, $, notifySaved, warn } from "./ui.js";
import { uploadImage } from "../core/storage.js";

/* ---------- Empleados ---------- */
export const staff = {
  title: "Empleados",
  render(el, refresh) {
    const roleName = (id) => roles.get(id)?.name || "—";
    el.innerHTML = `
      <div class="actions" style="margin-bottom:1rem"><button class="btn-a" id="add">+ Nuevo empleado</button></div>
      <div class="panel-box"><table>
        <thead><tr><th></th><th>Nombre</th><th>Rol</th><th>Servicios</th><th>Estado</th><th></th></tr></thead>
        <tbody>${employees.all().map((e) => `
          <tr>
            <td>${e.photo ? `<img class="row-img" src="${e.photo}" alt="">` : '<div class="row-img"></div>'}</td>
            <td>${esc(e.name)}</td><td><span class="tag">${esc(roleName(e.roleId))}</span></td>
            <td>${(e.serviceIds || []).length}</td><td>${e.active ? "Activo" : "Inactivo"}</td>
            <td class="actions"><button class="btn-ghost" data-edit="${e.id}">Editar</button><button class="btn-danger" data-del="${e.id}">Eliminar</button></td>
          </tr>`).join("") || '<tr><td colspan="6">Sin empleados</td></tr>'}</tbody>
      </table></div>`;

    const form = (emp = {}) => {
      const roleOpts = roles.all().map((r) => ({ value: r.id, label: r.name }));
      if (!roleOpts.length) return warn("Primero crea un rol", "Ve a Roles y agrega uno (por ejemplo, Barbero).");
      const allServices = services.all();
      const groups = categories.all()
        .map((c) => ({
          title: `${c.icon || ""} ${c.name}`.trim(),
          items: allServices.filter((s) => s.categoryId === c.id).map((s) => ({ value: s.id, label: s.name, meta: money(s.price, s.priceMax) })),
        }))
        .filter((g) => g.items.length);
      openForm({
        title: emp.id ? "Editar empleado" : "Nuevo empleado",
        fields: [
          { name: "name", label: "Nombre", value: emp.name, required: true },
          { name: "title", label: "Cargo (ej. Barbero profesional)", value: emp.title },
          { name: "roleId", label: "Rol", type: "select", options: roleOpts, value: emp.roleId },
          { name: "photo", label: "Foto (PNG sin fondo se ve mejor)", type: "file", hint: emp.photo ? "Deja vacío para mantener la actual." : "" },
          { name: "active", label: "Activo (visible para los clientes)", type: "checkbox", value: emp.id ? emp.active : true },
          { name: "serviceIds", label: "Servicios que ofrece este barbero", type: "checklist", groups, value: emp.id ? emp.serviceIds : allServices.map((s) => s.id) },
        ],
        async onSubmit(v) {
          const data = { name: v.name, title: v.title, roleId: v.roleId, active: v.active, serviceIds: v.serviceIds };
          if (v.photo) data.photo = await uploadImage(await readImage(v.photo), "barberos");
          if (emp.id) employees.update(emp.id, data);
          else employees.add({ photo: "", ...data });
          refresh();
          notifySaved(emp.id ? "Empleado actualizado" : "Empleado agregado", data.name);
        },
      });
    };

    $("#add", el).onclick = () => form();
    el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => form(employees.get(b.dataset.edit))));
    el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      const name = employees.get(b.dataset.del)?.name || "";
      if (confirmDelete("este empleado")) {
        employees.remove(b.dataset.del);
        refresh();
        notifySaved("Empleado eliminado", name);
      }
    }));
  },
};

/* ---------- Roles ---------- */
export const rolesSection = {
  title: "Roles",
  render(el, refresh) {
    el.innerHTML = `
      <div class="actions" style="margin-bottom:1rem"><button class="btn-a" id="add">+ Nuevo rol</button></div>
      <div class="panel-box"><table>
        <thead><tr><th>Rol</th><th>Aparece como barbero</th><th>Empleados</th><th></th></tr></thead>
        <tbody>${roles.all().map((r) => `
          <tr><td>${esc(r.name)}</td><td>${r.isBarber ? "Sí" : "No"}</td>
          <td>${employees.all().filter((e) => e.roleId === r.id).length}</td>
          <td class="actions"><button class="btn-ghost" data-edit="${r.id}">Editar</button><button class="btn-danger" data-del="${r.id}">Eliminar</button></td></tr>`).join("")}
        </tbody></table></div>
      <p style="color:var(--muted);font-size:.9rem">Solo los empleados con un rol marcado como "barbero" aparecen en la pantalla de reservas.</p>`;

    const form = (r = {}) => openForm({
      title: r.id ? "Editar rol" : "Nuevo rol",
      fields: [
        { name: "name", label: "Nombre del rol", value: r.name, required: true },
        { name: "isBarber", label: "Los empleados con este rol atienden citas (barberos)", type: "checkbox", value: r.isBarber },
      ],
      onSubmit(v) {
        if (r.id) roles.update(r.id, v); else roles.add(v);
        refresh();
        notifySaved(r.id ? "Rol actualizado" : "Rol agregado", v.name);
      },
    });

    $("#add", el).onclick = () => form();
    el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => form(roles.get(b.dataset.edit))));
    el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      if (employees.all().some((e) => e.roleId === b.dataset.del)) {
        return warn("No se puede eliminar este rol", "Hay empleados con este rol. Cámbiales el rol antes de eliminarlo.");
      }
      const name = roles.get(b.dataset.del)?.name || "";
      if (confirmDelete("este rol")) {
        roles.remove(b.dataset.del);
        refresh();
        notifySaved("Rol eliminado", name);
      }
    }));
  },
};

/* ---------- Apariencia ---------- */
export const appearance = {
  title: "Apariencia",
  render(el) {
    const theme = settings.get().theme;
    el.innerHTML = `
      <div class="panel-box">
        <h3>Colores de secciones y botones</h3>
        <div class="grid-colors">${THEME_FIELDS.map((f) => `
          <div class="field"><label>${esc(f.label)}</label><input type="color" data-key="${f.key}" value="${theme[f.key]}" /></div>`).join("")}</div>
        <div class="actions"><button class="btn-a" id="save">Guardar colores</button><button class="btn-ghost" id="restore">Restaurar originales</button></div>
        <div class="preview app" id="preview" style="height:170px;min-height:0;position:relative;display:grid;place-items:center">
          <div style="text-align:center;padding:1rem">
            <div style="font-style:italic;font-weight:800;font-size:1.6rem">BARBERIA<br><span style="color:var(--primary)">WENDEADPOOL</span></div>
            <button class="btn" style="margin-top:.8rem;width:auto;display:inline-flex">Agendar cita →</button>
          </div>
        </div>
      </div>`;

    const preview = $("#preview", el);
    const read = () => Object.fromEntries([...el.querySelectorAll("[data-key]")].map((i) => [i.dataset.key, i.value]));
    applyTheme(read(), preview);
    el.querySelectorAll("[data-key]").forEach((i) => (i.oninput = () => applyTheme(read(), preview)));

    $("#save", el).onclick = () => {
      settings.updateTheme(read());
      applyTheme();
      notifySaved("Colores guardados", "La web de reservas ya usa los colores nuevos.");
    };
    $("#restore", el).onclick = () => {
      const d = { primary: "#f26f1b", gradTop: "#f27a22", gradMid: "#8a4a2a", bg: "#121a2b", text: "#f7efe8", buttonBg: "#f26f1b", buttonText: "#ffffff" };
      settings.updateTheme(d);
      applyTheme(d);
      appearance.render(el);
      notifySaved("Colores originales restaurados");
    };
  },
};

/* ---------- Ajustes del negocio ---------- */
export const business = {
  title: "Negocio",
  render(el) {
    const s = settings.get();
    el.innerHTML = `
      <form class="panel-box" id="f">
        <h3>Datos del negocio</h3>
        <div class="grid-2">
          <div class="field"><label>Nombre (aparece en la portada)</label><input name="businessName" value="${esc(s.businessName)}" required /></div>
          <div class="field"><label>Subtítulo</label><input name="tagline" value="${esc(s.tagline)}" /></div>
          <div class="field"><label>WhatsApp del negocio (con código de país, ej. Perú: 51987654321)</label><input name="whatsapp" value="${esc(s.whatsapp)}" inputmode="numeric" /></div>
          <div class="field"><label>Símbolo de moneda (ej. S/)</label><input name="currency" value="${esc(s.currency || "S/")}" maxlength="4" required /></div>
        </div>
        <p style="color:var(--muted);font-size:.85rem;margin-bottom:1rem">La contraseña del admin se cambia en Vercel → Settings → Environment Variables → <code>ADMIN_PASSWORD</code>.</p>
        <button class="btn-a" type="submit">Guardar</button>
      </form>`;
    $("#f", el).onsubmit = (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      d.whatsapp = d.whatsapp.replace(/\D/g, "");
      if (d.whatsapp && !/^\d{10,15}$/.test(d.whatsapp)) {
        return warn("WhatsApp inválido", "Escribe el número con código de país, sin espacios. Ej. Perú: 51987654321.");
      }
      settings.update(d);
      notifySaved("Datos del negocio guardados", d.whatsapp ? `WhatsApp: +${d.whatsapp}` : "Recuerda cargar el WhatsApp para recibir reservas.");
    };
  },
};

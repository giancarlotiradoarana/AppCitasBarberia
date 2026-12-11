// Sección "Reportes": resumen de un periodo y descarga en PDF o Excel.
// Las librerías (jsPDF, AutoTable, SheetJS, ~1,4 MB) se cargan solo al generar un reporte.
import { appointments, settings, getBarbers } from "../core/store.js";
import { esc, money, formatDuration } from "../core/utils.js";
import { formatTime, formatLongDate, keyToDate, dateKey } from "../core/schedule.js";
import { formatPhone } from "../core/validate.js";
import { STATUS } from "./bookings.js";
import { icon } from "./icons.js";
import { $, notify } from "./ui.js";

const LIBS = {
  jspdf: "https://cdnjs.cloudflare.com/ajax/libs/jspdf/4.2.1/jspdf.umd.min.js",
  autotable: "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/5.0.9/jspdf.plugin.autotable.min.js",
  xlsx: "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
};
const loaded = {};
function loadScript(src) {
  return (loaded[src] ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => { delete loaded[src]; reject(new Error("No se pudo descargar la librería. Revisa tu conexión a internet.")); };
    document.head.appendChild(s);
  }));
}

const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const PRESETS = {
  today: { label: "Hoy", range: (n) => [n, n] },
  week: { label: "Últimos 7 días", range: (n) => [addDays(n, -6), n] },
  month: { label: "Este mes", range: (n) => [new Date(n.getFullYear(), n.getMonth(), 1), new Date(n.getFullYear(), n.getMonth() + 1, 0)] },
  lastMonth: { label: "Mes anterior", range: (n) => [new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 0)] },
};

// Filtros elegidos (se conservan al volver a la sección)
const state = { preset: "month", from: null, to: null, barber: "all", status: "active" };

/** Citas del periodo con los filtros, ordenadas por fecha y hora. */
export function getReportRows({ from, to, barber = "all", status = "active" }, list = appointments.all()) {
  return list
    .filter((a) => a.date >= from && a.date <= to)
    .filter((a) => barber === "all" || a.barberId === barber)
    .filter((a) => (status === "all" ? true : status === "active" ? a.status !== "cancelled" : a.status === status))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

/** Totales del periodo. Ingresos: solo citas no canceladas; en rangos de precio se suma el mínimo y el máximo. */
export function summarize(rows) {
  const billable = rows.filter((a) => a.status !== "cancelled");
  const min = billable.reduce((s, a) => s + (Number(a.price) || 0), 0);
  const max = billable.reduce((s, a) => s + (Number(a.priceMax) || Number(a.price) || 0), 0);
  const group = (key, name) => {
    const m = new Map();
    billable.forEach((a) => {
      const g = m.get(a[key]) || { name: a[name], count: 0, min: 0, max: 0 };
      g.count++;
      g.min += Number(a.price) || 0;
      g.max += Number(a.priceMax) || Number(a.price) || 0;
      m.set(a[key], g);
    });
    return [...m.values()].sort((x, y) => y.min - x.min || y.count - x.count);
  };
  return {
    total: rows.length,
    billable: billable.length,
    pending: rows.filter((a) => a.status === "pending").length,
    confirmed: rows.filter((a) => a.status === "confirmed").length,
    cancelled: rows.filter((a) => a.status === "cancelled").length,
    min,
    max,
    average: billable.length ? min / billable.length : 0,
    byBarber: group("barberId", "barberName"),
    byService: group("serviceId", "serviceName"),
  };
}

const statusLabel = (a) => (STATUS[a.status] || STATUS.pending).label;
const fileStamp = (from, to) => (from === to ? from : `${from}_a_${to}`);

/* ---------------- PDF ---------------- */
async function exportPdf({ rows, sum, from, to, title }) {
  await loadScript(LIBS.jspdf);
  await loadScript(LIBS.autotable);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  if (typeof doc.autoTable !== "function" && window.jspdf_autotable) window.jspdf_autotable.applyPlugin(jsPDF);
  const table = (opts) => (typeof doc.autoTable === "function" ? doc.autoTable(opts) : window.jspdf_autotable.autoTable(doc, opts));

  const s = settings.get();
  const brand = hexToRgb(s.theme.primary) || [242, 111, 27];
  const W = doc.internal.pageSize.getWidth();

  // Encabezado
  doc.setFillColor(...brand);
  doc.rect(0, 0, W, 70, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(`Barbería ${s.businessName}`, 40, 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`Reporte de citas · ${title}`, 40, 52);
  doc.text(`Generado: ${new Date().toLocaleString("es-PE")}`, W - 40, 52, { align: "right" });

  // Resumen
  doc.setTextColor(40, 46, 60);
  const cards = [
    ["Citas", String(sum.billable)],
    ["Ingresos", money(sum.min, sum.max)],
    ["Ticket promedio", money(Math.round(sum.average * 100) / 100)],
    ["Pendientes", String(sum.pending)],
    ["Confirmadas", String(sum.confirmed)],
    ["Canceladas", String(sum.cancelled)],
  ];
  const cw = (W - 80 - 5 * 10) / 6;
  cards.forEach(([label, value], i) => {
    const x = 40 + i * (cw + 10);
    doc.setDrawColor(225, 230, 238);
    doc.setFillColor(247, 249, 252);
    doc.roundedRect(x, 88, cw, 52, 4, 4, "FD");
    doc.setFontSize(9);
    doc.setTextColor(120, 130, 150);
    doc.text(label.toUpperCase(), x + 10, 104);
    doc.setFontSize(15);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(40, 46, 60);
    doc.text(value, x + 10, 128);
    doc.setFont("helvetica", "normal");
  });

  const head = { fillColor: brand, textColor: 255, fontStyle: "bold" };
  const base = { styles: { fontSize: 9, cellPadding: 5 }, headStyles: head, alternateRowStyles: { fillColor: [247, 249, 252] }, margin: { left: 40, right: 40 } };

  // Detalle de citas
  table({
    ...base,
    startY: 160,
    head: [["Fecha", "Hora", "Cliente", "WhatsApp", "Barbero", "Servicio", "Duración", "Precio", "Estado"]],
    body: rows.length
      ? rows.map((a) => [cap(formatLongDate(keyToDate(a.date))), formatTime(a.time, true), a.clientName, a.clientPhone ? formatPhone(a.clientPhone) : "—", a.barberName, a.serviceName, formatDuration(a.duration), money(a.price, a.priceMax), statusLabel(a)])
      : [[{ content: "No hay citas en este periodo.", colSpan: 9, styles: { halign: "center", textColor: [130, 140, 160] } }]],
    columnStyles: { 7: { halign: "right" } },
    didParseCell: (d) => {
      if (d.section === "body" && d.column.index === 8 && rows[d.row.index]) {
        d.cell.styles.textColor = hexToRgb((STATUS[rows[d.row.index].status] || STATUS.pending).color);
        d.cell.styles.fontStyle = "bold";
      }
    },
  });

  // Totales por barbero y por servicio
  const summaryTable = (titleText, list) => {
    let y = doc.lastAutoTable.finalY + 24;
    if (y > doc.internal.pageSize.getHeight() - 90) { doc.addPage(); y = 50; }
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(40, 46, 60);
    doc.text(titleText, 40, y);
    doc.setFont("helvetica", "normal");
    table({
      ...base,
      startY: y + 8,
      head: [["Nombre", "Citas", "Ingresos"]],
      body: list.length ? list.map((g) => [g.name, String(g.count), money(g.min, g.max)]) : [["—", "0", money(0)]],
      columnStyles: { 1: { halign: "center", cellWidth: 80 }, 2: { halign: "right", cellWidth: 140 } },
    });
  };
  summaryTable("Por barbero", sum.byBarber);
  summaryTable("Por servicio", sum.byService);

  // Pie de página con número de página
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150, 158, 175);
    doc.text(`Página ${i} de ${pages}`, W - 40, doc.internal.pageSize.getHeight() - 20, { align: "right" });
    doc.text("Los ingresos son estimados según el precio de cada servicio. No incluyen citas canceladas.", 40, doc.internal.pageSize.getHeight() - 20);
  }

  doc.save(`reporte-citas_${fileStamp(from, to)}.pdf`);
}

/* ---------------- Excel ---------------- */
async function exportExcel({ rows, sum, from, to, title }) {
  await loadScript(LIBS.xlsx);
  const XLSX = window.XLSX;
  const s = settings.get();
  const wb = XLSX.utils.book_new();

  // Hoja 1: resumen
  const resumen = [
    [`Barbería ${s.businessName}`],
    [`Reporte de citas · ${title}`],
    [`Generado: ${new Date().toLocaleString("es-PE")}`],
    [],
    ["Indicador", "Valor"],
    ["Citas (sin canceladas)", sum.billable],
    ["Ingresos estimados (mínimo)", sum.min],
    ["Ingresos estimados (máximo)", sum.max],
    ["Ticket promedio", Math.round(sum.average * 100) / 100],
    ["Pendientes", sum.pending],
    ["Confirmadas", sum.confirmed],
    ["Canceladas", sum.cancelled],
    [],
    ["Por barbero", "Citas", "Ingresos (mín.)", "Ingresos (máx.)"],
    ...sum.byBarber.map((g) => [g.name, g.count, g.min, g.max]),
    [],
    ["Por servicio", "Citas", "Ingresos (mín.)", "Ingresos (máx.)"],
    ...sum.byService.map((g) => [g.name, g.count, g.min, g.max]),
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(resumen);
  ws1["!cols"] = [{ wch: 34 }, { wch: 14 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws1, "Resumen");

  // Hoja 2: detalle (números como números para poder sumar y filtrar en Excel)
  const detalle = rows.map((a) => ({
    Fecha: keyToDate(a.date),
    Hora: formatTime(a.time, true),
    Cliente: a.clientName,
    WhatsApp: a.clientPhone ? formatPhone(a.clientPhone) : "",
    Barbero: a.barberName,
    Servicio: a.serviceName,
    "Duración (min)": Number(a.duration) || 0,
    [`Precio (${s.currency || "S/"})`]: Number(a.price) || 0,
    [`Precio máx. (${s.currency || "S/"})`]: Number(a.priceMax) || Number(a.price) || 0,
    Estado: statusLabel(a),
    "Reservado el": a.createdAt ? new Date(a.createdAt) : "",
  }));
  const ws2 = XLSX.utils.json_to_sheet(detalle.length ? detalle : [{ Fecha: "Sin citas en este periodo" }], { cellDates: true, dateNF: "dd/mm/yyyy" });
  ws2["!cols"] = [{ wch: 12 }, { wch: 11 }, { wch: 22 }, { wch: 17 }, { wch: 16 }, { wch: 34 }, { wch: 13 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 18 }];
  if (detalle.length) ws2["!autofilter"] = { ref: ws2["!ref"] };
  XLSX.utils.book_append_sheet(wb, ws2, "Citas");

  XLSX.writeFile(wb, `reporte-citas_${fileStamp(from, to)}.xlsx`);
}

function hexToRgb(hex) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(String(hex || "").trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------------- Sección del admin ---------------- */
export const reportsSection = {
  title: "Reportes",
  render(el, refresh) {
    const now = new Date();
    if (state.preset !== "custom") {
      const [a, b] = PRESETS[state.preset].range(now);
      state.from = dateKey(a);
      state.to = dateKey(b);
    }
    const rows = getReportRows(state);
    const sum = summarize(rows);
    const title = state.preset !== "custom"
      ? `${PRESETS[state.preset].label} (${state.from === state.to ? cap(formatLongDate(keyToDate(state.from))) : `${state.from} al ${state.to}`})`
      : `Del ${state.from} al ${state.to}`;

    el.innerHTML = `
      <div class="panel-box">
        <h3>Periodo del reporte</h3>
        <div class="actions" style="margin-bottom:1rem">
          ${Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="${state.preset === k ? "btn-a" : "btn-ghost"}" data-preset="${k}">${p.label}</button>`).join("")}
          <button type="button" class="${state.preset === "custom" ? "btn-a" : "btn-ghost"}" data-preset="custom">Personalizado</button>
        </div>
        <div class="grid-4">
          <div class="field"><label>Desde</label><input type="date" id="r-from" value="${state.from}" /></div>
          <div class="field"><label>Hasta</label><input type="date" id="r-to" value="${state.to}" /></div>
          <div class="field"><label>Barbero</label>
            <select id="r-barber"><option value="all">Todos</option>${getBarbers().map((b) => `<option value="${b.id}" ${state.barber === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select>
          </div>
          <div class="field"><label>Estado</label>
            <select id="r-status">
              ${[["active", "Sin canceladas"], ["all", "Todas"], ["pending", "Pendientes"], ["confirmed", "Confirmadas"], ["cancelled", "Canceladas"]].map(([v, l]) => `<option value="${v}" ${state.status === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
          </div>
        </div>
        <p id="r-err" class="report-err" hidden></p>
      </div>

      <div class="report-sum">
        <div><small>Citas</small><strong>${sum.billable}</strong></div>
        <div><small>Ingresos estimados</small><strong>${money(sum.min, sum.max)}</strong></div>
        <div><small>Ticket promedio</small><strong>${money(Math.round(sum.average * 100) / 100)}</strong></div>
        <div><small>Pendientes · Confirmadas · Canceladas</small><strong>${sum.pending} · ${sum.confirmed} · ${sum.cancelled}</strong></div>
      </div>

      <div class="panel-box">
        <div class="report-head">
          <h3>Vista previa · ${esc(title)}</h3>
          <div class="actions">
            <button type="button" class="btn-pdf" id="r-pdf" ${rows.length ? "" : "disabled"}>${icon("file", 16)} Descargar PDF</button>
            <button type="button" class="btn-xls" id="r-xls" ${rows.length ? "" : "disabled"}>${icon("sheet", 16)} Descargar Excel</button>
          </div>
        </div>
        <div style="overflow-x:auto"><table>
          <thead><tr><th>Fecha</th><th>Hora</th><th>Cliente</th><th>Barbero</th><th>Servicio</th><th style="text-align:right">Precio</th><th>Estado</th></tr></thead>
          <tbody>${rows.slice(0, 50).map((a) => {
            const st = STATUS[a.status] || STATUS.pending;
            return `<tr>
              <td>${esc(cap(formatLongDate(keyToDate(a.date))))}</td><td>${formatTime(a.time, true)}</td>
              <td>${esc(a.clientName)}</td><td>${esc(a.barberName)}</td><td>${esc(a.serviceName)}</td>
              <td style="text-align:right">${money(a.price, a.priceMax)}</td>
              <td><span class="tag" style="color:${st.color};border-color:${st.color}">${st.label}</span></td>
            </tr>`;
          }).join("") || `<tr><td colspan="7" class="dash-empty">No hay citas en este periodo con los filtros elegidos.</td></tr>`}</tbody>
        </table></div>
        ${rows.length > 50 ? `<p class="report-note">Se muestran las primeras 50 de ${rows.length} citas. El PDF y el Excel incluyen todas.</p>` : ""}
      </div>`;

    // Filtros
    el.querySelectorAll("[data-preset]").forEach((b) => (b.onclick = () => { state.preset = b.dataset.preset; refresh(); }));
    const onDate = () => {
      const f = $("#r-from", el).value, t = $("#r-to", el).value;
      const err = $("#r-err", el);
      if (!f || !t) return;
      if (f > t) {
        err.textContent = "La fecha \"Desde\" debe ser anterior a \"Hasta\".";
        err.hidden = false;
        return notify("Revisa las fechas", "«Desde» debe ser anterior a «Hasta».", { tone: "error" });
      }
      Object.assign(state, { preset: "custom", from: f, to: t });
      refresh();
    };
    $("#r-from", el).onchange = onDate;
    $("#r-to", el).onchange = onDate;
    $("#r-barber", el).onchange = (e) => { state.barber = e.target.value; refresh(); };
    $("#r-status", el).onchange = (e) => { state.status = e.target.value; refresh(); };

    // Descargas
    const run = async (btn, fn, kind) => {
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = "Generando…";
      $("#r-err", el).hidden = true;
      const t = notify(`Generando ${kind}…`, `${rows.length} cita${rows.length === 1 ? "" : "s"}`, { tone: "loading" });
      try {
        await fn({ rows, sum, from: state.from, to: state.to, title });
        t.set(`${kind} descargado`, `reporte-citas_${state.from === state.to ? state.from : `${state.from}_a_${state.to}`}`, { tone: "success" });
      } catch (e) {
        const msg = e.message || "No se pudo generar el reporte.";
        $("#r-err", el).textContent = msg;
        $("#r-err", el).hidden = false;
        t.set(`No se pudo generar el ${kind}`, msg, { tone: "error" });
      } finally {
        btn.disabled = false;
        btn.innerHTML = original;
      }
    };
    $("#r-pdf", el).onclick = (e) => run(e.currentTarget, exportPdf, "PDF");
    $("#r-xls", el).onclick = (e) => run(e.currentTarget, exportExcel, "Excel");
  },
};

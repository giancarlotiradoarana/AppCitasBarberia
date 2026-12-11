import { load } from "./storage.js";

export const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 45 -> "45 min", 60 -> "1 h", 75 -> "1 h 15 min" */
export function formatDuration(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** money(25) -> "S/ 25" · money(30, 40) -> "S/ 30 - 40". El símbolo se configura en Admin → Negocio. */
export function money(min, max) {
  const symbol = load().settings.currency || "S/";
  const fmt = (n) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n || 0);
  return max && max > min ? `${symbol} ${fmt(min)} - ${fmt(max)}` : `${symbol} ${fmt(min)}`;
}

/** Reduce el tamaño de letra de `el` hasta que quepa en una línea dentro de su contenedor. */
export function fitText(el, min = 12, tries = 60) {
  if (!el) return;
  const box = el.parentElement;
  // Si la pantalla aún está oculta no hay medidas: se reintenta al mostrarla
  if (!box.clientWidth) {
    if (tries > 0) requestAnimationFrame(() => fitText(el, min, tries - 1));
    return;
  }
  el.style.fontSize = "";
  let size = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollWidth > box.clientWidth && size > min) {
    size -= 1;
    el.style.fontSize = `${size}px`;
  }
}

/** Redimensiona una imagen y la devuelve como data URL (conserva transparencia). */
export function readImage(file, max = 700) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      let out = canvas.toDataURL("image/webp", 0.85);
      if (!out.startsWith("data:image/webp")) out = canvas.toDataURL("image/png");
      resolve(out);
    };
    img.onerror = () => reject(new Error("No se pudo leer la imagen."));
    img.src = url;
  });
}

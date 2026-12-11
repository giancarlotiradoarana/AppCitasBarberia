import { settings } from "../core/store.js";

// Duración de la animación de entrada (definida en splash.css)
const INTRO_MS = 2800;

/**
 * Rellena los textos de la portada. La animación corre en CSS desde que se pinta la página,
 * así que aquí solo se espera lo que le falte para terminar. Resuelve al terminar.
 */
export function initSplash() {
  const s = settings.get();
  const name = s.businessName.toUpperCase();
  const nameEl = document.getElementById("splash-name");
  // Solo se toca el texto si cambió en el admin: así no se reinicia la animación ya empezada
  if (nameEl.textContent !== name) nameEl.textContent = name;
  const tagEl = document.getElementById("splash-tagline");
  if (tagEl.textContent !== s.tagline) tagEl.textContent = s.tagline;
  document.getElementById("splash-title").setAttribute("aria-label", `Barbería ${s.businessName}`);

  // Resplandor en movimiento continuo (decorativo, solo si GSAP ya está disponible)
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && window.gsap) {
    gsap.to(".glow", { yPercent: 8, scale: 1.08, duration: 3.5, ease: "sine.inOut", repeat: -1, yoyo: true });
  }

  if (reduce) return Promise.resolve();
  const elapsed = performance.now(); // ms desde que empezó a cargar la página
  return new Promise((r) => setTimeout(r, Math.max(0, INTRO_MS - elapsed)));
}

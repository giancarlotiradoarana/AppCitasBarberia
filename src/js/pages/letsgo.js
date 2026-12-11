import { esc } from "../core/utils.js";

/** Muestra "¡Vamos con NOMBRE!" con animación por palabras. Resuelve al terminar. */
export function playLetsGo(name, hold = 500) {
  const el = document.getElementById("letsgo-text");
  const words = `¡Vamos con ${name}!`.split(/\s+/);
  el.innerHTML = words.map((w) => `<span class="word"><span>${esc(w)}</span></span>`).join(" ");

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !window.gsap) return new Promise((r) => setTimeout(r, hold));

  const inner = el.querySelectorAll(".word > span");
  gsap.set(inner, { yPercent: 110, skewX: -12, opacity: 0 });

  return new Promise((resolve) => {
    gsap
      .timeline({ onComplete: resolve })
      .to(inner, { yPercent: 0, skewX: 0, opacity: 1, duration: 0.5, ease: "power4.out", stagger: 0.07 })
      .to({}, { duration: hold / 1000 });
  });
}

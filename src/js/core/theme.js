import { settings } from "./store.js";

const VARS = {
  primary: "--primary",
  gradTop: "--grad-top",
  gradMid: "--grad-mid",
  bg: "--bg",
  text: "--text",
  buttonBg: "--btn-bg",
  buttonText: "--btn-text",
};

/** Aplica los colores configurados como variables CSS sobre un elemento (por defecto, <html>). */
export function applyTheme(theme = settings.get().theme, target = document.documentElement) {
  for (const [key, cssVar] of Object.entries(VARS)) {
    if (theme[key]) target.style.setProperty(cssVar, theme[key]);
  }
}

export const THEME_FIELDS = [
  { key: "primary", label: "Color de acento (textos naranja, línea)" },
  { key: "gradTop", label: "Fondo: parte superior" },
  { key: "gradMid", label: "Fondo: parte media" },
  { key: "bg", label: "Fondo: parte inferior" },
  { key: "text", label: "Color del texto" },
  { key: "buttonBg", label: "Botones: fondo" },
  { key: "buttonText", label: "Botones: texto" },
];

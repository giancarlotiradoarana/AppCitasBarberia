// Partículas tipo brasas que suben suavemente. Canvas 2D, sin librerías.

export function initParticles(canvas, isVisible = () => true) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const ctx = canvas.getContext("2d");
  // Tonos claros para que resalten también sobre el fondo naranja
  const COLORS = ["255,255,255", "255,236,200", "255,200,120", "255,150,60"];
  let w = 0, h = 0, dpr = 1, particles = [];

  const rand = (a, b) => a + Math.random() * (b - a);

  function spawn(initial = false) {
    return {
      x: rand(0, w),
      y: initial ? rand(0, h) : h + rand(0, 40),
      r: rand(1.2, 3.2),
      vy: rand(0.15, 0.6),
      drift: rand(-0.15, 0.15),
      phase: rand(0, Math.PI * 2),
      alpha: rand(0.5, 1),
      color: COLORS[(Math.random() * COLORS.length) | 0],
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width;
    h = rect.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(70, Math.max(30, (w * h) / 9000)));
    particles = Array.from({ length: count }, () => spawn(true));
  }

  function frame(t) {
    requestAnimationFrame(frame);
    if (!isVisible() || document.hidden) return;
    // El lienzo mide 0 mientras la pantalla está oculta: re-medir al aparecer
    if (canvas.clientWidth !== Math.round(w) || canvas.clientHeight !== Math.round(h)) resize();
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.y -= p.vy;
      p.x += p.drift + Math.sin(t / 1200 + p.phase) * 0.25;
      if (p.y < -10 || p.x < -10 || p.x > w + 10) particles[i] = spawn();

      // Se desvanecen al subir
      // Solo se desvanecen en el borde superior, para que se vean en toda la pantalla
      const fade = Math.max(0, Math.min(1, p.y / (h * 0.06)));
      const twinkle = 0.6 + 0.4 * Math.sin(t / 400 + p.phase);
      ctx.beginPath();
      ctx.fillStyle = `rgba(${p.color},${p.alpha * fade * twinkle})`;
      ctx.shadowColor = `rgba(${p.color},.9)`;
      ctx.shadowBlur = 8;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(frame);
}

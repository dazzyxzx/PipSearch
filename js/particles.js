// Partículas leves em canvas. Respeita "reduzir movimento" e pausa quando a aba está oculta.
export function particles(density = 1) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.getElementById('fx')) return;
  const c = Object.assign(document.createElement('canvas'), { id: 'fx' }), x = c.getContext('2d'); c.setAttribute('aria-hidden', 'true'); document.body.prepend(c);
  let W, H, P = [], raf;
  const size = () => { const d = devicePixelRatio || 1; W = innerWidth; H = innerHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); const n = Math.min(80, Math.round(W * H / 16000 * density)); P = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.6 + .6 })); };
  const tick = () => {
    x.clearRect(0, 0, W, H);
    for (const p of P) { p.x = (p.x + p.vx + W) % W; p.y = (p.y + p.vy + H) % H; x.fillStyle = '#8ec5ffb0'; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 6.283); x.fill(); }
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const dx = P[i].x - P[j].x, dy = P[i].y - P[j].y, d = dx * dx + dy * dy; if (d < 12100) { x.strokeStyle = `rgba(110,170,255,${.28 * (1 - d / 12100)})`; x.beginPath(); x.moveTo(P[i].x, P[i].y); x.lineTo(P[j].x, P[j].y); x.stroke(); } }
    raf = requestAnimationFrame(tick);
  };
  size(); addEventListener('resize', size); document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) tick(); }); tick();
}

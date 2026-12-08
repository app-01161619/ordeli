/*
  Small moments of delight shared by the seller app and the customer tracking page:
  numbers that roll up, a confetti burst, and a gentle vibration. All of it respects
  "reduce motion" and never changes the final value shown on screen.
*/

export function prefersReducedMotion() {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

// Numbers roll up to their value instead of snapping. The final text is always the exact value.
export function animateCount(el, target) {
  if (!el) return;
  const to = Number(target) || 0;
  const from = Number(el.dataset.shown);
  const hasFrom = el.dataset.shown !== undefined && Number.isFinite(from);
  window.cancelAnimationFrame(el._countFrame);
  if (prefersReducedMotion() || document.hidden || (hasFrom ? from === to : to === 0)) {
    el.textContent = String(to);
    el.dataset.shown = String(to);
    return;
  }
  const start = hasFrom ? from : 0;
  const duration = Math.min(900, 320 + Math.abs(to - start) * 22);
  const began = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - began) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const value = progress < 1 ? Math.round(start + (to - start) * eased) : to;
    el.textContent = String(value);
    el.dataset.shown = String(value);
    if (progress < 1) el._countFrame = window.requestAnimationFrame(tick);
  };
  el._countFrame = window.requestAnimationFrame(tick);
}

export function hapticTap(pattern = 12) {
  try { navigator.vibrate?.(pattern); } catch (_) {}
}

// A short burst of confetti for the good moments (last stage finished, order created, balance paid).
export function celebrate({ x = 0.5, y = 0.58, count = 26 } = {}) {
  hapticTap([16, 40, 22]);
  if (prefersReducedMotion()) return;
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.style.setProperty("--ox", `${x * 100}%`);
  layer.style.setProperty("--oy", `${y * 100}%`);
  const colors = ["var(--primary)", "var(--accent)", "var(--success)", "var(--rose)", "var(--info)", "#ffffff"];
  for (let index = 0; index < count; index += 1) {
    const piece = document.createElement("i");
    const angle = (Math.PI * 2 * index) / count + Math.random() * 0.7;
    const distance = 90 + Math.random() * 170;
    piece.style.setProperty("--x", `${Math.cos(angle) * distance}px`);
    piece.style.setProperty("--y", `${Math.sin(angle) * distance - 70}px`);
    piece.style.setProperty("--r", `${Math.round(Math.random() * 720 - 360)}deg`);
    piece.style.setProperty("--c", colors[index % colors.length]);
    piece.style.setProperty("--d", `${(Math.random() * 0.12).toFixed(2)}s`);
    if (index % 3 === 0) piece.className = "is-round";
    layer.appendChild(piece);
  }
  document.body.appendChild(layer);
  window.setTimeout(() => layer.remove(), 1500);
}

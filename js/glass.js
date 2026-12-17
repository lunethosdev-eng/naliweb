// Liquid Glass: física spring, rubber-band, especular que sigue al puntero y menú contextual iOS.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (/Chrome|Chromium/.test(navigator.userAgent) && !/iPhone|iPad|CriOS/.test(navigator.userAgent)) document.documentElement.classList.add('lg-svg'); // refracción SVG en backdrop-filter: solo Chromium

class Spring { constructor(v, k = 260, d = 18) { Object.assign(this, { v, t: v, vel: 0, k, d }); }
  step(dt) { this.vel += (-this.k * (this.v - this.t) - this.d * this.vel) * dt; this.v += this.vel * dt; }
  get rest() { return Math.abs(this.v - this.t) < .001 && Math.abs(this.vel) < .001; } }

const clamp = (n, m) => Math.max(-m, Math.min(m, n));
const rubber = (d, lim) => lim * (1 - Math.exp(-Math.abs(d) / lim)) * Math.sign(d); // resistencia elástica

export function initGlass(root = document) {
  root.querySelectorAll('[data-glass]').forEach(el => {
    if (el._glass) return; el._glass = true;
    const S = { x: new Spring(0), y: new Spring(0), s: new Spring(1, 300, 20), sx: new Spring(1, 220, 14), sy: new Spring(1, 220, 14) };
    let raf = 0, last = 0, down = null;
    const apply = () => { el.style.transform = `translate3d(${S.x.v}px,${S.y.v}px,0) scale(${S.s.v * S.sx.v},${S.s.v * S.sy.v})`; };
    const loop = t => { const dt = Math.min(.032, (t - last) / 1000 || .016); last = t;
      Object.values(S).forEach(p => p.step(dt)); apply();
      if (Object.values(S).every(p => p.rest) && !down) { el.style.transform = ''; raf = 0; } else raf = requestAnimationFrame(loop); };
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    const spec = e => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%'); el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%'); };

    el.addEventListener('pointermove', e => { spec(e);
      if (!down || reduce) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      S.x.t = rubber(dx, 18); S.y.t = rubber(dy, 18);                       // arrastre con resistencia
      S.sx.t = 1 + clamp(Math.abs(dx) / 600, .06); S.sy.t = 1 - clamp(Math.abs(dx) / 1400, .03) + clamp(Math.abs(dy) / 1000, .04); // jelly stretch
      kick(); });
    el.addEventListener('pointerdown', e => {
      if (e.button > 0) return; spec(e); el.classList.add('pressed'); down = { x: e.clientX, y: e.clientY };
      const r = el.getBoundingClientRect(), rp = document.createElement('span');
      rp.className = 'ripple'; rp.style.setProperty('--x', e.clientX - r.left + 'px'); rp.style.setProperty('--y', e.clientY - r.top + 'px');
      el.appendChild(rp); rp.addEventListener('animationend', () => rp.remove());
      if (!reduce) { S.s.t = .96; kick(); } });
    const up = () => { if (!down) return; down = null; el.classList.remove('pressed');
      S.x.t = S.y.t = 0; S.s.t = S.sx.t = S.sy.t = 1; kick(); };               // snap-back amortiguado
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, up));
  });
}

// Menú contextual estilo iOS (clic derecho o pulsación larga).
export function attachMenu(el, items) {
  let timer = 0, pt = null;
  const open = (x, y) => {
    document.querySelector('.ctx-overlay')?.remove();
    const ov = document.createElement('div'); ov.className = 'ctx-overlay';
    const m = document.createElement('div'); m.className = 'ctx-menu glass';
    items.forEach((it, i) => { const b = document.createElement('button'); b.textContent = it.label; b.style.setProperty('--i', i);
      b.onclick = () => { close(); it.action?.(el); }; m.appendChild(b); });
    ov.appendChild(m); document.body.appendChild(ov);
    const w = 220, h = items.length * 46 + 12, px = Math.min(x, innerWidth - w - 12), py = Math.min(y, innerHeight - h - 12);
    Object.assign(m.style, { left: Math.max(12, px) + 'px', top: Math.max(12, py) + 'px', transformOrigin: `${x - px}px ${y - py}px` });
    const close = () => { ov.classList.remove('open'); setTimeout(() => ov.remove(), 400); removeEventListener('keydown', esc); };
    const esc = e => e.key === 'Escape' && close();
    addEventListener('keydown', esc); ov.addEventListener('pointerdown', e => e.target === ov && close());
    ov.addEventListener('contextmenu', e => { e.preventDefault(); close(); });
    requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('open')));
    navigator.vibrate?.(12);
  };
  el.addEventListener('contextmenu', e => { e.preventDefault(); open(e.clientX, e.clientY); });
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; pt = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => open(pt.x, pt.y), 450); });
  el.addEventListener('pointermove', e => { if (pt && Math.hypot(e.clientX - pt.x, e.clientY - pt.y) > 10) clearTimeout(timer); });
  ['pointerup', 'pointercancel'].forEach(ev => el.addEventListener(ev, () => clearTimeout(timer)));
}

// «¡Chiripazo!»: letrero de carnaval sobre el escenario, con banderines, serpentinas y papelitos.
// No bloquea clics, no pide cerrar y se va solo en unos 2,5 s.

import { prefersReducedMotion } from './util.js';

export const CARNIVAL = ['#ffd60a', '#ff2e63', '#00b8f5', '#2dc653', '#ff7a00', '#9b5de5'];
const LIFE = 2600;

let current = null;

export function celebrate(stage, { title = '¡Chiripazo!', detail = '' } = {}) {
  if (!stage) return;
  current?.remove();
  const reduced = prefersReducedMotion();
  const root = document.createElement('div');
  root.className = `fiesta${reduced ? ' fiesta--calm' : ''}`;
  root.setAttribute('aria-hidden', 'true');

  // Banderines colgados de lado a lado.
  const flags = document.createElement('div');
  flags.className = 'fiesta-flags';
  const count = Math.max(9, Math.round(stage.clientWidth / 46));
  for (let i = 0; i < count; i++) {
    const f = document.createElement('span');
    f.style.setProperty('--c', CARNIVAL[i % CARNIVAL.length]);
    f.style.setProperty('--i', String(i));
    flags.append(f);
  }

  const sign = document.createElement('div');
  sign.className = 'fiesta-sign';
  const word = document.createElement('p');
  word.className = 'fiesta-word';
  [...title].forEach((ch, i) => {
    const s = document.createElement('span');
    s.textContent = ch;
    s.style.setProperty('--c', CARNIVAL[i % CARNIVAL.length]);
    s.style.setProperty('--i', String(i));
    s.style.setProperty('--r', `${(i % 2 ? 1 : -1) * (4 + (i * 7) % 6)}deg`);
    word.append(s);
  });
  sign.append(word);
  if (detail) {
    const d = document.createElement('p');
    d.className = 'fiesta-detail';
    d.textContent = detail;
    sign.append(d);
  }

  root.append(flags, sign);
  stage.append(root);
  current = root;
  if (!reduced) streamers(root, stage);
  setTimeout(() => root.classList.add('is-leaving'), LIFE - 450);
  setTimeout(() => {
    root.remove();
    if (current === root) current = null;
  }, LIFE);
}

// Serpentinas y papelitos que salen de las dos esquinas de abajo.
function streamers(root, stage) {
  const canvas = document.createElement('canvas');
  canvas.className = 'fiesta-canvas';
  root.prepend(canvas);
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const pick = () => CARNIVAL[Math.floor(Math.random() * CARNIVAL.length)];
  const power = Math.sqrt(h / 520);

  const parts = [];
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? w * 0.04 : w * 0.96;
    for (let i = 0; i < 44; i++) {
      const ribbon = i < 7;
      const ang = -Math.PI / 2 - side * (ribbon ? 0.35 + Math.random() * 0.35 : 0.2 + Math.random() * 0.6);
      const sp = (ribbon ? 15 + Math.random() * 6 : 11 + Math.random() * 9) * power;
      parts.push({
        kind: ribbon ? 'ribbon' : i % 3 === 0 ? 'dot' : 'paper',
        x: x0, y: h * 1.02,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
        size: 5 + Math.random() * 6,
        color: pick(),
        delay: Math.random() * 220,
        trail: [],
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  const start = performance.now();
  function frame(now) {
    const t = now - start;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = t < LIFE - 700 ? 1 : Math.max(0, (LIFE - t) / 700);
    for (const p of parts) {
      if (t < p.delay) continue;
      p.vy += 0.3 * power;
      p.vx *= 0.975;
      p.vy *= 0.985;
      if (p.kind === 'ribbon') {
        // La serpentina ondula de lado a lado mientras sube y cae, como una cinta de papel.
        const a = Math.atan2(p.vy, p.vx) + Math.sin((t - p.delay) / 110 + p.phase) * 0.09;
        const s = Math.hypot(p.vx, p.vy);
        p.vx = Math.cos(a) * s;
        p.vy = Math.sin(a) * s;
      }
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      if (p.kind === 'ribbon') {
        p.trail.push([p.x, p.y]);
        if (p.trail.length > 70) p.trail.shift();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        p.trail.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      } else if (p.kind === 'dot') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * Math.abs(Math.cos(p.rot * 2)) + 1);
        ctx.restore();
      }
    }
    if (t < LIFE && canvas.isConnected) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

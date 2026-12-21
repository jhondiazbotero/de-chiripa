// Motor de dibujo de los dados: proyección 3D propia sobre canvas 2D.

import { getShape, fitScale, quat, v3 } from './geometry.js';
import { randomFloat } from './rng.js';
import { clack } from './sound.js';
import { contrastText, hexToRgb, rgbToCss, prefersReducedMotion } from './util.js';

const FOCAL = 5.5;
const LIGHT = v3.norm([-0.38, 0.62, 0.72]);
const HALF = v3.norm(v3.add(LIGHT, [0, 0, 1]));
const FONT = '"Bricolage", ui-sans-serif, system-ui, sans-serif';
const FONT_PX = 100;
const BOUNCES = [
  { at: 0, len: 0.34, amp: 1 },
  { at: 0.34, len: 0.24, amp: 0.4 },
  { at: 0.58, len: 0.17, amp: 0.15 },
  { at: 0.75, len: 0.11, amp: 0.05 },
];

const PIPS = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
};

const easeOut = (t, p) => 1 - (1 - t) ** p;

export class DiceStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dice = [];
    this.config = { faces: [], count: 1, pips: false };
    this.metrics = new Map();
    this.fits = new Map();
    this.animating = false;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    document.fonts?.ready.then(() => {
      this.metrics.clear();
      this.fits.clear();
      this.draw();
    });
  }

  setConfig(config, results) {
    const sameShape = this.config.faces.length === config.faces.length;
    this.config = config;
    this.fits.clear();
    const shape = getShape(config.faces.length);
    const prev = this.dice;
    this.dice = Array.from({ length: config.count }, (_, i) => {
      const result = results?.[i] ?? (sameShape && prev[i] ? prev[i].result : 0);
      // Si la cara no cambia, se conserva la orientación para que editar no haga saltar el dado.
      const keep = sameShape && prev[i] && prev[i].result === result;
      return { result, q: keep ? prev[i].q : this.restingQuat(shape, result, i), x: 0, y: 0, h: 0 };
    });
    this.layout();
    this.draw();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.layout();
    this.draw();
  }

  // Reparte los dados en filas y calcula su tamaño en pantalla.
  layout() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const n = this.dice.length;
    if (!w || !h || !n) return;
    // Se prueba cada número de columnas y se queda el que deja los dados más grandes.
    const usableH = h * 0.82;
    let cols = 1;
    let best = 0;
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c);
      const s = Math.min(w / (c * 2.6), usableH / (r * 2.75));
      if (s > best + 0.5) { best = s; cols = c; }
    }
    const rows = Math.ceil(n / cols);
    this.size = Math.min(best, 210);
    const top = h * 0.47 - ((rows - 1) * this.size * 2.6) / 2;
    this.slots = this.dice.map((_, i) => {
      const row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? n - cols * (rows - 1) : cols;
      const col = i - row * cols;
      const gap = Math.min(this.size * 2.9, w / inRow);
      return [w / 2 + (col - (inRow - 1) / 2) * gap, top + row * this.size * 2.6];
    });
    if (!this.animating) {
      this.dice.forEach((d, i) => { [d.x, d.y] = this.slots[i]; d.h = 0; });
    }
  }

  // Orientación final: la cara del resultado mira a la cámara, vista en tres cuartos.
  restingQuat(shape, result, index) {
    const face = shape.faces.find((f) => f.label === result);
    const side = (index % 2 ? 1 : -1) * 0.5 + (randomFloat() - 0.5) * 0.5;
    const n = v3.norm([Math.tan(shape.tilt * 0.38 * side), Math.tan(shape.tilt * 0.92), 1]);
    const spin = (randomFloat() - 0.5) * 0.16;
    const ref = [Math.sin(spin), Math.cos(spin), 0];
    const u0 = v3.norm(v3.sub(ref, v3.mul(n, v3.dot(ref, n))));
    const r = v3.cross(u0, n);
    return quat.fromBases([face.right, face.up, face.n], [r, u0, n]);
  }

  roll(results) {
    const shape = getShape(this.config.faces.length);
    const reduced = prefersReducedMotion();
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const now = performance.now();
    this.dice.forEach((d, i) => {
      d.result = results[i];
      const target = this.restingQuat(shape, results[i], i);
      const [sx, sy] = this.slots[i];
      const side = randomFloat() < 0.5 ? -1 : 1;
      const from = [sx + side * w * (0.32 + randomFloat() * 0.2), sy + h * (0.28 + randomFloat() * 0.15)];
      const dir = v3.norm([sx - from[0], -(sy - from[1]), 0]);
      d.anim = {
        start: now + i * 85,
        dur: reduced ? 1 : 1500 + randomFloat() * 350,
        target,
        from,
        to: [sx, sy],
        axis1: v3.norm(v3.add(v3.cross(dir, [0, 0, 1]), [0, 0, (randomFloat() - 0.5) * 0.6])),
        turns1: (2.4 + randomFloat() * 1.6) * Math.PI * 2,
        axis2: v3.norm([randomFloat() - 0.5, randomFloat() - 0.5, randomFloat() - 0.5]),
        turns2: (0.8 + randomFloat() * 1.2) * Math.PI * 2,
        bounce: 0,
      };
    });
    this.animating = true;
    return new Promise((resolve) => {
      const frame = (t) => {
        const done = this.step(t);
        this.draw();
        if (done) {
          this.animating = false;
          resolve();
        } else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  step(now) {
    let done = true;
    for (const d of this.dice) {
      const a = d.anim;
      if (!a) continue;
      const t = Math.min(1, Math.max(0, (now - a.start) / a.dur));
      if (t < 1) done = false;
      const move = easeOut(t, 2.6);
      d.x = a.from[0] + (a.to[0] - a.from[0]) * move;
      d.y = a.from[1] + (a.to[1] - a.from[1]) * move;
      d.h = 0;
      for (let b = 0; b < BOUNCES.length; b++) {
        const seg = BOUNCES[b];
        if (t >= seg.at && t < seg.at + seg.len) {
          const u = (t - seg.at) / seg.len;
          d.h = seg.amp * 4 * u * (1 - u);
        }
        if (t >= seg.at + seg.len && a.bounce <= b) {
          a.bounce = b + 1;
          clack(seg.amp * 0.9 + 0.1);
        }
      }
      const r1 = quat.axisAngle(a.axis1, a.turns1 * (1 - easeOut(t, 3)));
      const r2 = quat.axisAngle(a.axis2, a.turns2 * (1 - easeOut(t, 2.2)));
      d.q = quat.mul(quat.mul(r1, r2), a.target);
      if (t >= 1) d.anim = null;
    }
    return done;
  }

  textMetrics(text) {
    if (!this.metrics.has(text)) {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = `700 ${FONT_PX}px ${FONT}`;
      const m = ctx.measureText(text);
      ctx.restore();
      const width = Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0));
      const asc = m.actualBoundingBoxAscent || FONT_PX * 0.72;
      const desc = m.actualBoundingBoxDescent || 0;
      this.metrics.set(text, { width, asc, desc });
    }
    return this.metrics.get(text);
  }

  labelScale(face, text, underline) {
    const key = `${face.label}|${text}|${underline}`;
    if (!this.fits.has(key)) {
      const m = this.textMetrics(text);
      const extra = underline ? 0.22 : 0;
      const s = fitScale(face, m.width / FONT_PX, (m.asc + m.desc) / FONT_PX + extra);
      this.fits.set(key, Math.min(s, face.inr * 1.12));
    }
    return this.fits.get(key);
  }

  draw() {
    const ctx = this.ctx;
    const dpr = this.dpr || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.dice.length || !this.size) return;
    const shape = getShape(this.config.faces.length);
    const order = this.dice.slice().sort((a, b) => a.y - b.y);
    for (const d of order) this.drawShadow(ctx, d, dpr);
    for (const d of order) this.drawDie(ctx, d, shape, dpr);
  }

  drawShadow(ctx, d, dpr) {
    const s = this.size;
    const lift = d.h * s * 1.6;
    const r = s * 1.05 * (1 + d.h * 0.4);
    ctx.setTransform(dpr, 0, 0, dpr * 0.34, dpr * d.x, dpr * (d.y + s * 0.78));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    const alpha = 0.55 / (1 + lift / s);
    g.addColorStop(0, `rgb(0 0 0 / ${alpha})`);
    g.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }

  project(p, cx, cy, scale) {
    const k = FOCAL / (FOCAL - p[2]);
    return [cx + p[0] * scale * k, cy - p[1] * scale * k];
  }

  drawDie(ctx, d, shape, dpr) {
    const faces = this.config.faces;
    const scale = this.size * (1 + d.h * 0.14);
    const cx = d.x;
    const cy = d.y - d.h * this.size * 1.6;
    const pts = shape.points.map((p) => quat.rotate(d.q, p));
    const screen = pts.map((p) => this.project(p, cx, cy, scale));
    const bodyHex = faces[0]?.color || '#f3efe6';
    const visible = [];

    for (const f of shape.faces) {
      const n = quat.rotate(d.q, f.n);
      const c = quat.rotate(d.q, f.c);
      const facing = v3.dot(n, v3.sub([0, 0, FOCAL], c));
      if (facing <= 0) continue;
      const hex = f.label >= 0 ? faces[f.label]?.color || bodyHex : bodyHex;
      const diffuse = Math.max(0, v3.dot(n, LIGHT));
      const spec = Math.max(0, v3.dot(n, HALF)) ** 60 * 0.24;
      const light = 0.46 + diffuse * 0.6;
      const tone = f.label >= 0 ? 1 : 0.62;
      const rgb = hexToRgb(hex).map((x) => x * light * tone + 255 * spec);
      visible.push({ f, n, c, rgb, light: light * tone, facing: facing / v3.len(v3.sub([0, 0, FOCAL], c)) });
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    for (const item of visible) {
      ctx.beginPath();
      item.f.v.forEach((i, k) => (k ? ctx.lineTo(...screen[i]) : ctx.moveTo(...screen[i])));
      ctx.closePath();
      ctx.fillStyle = rgbToCss(item.rgb);
      ctx.strokeStyle = rgbToCss(item.rgb);
      ctx.lineWidth = Math.max(1.5, scale * 0.05);
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgb(0 0 0 / 0.16)';
    for (const item of visible) {
      if (item.f.label < 0) continue;
      ctx.beginPath();
      item.f.v.forEach((i, k) => (k ? ctx.lineTo(...screen[i]) : ctx.moveTo(...screen[i])));
      ctx.closePath();
      ctx.stroke();
    }

    const top = Math.max(...visible.filter((it) => it.f.label >= 0).map((it) => it.facing));
    for (const item of visible) {
      if (item.f.label < 0 || item.facing < 0.12) continue;
      item.isTop = item.facing === top;
      this.drawLabel(ctx, item, d, cx, cy, scale, dpr);
    }
  }

  drawLabel(ctx, item, d, cx, cy, scale, dpr) {
    const { f, c } = item;
    const face = this.config.faces[f.label];
    if (!face) return;
    const n = this.config.faces.length;
    const usePips = this.config.pips && n === 6;
    const text = (face.text || '').trim();
    if (!usePips && !text) return;

    const right = quat.rotate(d.q, f.right);
    const up = quat.rotate(d.q, f.up);
    const p0 = this.project(c, cx, cy, scale);
    const step = 0.05;
    const pr = this.project(v3.add(c, v3.mul(right, step)), cx, cy, scale);
    const pu = this.project(v3.add(c, v3.mul(up, step)), cx, cy, scale);
    const ex = [(pr[0] - p0[0]) / step, (pr[1] - p0[1]) / step];
    const ey = [(pu[0] - p0[0]) / step, (pu[1] - p0[1]) / step];

    const ink = hexToRgb(contrastText(face.color)).map((x) => x * Math.min(1.08, item.light + 0.12));
    ctx.fillStyle = rgbToCss(ink);
    // Las caras de lado se atenúan para que la del resultado mande.
    ctx.globalAlpha = item.isTop ? 1 : Math.max(0, Math.min(0.6, 0.25 + (item.facing - 0.35) * 1.6));

    if (usePips) {
      const k = (f.inr * 0.6) / FONT_PX;
      ctx.setTransform(dpr * ex[0] * k, dpr * ex[1] * k, -dpr * ey[0] * k, -dpr * ey[1] * k, dpr * p0[0], dpr * p0[1]);
      for (const [px, py] of PIPS[f.label + 1]) {
        ctx.beginPath();
        ctx.arc(px * 85, -py * 85, 26, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const underline = n >= 9 && (text === '6' || text === '9');
      const s = this.labelScale(f, text, underline);
      const k = s / FONT_PX;
      const m = this.textMetrics(text);
      ctx.setTransform(dpr * ex[0] * k, dpr * ex[1] * k, -dpr * ey[0] * k, -dpr * ey[1] * k, dpr * p0[0], dpr * p0[1]);
      ctx.font = `700 ${FONT_PX}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const shift = underline ? -10 : 0;
      ctx.fillText(text, 0, (m.asc - m.desc) / 2 + shift);
      if (underline) ctx.fillRect(-m.width * 0.38, (m.asc - m.desc) / 2 + shift + 10, m.width * 0.76, 9);
    }
    ctx.globalAlpha = 1;
  }
}

// Motor de dibujo de los dados: proyección 3D propia sobre canvas 2D.

import { getShape, fitScale, quat, v3 } from './geometry.js';
import { randomFloat } from './rng.js';
import { clack } from './sound.js';
import { prefersReducedMotion } from './util.js';
import { MATERIALS } from './materials.js';
import { bakeFace } from './dice-skin.js';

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


const easeOut = (t, p) => 1 - (1 - t) ** p;

export class DiceStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dice = [];
    this.config = { faces: [], count: 1, pips: false };
    this.material = MATERIALS.plastico;
    this.metrics = new Map();
    this.fits = new Map();
    this.skins = new Map();
    this.animating = false;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    document.fonts?.ready.then(() => {
      this.metrics.clear();
      this.fits.clear();
      this.skins.clear();
      this.draw();
    });
  }

  setConfig(config, results) {
    const sameShape = this.config.faces.length === config.faces.length;
    this.config = config;
    this.material = MATERIALS[config.material] || MATERIALS.plastico;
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
      Object.assign(d, { ox: 0, oy: 0, vx: 0, vy: 0 });
    });
    this.hits = new Map();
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
      a.t = t;
      if (t >= 1) d.anim = null;
    }
    this.collide(now);
    return done;
  }

  // Choques entre dados: se empujan y suenan; el empujón se apaga al llegar a su lugar.
  collide(now) {
    const min = this.size * 1.9;
    const moving = this.dice.filter((d) => d.anim);
    for (let i = 0; i < moving.length; i++) {
      for (let j = i + 1; j < moving.length; j++) {
        const p = moving[i];
        const q = moving[j];
        const dx = q.x + q.ox - (p.x + p.ox);
        const dy = q.y + q.oy - (p.y + p.oy);
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= min) continue;
        const push = (min - dist) * 0.22;
        const nx = dx / dist;
        const ny = dy / dist;
        p.vx -= nx * push;
        p.vy -= ny * push;
        q.vx += nx * push;
        q.vy += ny * push;
        const key = `${this.dice.indexOf(p)}-${this.dice.indexOf(q)}`;
        if (now - (this.hits.get(key) || 0) > 280) {
          this.hits.set(key, now);
          clack(0.55);
        }
      }
    }
    for (const d of this.dice) {
      if (!d.anim) {
        d.ox = d.oy = d.vx = d.vy = 0;
        continue;
      }
      d.vx *= 0.82;
      d.vy *= 0.82;
      d.ox = (d.ox + d.vx) * 0.94;
      d.oy = (d.oy + d.vy) * 0.94;
      const fade = 1 - (d.anim.t || 0) ** 2;
      d.x += d.ox * fade;
      d.y += d.oy * fade;
    }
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

  // Sombra doble: una amplia y suave, y otra corta de contacto bajo el dado.
  drawShadow(ctx, d, dpr) {
    const s = this.size;
    const lift = d.h * s * 1.6;
    const fade = 1 / (1 + lift / s);
    for (const [r, alpha, dy] of [[s * 1.15 * (1 + d.h * 0.5), 0.42, 0.8], [s * 0.72, 0.5 * fade * fade, 0.74]]) {
      ctx.setTransform(dpr, 0, 0, dpr * 0.34, dpr * (d.x + s * 0.06), dpr * (d.y + s * dy));
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgb(0 0 0 / ${alpha * fade})`);
      g.addColorStop(1, 'rgb(0 0 0 / 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  project(p, cx, cy, scale) {
    const k = FOCAL / (FOCAL - p[2]);
    return [cx + p[0] * scale * k, cy - p[1] * scale * k];
  }

  // Luz según el material: difusa, brillo amplio, brillo fino y, en metal, reflejo del cielo.
  light(n) {
    const m = this.material;
    const diffuse = Math.max(0, v3.dot(n, LIGHT));
    const h = Math.max(0, v3.dot(n, HALF));
    const sky = m.sky ? (n[1] * 0.5 + 0.5) * m.sky : 0;
    return {
      l: m.ambient + diffuse * m.diffuse + sky,
      gloss: h ** 8 * m.gloss,
      spec: h ** m.specPow * m.spec,
    };
  }

  path(ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }

  // Textura de cada cara, en caché mientras no cambien color, texto, material ni tamaño.
  skin(f, k) {
    const faces = this.config.faces;
    const face = faces[f.label];
    const color = f.label >= 0 ? face?.color || faces[0]?.color : faces[0]?.color;
    const n = faces.length;
    const pips = f.label >= 0 && this.config.pips && n === 6 ? f.label + 1 : 0;
    const text = f.label >= 0 && !pips ? (face?.text || '').trim() : '';
    const underline = n >= 9 && (text === '6' || text === '9');
    const kind = this.config.material || 'plastico';
    const tone = f.label >= 0 ? color : shadeHex(color || '#f3efe6', 0.7);
    const key = [n, shapeKey(f), kind, tone, text, pips, k].join('|');
    let hit = this.skins.get(key);
    if (!hit) {
      hit = bakeFace({
        face: f, kind, color: tone || '#f3efe6', text, pips, underline,
        fit: (fc, t, u) => this.labelScale(fc, t, u),
        metrics: (t) => this.textMetrics(t),
      }, k);
      if (this.skins.size > 400) this.skins.clear();
      this.skins.set(key, hit);
    }
    return hit;
  }

  drawDie(ctx, d, shape, dpr) {
    const m = this.material;
    const scale = this.size * (1 + d.h * 0.14);
    const cx = d.x;
    const cy = d.y - d.h * this.size * 1.6;
    const pts = shape.points.map((p) => quat.rotate(d.q, p));
    const screen = pts.map((p) => this.project(p, cx, cy, scale));
    const k = Math.min(420, Math.max(48, Math.round((this.size * dpr * 1.1) / 16) * 16));
    const visible = [];
    const hidden = [];
    for (const f of shape.faces) {
      const n = quat.rotate(d.q, f.n);
      const c = quat.rotate(d.q, f.c);
      const toCam = v3.sub([0, 0, FOCAL], c);
      const item = { f, n, c, outer: f.v.map((i) => screen[i]), ...this.light(n) };
      (v3.dot(n, toCam) > 0 ? visible : hidden).push(item);
    }

    // Cristal: primero las caras de atrás, que se ven a través.
    if (m.alpha < 1) {
      for (const item of hidden) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 0.4;
        this.paintSkin(ctx, item, d, cx, cy, scale, dpr, k);
        ctx.globalAlpha = 1;
      }
    }

    // Silueta redondeada: contorno grueso oscuro que tapa las uniones.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.globalAlpha = m.alpha;
    for (const item of visible) {
      this.path(ctx, item.outer);
      const sk = this.skin(item.f, k);
      const avg = sk.avg || (sk.avg = averageColor(sk.canvas));
      const edge = `rgb(${avg.map((x) => x * Math.min(1, item.l) * 0.7).join(' ')})`;
      ctx.fillStyle = edge;
      ctx.strokeStyle = edge;
      ctx.lineWidth = Math.max(1.5, scale * 0.035);
      ctx.fill();
      ctx.stroke();
    }

    for (const item of visible) {
      ctx.globalAlpha = m.alpha;
      this.paintSkin(ctx, item, d, cx, cy, scale, dpr, k);
      ctx.globalAlpha = 1;
      this.paintLight(ctx, item, pts, screen, cx, cy, scale);
    }
  }

  // Ejes de la cara en pantalla: llevan la textura de la cara a su lugar.
  faceAxes(item, d, cx, cy, scale) {
    const { f, c } = item;
    const right = quat.rotate(d.q, f.right);
    const up = quat.rotate(d.q, f.up);
    const p0 = this.project(c, cx, cy, scale);
    const step = 0.05;
    const pr = this.project(v3.add(c, v3.mul(right, step)), cx, cy, scale);
    const pu = this.project(v3.add(c, v3.mul(up, step)), cx, cy, scale);
    return { p0, ex: [(pr[0] - p0[0]) / step, (pr[1] - p0[1]) / step], ey: [(pu[0] - p0[0]) / step, (pu[1] - p0[1]) / step] };
  }

  paintSkin(ctx, item, d, cx, cy, scale, dpr, k) {
    const sk = this.skin(item.f, k);
    const { p0, ex, ey } = this.faceAxes(item, d, cx, cy, scale);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.path(ctx, item.outer);
    ctx.clip();
    ctx.setTransform(dpr * ex[0] / k, dpr * ex[1] / k, -dpr * ey[0] / k, -dpr * ey[1] / k, dpr * p0[0], dpr * p0[1]);
    ctx.drawImage(sk.canvas, -sk.ox, -sk.oy);
    ctx.restore();
  }

  // Luz encima de la textura: sombra, brillo amplio en degradé, brillo fino y biseles.
  paintLight(ctx, item, pts, screen, cx, cy, scale) {
    const { f, n, c, outer, l, gloss, spec } = item;
    const m = this.material;
    this.path(ctx, outer);
    if (l < 1) {
      ctx.fillStyle = `rgb(0 0 0 / ${Math.min(0.85, 1 - l)})`;
      ctx.fill();
    }
    const [x0, y0] = this.project(c, cx, cy, scale);
    const reach = scale * Math.max(0.4, f.inr * 1.6);
    if (gloss > 0.01) {
      const g = ctx.createLinearGradient(x0 - LIGHT[0] * reach, y0 + LIGHT[1] * reach, x0 + LIGHT[0] * reach, y0 - LIGHT[1] * reach);
      g.addColorStop(0, `rgb(255 255 255 / ${Math.min(0.55, gloss)})`);
      g.addColorStop(1, 'rgb(255 255 255 / 0)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    if (spec > 0.01) {
      ctx.fillStyle = `rgb(255 255 255 / ${Math.min(0.6, spec)})`;
      ctx.fill();
    }
    if (!m.bevel || f.inr < 0.12) return;
    // Bisel: una franja por borde que se aclara o se oscurece según hacia dónde mira.
    const kIn = Math.min(0.3, m.bevel / f.inr);
    const outer3 = f.v.map((i) => pts[i]);
    const inner = outer3.map((p) => this.project(v3.add(c, v3.mul(v3.sub(p, c), 1 - kIn)), cx, cy, scale));
    for (let e = 0; e < outer3.length; e++) {
      const e2 = (e + 1) % outer3.length;
      const mid = v3.mul(v3.add(outer3[e], outer3[e2]), 0.5);
      const ne = v3.norm(v3.add(n, v3.mul(v3.norm(v3.sub(mid, c)), 0.9)));
      const le = this.light(ne);
      const diff = le.l - l;
      this.path(ctx, [screen[f.v[e]], screen[f.v[e2]], inner[e2], inner[e]]);
      ctx.fillStyle = diff > 0 ? `rgb(255 255 255 / ${Math.min(0.45, diff * 0.9 + le.spec * 0.8)})` : `rgb(0 0 0 / ${Math.min(0.45, -diff * 0.9)})`;
      ctx.fill();
    }
    // Cristal: las aristas brillan como el canto de un vidrio.
    if (m.glass) {
      ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
      ctx.lineWidth = 1.2;
      this.path(ctx, outer);
      ctx.stroke();
    }
  }
}

function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => Math.round(x * k));
  return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

function shapeKey(f) {
  return `${f.label}:${f.c.map((x) => x.toFixed(3)).join(',')}`;
}

function averageColor(canvas) {
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(Math.floor(canvas.width / 2) - 2, Math.floor(canvas.height / 2) - 2, 4, 4);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += data[i + j];
  return sum.map((x) => x / (data.length / 4));
}

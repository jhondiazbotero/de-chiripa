// Piel de los dados: cada cara se pinta una vez como textura con ruido 3D,
// así el mármol y la madera siguen de una cara a la vecina, y el número queda grabado.

import { v3 } from './geometry.js';

const FONT = '"Bricolage", ui-sans-serif, system-ui, sans-serif';
const FONT_PX = 100;
const DEFAULT_IVORY = '#f3efe6';

function hash(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);

function noise(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const w = fade(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
    l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
    w
  );
}

function fbm(x, y, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * f, y * f, z * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const lum = ([r, g, b]) => (0.2126 * r * r + 0.7152 * g * g + 0.0722 * b * b) / 65025;

// Color del material en un punto del dado (coordenadas del objeto).
function albedo(kind, base, p) {
  const [x, y, z] = p;
  if (kind === 'marmol') {
    // Vetas suaves que se abren y se pierden, sobre una nube lechosa; nunca negras.
    const warp = fbm(x * 1.4 + 7, y * 1.4, z * 1.4) * 3.4;
    const t = x * 1.1 + y * 0.8 + z * 0.5 + warp;
    const main = 1 - smooth(0, 0.24, Math.abs(Math.sin(t * 1.8)));
    const fadeMain = smooth(0.35, 0.7, fbm(x * 0.9, y * 0.9 + 11, z * 0.9));
    const t2 = y * 1.7 - x * 0.6 + fbm(x * 2.6 + 2, y * 2.6, z * 2.6 + 5) * 2.2;
    const thin = 1 - smooth(0, 0.12, Math.abs(Math.sin(t2 * 2.6)));
    const cloud = fbm(x * 2.4, y * 2.4 + 3, z * 2.4);
    // Mármol blanco: vetas grises. De color: vetas claras, como resina con remolinos.
    const sat = Math.max(...base) - Math.min(...base);
    const whiteish = lum(base) > 0.6 && sat < 40;
    const vein = whiteish ? base.map((c, i) => c * [0.62, 0.64, 0.7][i]) : base.map((c) => c + (255 - c) * 0.34);
    const body = base.map((c) => Math.min(255, c * (0.93 + 0.1 * cloud)));
    const halo = 1 - smooth(0, 0.7, Math.abs(Math.sin(t * 1.8)));
    const k = Math.min(0.85, main * 0.7 * (0.35 + fadeMain * 0.65) + halo * 0.16 * fadeMain + thin * 0.2);
    return body.map((c, i) => c + (vein[i] - c) * k);
  }
  if (kind === 'madera') {
    const natural = base.join() === hexRgb(DEFAULT_IVORY).join();
    const lightWood = natural ? [205, 150, 92] : base.map((c, i) => c * 0.6 + [205, 150, 92][i] * 0.4);
    const darkWood = lightWood.map((c) => c * 0.58);
    const r = Math.hypot(x + 0.35, y - 0.25) * 6.5 + fbm(x * 1.8, y * 1.8, z * 0.6 + 4) * 1.6 + z * 0.35;
    const ring = r - Math.floor(r);
    const band = smooth(0, 0.22, ring) * (1 - smooth(0.55, 1, ring));
    const grain = noise(x * 55, y * 55, z * 3) * 0.6 + noise(x * 140, y * 140, z * 6) * 0.4;
    const k = (0.42 + band * 0.58) * (0.9 + grain * 0.18);
    return darkWood.map((c, i) => c + (lightWood[i] - c) * k);
  }
  if (kind === 'metal') {
    const brush = noise(x * 3, y * 3, z * 120) * 0.6 + noise(x * 2, y * 2, z * 40) * 0.4;
    return base.map((c) => c * (0.86 + brush * 0.22));
  }
  const speck = noise(x * 60, y * 60, z * 60);
  return base.map((c) => c * (0.985 + speck * 0.03));
}

function inkFor(kind, base) {
  if (kind === 'madera') return [42, 24, 12];
  return lum(base) > 0.3 ? [24, 26, 33] : [250, 248, 242];
}

function insidePoly(poly, x, y) {
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < -1e-4) return false;
  }
  return true;
}

function edgeDistance(poly, x, y) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    d = Math.min(d, Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay));
  }
  return d;
}

const PIPS = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
};

// Pinta una cara: material, sombra suave cerca del borde y número o puntos grabados.
export function bakeFace({ face, kind, color, text, pips, underline, fit, metrics }, k) {
  const xs = face.poly.map((p) => p[0]);
  const ys = face.poly.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxY = Math.max(...ys);
  const w = Math.ceil((Math.max(...xs) - minX) * k) + 4;
  const h = Math.ceil((maxY - Math.min(...ys)) * k) + 4;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const base = hexRgb(color);
  const grow = face.poly.map(([x, y]) => [x * 1.06, y * 1.06]);
  for (let py = 0; py < h; py++) {
    const v = maxY - (py - 2 + 0.5) / k;
    for (let px = 0; px < w; px++) {
      const u = minX + (px - 2 + 0.5) / k;
      if (!insidePoly(grow, u, v)) continue;
      const p = v3.add(v3.add(face.c, v3.mul(face.right, u)), v3.mul(face.up, v));
      const rgb = albedo(kind, base, p);
      // Oclusión suave: el color baja un poco al acercarse al borde.
      const ao = 0.9 + 0.1 * smooth(0, face.inr * 0.35, edgeDistance(face.poly, u, v));
      const i = (py * w + px) * 4;
      img.data[i] = rgb[0] * ao;
      img.data[i + 1] = rgb[1] * ao;
      img.data[i + 2] = rgb[2] * ao;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Origen en el centro de la cara, eje y hacia abajo.
  const ox = -minX * k + 2;
  const oy = maxY * k + 2;
  const ink = inkFor(kind, base);
  const inkCss = `rgb(${ink.join(' ')})`;
  const deep = Math.max(1, k * 0.012);
  if (pips) {
    const r = face.inr * 0.156 * k;
    for (const [qx, qy] of PIPS[pips]) {
      const cx = ox + qx * face.inr * 0.51 * k;
      const cy = oy - qy * face.inr * 0.51 * k;
      const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
      g.addColorStop(0, `rgb(${ink.map((c) => c * 0.55).join(' ')})`);
      g.addColorStop(0.75, inkCss);
      g.addColorStop(1, `rgb(${ink.map((c) => Math.min(255, c + 40)).join(' ')})`);
      ctx.fillStyle = 'rgb(255 255 255 / 0.35)';
      ctx.beginPath();
      ctx.arc(cx + deep, cy + deep, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (text) {
    const s = fit(face, text, underline);
    const m = metrics(text);
    const scale = (s * k) / FONT_PX;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.font = `700 ${FONT_PX}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const shift = underline ? -10 : 0;
    const y = (m.asc - m.desc) / 2 + shift;
    const off = deep / scale;
    const draw = (fill, dx, dy) => {
      ctx.fillStyle = fill;
      ctx.fillText(text, dx, y + dy);
      if (underline) ctx.fillRect(-m.width * 0.38 + dx, y + 10 + dy, m.width * 0.76, 9);
    };
    // Grabado: borde claro abajo, sombra arriba y tinta dentro.
    draw('rgb(255 255 255 / 0.4)', off, off);
    draw('rgb(0 0 0 / 0.45)', -off * 0.6, -off * 0.6);
    draw(inkCss, 0, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { canvas, ox, oy };
}

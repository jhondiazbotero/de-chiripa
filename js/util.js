// Utilidades compartidas: colores, paletas y formato.

export const PALETTES = {
  neon: { name: 'Neón', colors: ['#ff4d6d', '#ffb703', '#3ddc97', '#4cc9f0', '#9b5de5', '#f15bb5', '#00bbf9', '#d6ff3f'] },
  caramelo: { name: 'Caramelo', colors: ['#ffadad', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff'] },
  tierra: { name: 'Tierra', colors: ['#bc4b51', '#f4a259', '#5b8e7d', '#8cb369', '#e9c46a', '#264653', '#d08c60', '#6d597a'] },
  noche: { name: 'Noche', colors: ['#1f2937', '#d6ff3f', '#374151', '#f4f3ee', '#111827', '#9ca3af', '#2b3445', '#e5e7eb'] },
};

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToCss([r, g, b], a = 1) {
  const c = (x) => Math.max(0, Math.min(255, Math.round(x)));
  return a === 1 ? `rgb(${c(r)} ${c(g)} ${c(b)})` : `rgb(${c(r)} ${c(g)} ${c(b)} / ${a})`;
}

// Luminancia relativa WCAG para decidir texto claro u oscuro.
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastText(hex) {
  return luminance(hex) > 0.36 ? '#14161d' : '#ffffff';
}

export function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToCss(a.map((x, i) => x + (b[i] - x) * t));
}

export const isHexColor = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

export function clamp(x, min, max) {
  return Math.max(min, Math.min(max, x));
}

export function timeLabel(ts) {
  return new Date(ts).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function debounce(fn, ms) {
  let id;
  return (...args) => {
    clearTimeout(id);
    id = setTimeout(() => fn(...args), ms);
  };
}

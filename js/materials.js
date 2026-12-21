// Materiales de los dados: cómo reciben la luz y la textura que llevan.

export const MATERIALS = {
  plastico: { name: 'Plástico', ambient: 0.46, diffuse: 0.6, specPow: 60, spec: 0.24, alpha: 1, bevel: 0.035 },
  marmol: { name: 'Mármol', ambient: 0.52, diffuse: 0.55, specPow: 70, spec: 0.3, alpha: 1, bevel: 0.035, texture: 'marble' },
  madera: { name: 'Madera', ambient: 0.5, diffuse: 0.58, specPow: 20, spec: 0.05, alpha: 1, bevel: 0.04, texture: 'wood' },
  metal: { name: 'Metal', ambient: 0.22, diffuse: 0.5, specPow: 22, spec: 0.42, sky: 0.3, alpha: 1, bevel: 0.03 },
  cristal: { name: 'Cristal', ambient: 0.62, diffuse: 0.35, specPow: 40, spec: 0.6, alpha: 0.55, bevel: 0 },
};

const SIZE = 384;
const cache = {};

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Vetas grises sobre blanco: al multiplicar con el color de la cara queda mármol de ese color.
function marble() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  const rnd = seeded(42);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 16; i++) {
    const x = rnd() * SIZE;
    const y = rnd() * SIZE;
    const g = ctx.createRadialGradient(x, y, 0, x, y, SIZE * (0.2 + rnd() * 0.3));
    g.addColorStop(0, 'rgb(0 0 0 / 0.06)');
    g.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let v = 0; v < 11; v++) {
    let x = rnd() * SIZE;
    let y = rnd() * SIZE;
    let a = rnd() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 60; k++) {
      a += (rnd() - 0.5) * 0.7;
      x += Math.cos(a) * 9;
      y += Math.sin(a) * 9;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgb(90 92 104 / ${0.12 + rnd() * 0.18})`;
    ctx.lineWidth = 1.5 + rnd() * 3.5;
    ctx.shadowColor = 'rgb(90 92 104 / 0.45)';
    ctx.shadowBlur = 10;
    ctx.stroke();
  }
  return c;
}

// Anillos de crecimiento ondulados.
function wood() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const warp = 7 * Math.sin(x * 0.021) + 3 * Math.sin(x * 0.067 + y * 0.013) + 1.5 * Math.sin(x * 0.31);
      const ring = Math.sin((y + warp * 1.6) * 0.085);
      const fine = Math.sin((y + warp * 2) * 0.6) * 0.12;
      const v = 0.74 + 0.16 * ring + fine * 0.5;
      const i = (y * SIZE + x) * 4;
      img.data[i] = 255 * Math.min(1, v + 0.12);
      img.data[i + 1] = 255 * Math.min(1, v * 0.9);
      img.data[i + 2] = 255 * Math.min(1, v * 0.72);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function texture(ctx, kind) {
  if (!cache[kind]) cache[kind] = ctx.createPattern(kind === 'wood' ? wood() : marble(), 'repeat');
  return cache[kind];
}

export const TEXTURE_SIZE = SIZE;

// Pinta las caras de las monedas en canvas: relieve, gráfila, desgaste y leyendas en arco.

const SERIF = '"Cinzel", "Times New Roman", serif';
const SANS = '"Bricolage", ui-sans-serif, system-ui, sans-serif';

export const METAL_PALETTES = {
  oro: { hi: '#fbe7a6', mid: '#d4a548', lo: '#94691f', deep: '#523a0f', ink: 'rgb(84 58 14 / 0.9)' },
  plata: { hi: '#ffffff', mid: '#c9ced6', lo: '#8c939e', deep: '#4c525b', ink: 'rgb(60 66 76 / 0.9)' },
  cobre: { hi: '#ffd2b0', mid: '#c67a49', lo: '#8a4724', deep: '#47210d', ink: 'rgb(74 34 12 / 0.9)' },
};

// Cada diseño define sus dos lados, el nombre de cada resultado y si admite metal.
export const COIN_DESIGNS = {
  antigua: { name: 'Antigua', labels: ['Cara', 'Sello'], sides: ['Número', 'Escudo'], metal: true },
  mil: { name: 'Estilo $1.000', labels: ['Cara', 'Sello'], sides: ['Tortuga', '1000 pesos'], metal: false },
  sino: { name: 'Sí o no', labels: ['Sí', 'No'], sides: ['Sí', 'No'], metal: false },
  propia: { name: 'Con tu texto', labels: null, sides: null, metal: true },
};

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

function metalFill(ctx, R, p, light = 1) {
  const g = ctx.createLinearGradient(-R, -R, R, R);
  g.addColorStop(0, p.hi);
  g.addColorStop(0.35 * light, p.mid);
  g.addColorStop(0.75, p.lo);
  g.addColorStop(1, p.deep);
  return g;
}

function disc(ctx, r) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
}

function ring(ctx, r1, r2) {
  ctx.beginPath();
  ctx.arc(0, 0, r2, 0, Math.PI * 2);
  ctx.arc(0, 0, r1, 0, Math.PI * 2, true);
}

// Relieve: sombra abajo a la derecha, luz arriba a la izquierda y el metal encima.
function emboss(ctx, depth, fill, draw) {
  ctx.save();
  ctx.translate(depth, depth);
  ctx.fillStyle = 'rgb(0 0 0 / 0.5)';
  ctx.strokeStyle = 'rgb(0 0 0 / 0.5)';
  draw();
  ctx.restore();
  ctx.save();
  ctx.translate(-depth * 0.7, -depth * 0.7);
  ctx.fillStyle = 'rgb(255 255 255 / 0.6)';
  ctx.strokeStyle = 'rgb(255 255 255 / 0.6)';
  draw();
  ctx.restore();
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  draw();
}

function beads(ctx, r, count, dot, p, depth) {
  emboss(ctx, depth * 0.6, p.mid, () => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, dot, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Leyenda en arco, arriba o abajo, siempre legible de izquierda a derecha.
function arcText(ctx, text, r, size, where, font = SERIF, weight = 700) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...text];
  const gap = size * 0.12;
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
  let a = where === 'top' ? -total / r / 2 : total / r / 2;
  chars.forEach((c, i) => {
    const half = widths[i] / 2 / r;
    a += where === 'top' ? half : -half;
    ctx.save();
    ctx.rotate(a);
    ctx.fillText(c, 0, where === 'top' ? -r : r);
    ctx.restore();
    a += where === 'top' ? half + gap / r : -(half + gap / r);
  });
}

function fitText(ctx, text, maxW, size, font, weight = 800) {
  let s = size;
  ctx.font = `${weight} ${s}px ${font}`;
  while (s > 8 && ctx.measureText(text).width > maxW) {
    s -= 1;
    ctx.font = `${weight} ${s}px ${font}`;
  }
  return s;
}

// Rayones y manchas de uso, siempre los mismos para el mismo lado.
function wear(ctx, R, seed, amount) {
  const rnd = seeded(seed);
  ctx.save();
  disc(ctx, R * 0.995);
  ctx.clip();
  for (let i = 0; i < 260 * amount; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * R;
    ctx.fillStyle = rnd() < 0.5 ? `rgb(40 30 10 / ${0.05 + rnd() * 0.08})` : `rgb(255 255 255 / ${0.04 + rnd() * 0.06})`;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, R * (0.004 + rnd() * 0.012), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = Math.max(0.6, R * 0.003);
  for (let i = 0; i < 26 * amount; i++) {
    const x = (rnd() - 0.5) * 1.7 * R;
    const y = (rnd() - 0.5) * 1.7 * R;
    const len = R * (0.05 + rnd() * 0.25);
    const ang = rnd() * Math.PI;
    ctx.strokeStyle = `rgb(255 255 255 / ${0.06 + rnd() * 0.08})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  // Pátina más oscura cerca del borde y en los huecos.
  const v = ctx.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
  v.addColorStop(0, 'rgb(0 0 0 / 0)');
  v.addColorStop(1, `rgb(30 22 6 / ${0.22 * amount})`);
  ctx.fillStyle = v;
  disc(ctx, R);
  ctx.fill();
  ctx.restore();
}

function sheen(ctx, R) {
  const g = ctx.createRadialGradient(-R * 0.35, -R * 0.45, 0, -R * 0.35, -R * 0.45, R * 1.1);
  g.addColorStop(0, 'rgb(255 255 255 / 0.32)');
  g.addColorStop(0.4, 'rgb(255 255 255 / 0.06)');
  g.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = g;
  disc(ctx, R);
  ctx.fill();
}

// Borde levantado y campo un poco hundido.
function base(ctx, R, p, fieldR) {
  ctx.fillStyle = metalFill(ctx, R, p);
  disc(ctx, R);
  ctx.fill();
  const rim = ctx.createLinearGradient(-R, -R, R, R);
  rim.addColorStop(0, p.hi);
  rim.addColorStop(0.5, p.lo);
  rim.addColorStop(1, p.deep);
  ctx.fillStyle = rim;
  ring(ctx, fieldR, R);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgb(0 0 0 / 0.35)';
  ctx.lineWidth = R * 0.012;
  disc(ctx, fieldR);
  ctx.stroke();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.35)';
  ctx.beginPath();
  ctx.arc(0, 0, fieldR - R * 0.012, Math.PI * 0.15, Math.PI * 1.05);
  ctx.stroke();
  const field = ctx.createRadialGradient(-R * 0.2, -R * 0.25, R * 0.1, 0, 0, fieldR);
  field.addColorStop(0, p.mid);
  field.addColorStop(1, p.lo);
  ctx.fillStyle = field;
  ctx.globalAlpha = 0.55;
  disc(ctx, fieldR - R * 0.012);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function laurel(ctx, R, p, depth) {
  emboss(ctx, depth, p.mid, () => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const a = Math.PI / 2 + side * (0.35 + i * 0.13);
        const r = R * 0.6;
        ctx.save();
        ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
        ctx.rotate(a + side * 0.9);
        ctx.beginPath();
        ctx.ellipse(0, 0, R * 0.055, R * 0.022, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  });
}

function shield(ctx, R) {
  const w = R * 0.34;
  const top = -R * 0.36;
  ctx.beginPath();
  ctx.moveTo(-w, top);
  ctx.lineTo(w, top);
  ctx.lineTo(w, top + R * 0.36);
  ctx.quadraticCurveTo(w, top + R * 0.66, 0, top + R * 0.8);
  ctx.quadraticCurveTo(-w, top + R * 0.66, -w, top + R * 0.36);
  ctx.closePath();
}

function star(ctx, x, y, r, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function paintAntique(ctx, R, side, p) {
  base(ctx, R, p, R * 0.9);
  beads(ctx, R * 0.85, 90, R * 0.014, p, R * 0.012);
  const d = R * 0.018;
  if (side === 0) {
    emboss(ctx, d, p.mid, () => arcText(ctx, 'REPÚBLICA DEL AZAR', R * 0.72, R * 0.1, 'top'));
    emboss(ctx, d * 1.6, p.mid, () => {
      ctx.font = `800 ${R * 0.78}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('1', 0, R * 0.2);
    });
    emboss(ctx, d, p.mid, () => {
      ctx.font = `700 ${R * 0.14}px ${SERIF}`;
      ctx.fillText('PESO', 0, R * 0.42);
    });
    laurel(ctx, R, p, d);
    emboss(ctx, d * 0.8, p.mid, () => arcText(ctx, '1899', R * 0.72, R * 0.09, 'bottom'));
  } else {
    // Sol detrás del escudo.
    ctx.save();
    ctx.strokeStyle = p.lo;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = R * 0.012;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38);
      ctx.lineTo(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62);
      ctx.stroke();
    }
    ctx.restore();
    emboss(ctx, d * 1.4, p.mid, () => {
      shield(ctx, R);
      ctx.fill();
    });
    ctx.save();
    shield(ctx, R);
    ctx.clip();
    ctx.fillStyle = p.lo;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(-R, -R * 0.12, R * 2, R * 0.13);
    ctx.restore();
    emboss(ctx, d, p.hi, () => {
      star(ctx, 0, -R * 0.2, R * 0.09);
      ctx.fill();
      star(ctx, -R * 0.15, R * 0.16, R * 0.05);
      ctx.fill();
      star(ctx, R * 0.15, R * 0.16, R * 0.05);
      ctx.fill();
    });
    emboss(ctx, d, p.mid, () => arcText(ctx, 'LIBERTAD Y ORDEN', R * 0.72, R * 0.1, 'top'));
    emboss(ctx, d * 0.8, p.mid, () => arcText(ctx, '★ SELLO ★', R * 0.72, R * 0.09, 'bottom'));
  }
  wear(ctx, R, 101 + side * 7, 1);
  sheen(ctx, R);
}

function waves(ctx, R, from, to, p, rows) {
  ctx.save();
  ctx.lineWidth = R * 0.016;
  ctx.lineCap = 'round';
  for (let k = 0; k < rows; k++) {
    const y = from + ((to - from) * k) / (rows - 1);
    const amp = R * (0.025 + 0.01 * (k % 2));
    ctx.beginPath();
    for (let x = -R; x <= R; x += R * 0.02) ctx.lineTo(x, y + Math.sin(x / (R * 0.09) + k) * amp);
    ctx.strokeStyle = 'rgb(0 0 0 / 0.28)';
    ctx.stroke();
    ctx.translate(-R * 0.006, -R * 0.006);
    ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
    ctx.stroke();
    ctx.translate(R * 0.006, R * 0.006);
  }
  ctx.restore();
}

function turtle(ctx, R, p) {
  const d = R * 0.024;
  ctx.save();
  ctx.translate(-R * 0.1, R * 0.02);
  ctx.rotate(-0.5);
  emboss(ctx, d, p.mid, () => {
    for (const [x, y, rx, ry, rot] of [[-0.2, -0.17, 0.17, 0.05, -0.6], [0.2, -0.17, 0.17, 0.05, 0.6], [-0.15, 0.17, 0.09, 0.04, 0.5], [0.15, 0.17, 0.09, 0.04, -0.5]]) {
      ctx.beginPath();
      ctx.ellipse(x * R, y * R, rx * R, ry * R, rot, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.29, R * 0.06, R * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  emboss(ctx, d * 1.4, '#b4bac4', () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.17, R * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Escudos del caparazón.
  ctx.strokeStyle = p.lo;
  ctx.lineWidth = R * 0.012;
  for (const y of [-0.1, 0.02, 0.13]) {
    ctx.beginPath();
    ctx.ellipse(0, y * R, R * 0.045, R * 0.05, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-R * 0.15, -R * 0.04);
  ctx.lineTo(R * 0.15, -R * 0.04);
  ctx.moveTo(-R * 0.15, R * 0.08);
  ctx.lineTo(R * 0.15, R * 0.08);
  ctx.stroke();
  ctx.restore();
}

function paintMil(ctx, R, side) {
  const gold = METAL_PALETTES.oro;
  const silver = METAL_PALETTES.plata;
  const core = R * 0.7;
  base(ctx, R, gold, R * 0.92);
  ctx.fillStyle = metalFill(ctx, R, silver);
  disc(ctx, core);
  ctx.fill();
  ctx.strokeStyle = 'rgb(0 0 0 / 0.4)';
  ctx.lineWidth = R * 0.012;
  disc(ctx, core);
  ctx.stroke();
  beads(ctx, R * 0.88, 80, R * 0.012, gold, R * 0.01);
  beads(ctx, core * 0.92, 64, R * 0.01, silver, R * 0.008);
  const d = R * 0.014;
  if (side === 0) {
    emboss(ctx, d, gold.mid, () => arcText(ctx, 'AGUA · AGUA · AGUA · AGUA', R * 0.8, R * 0.075, 'top', SANS, 800));
    emboss(ctx, d, gold.mid, () => arcText(ctx, 'REPÚBLICA DE COLOMBIA', R * 0.8, R * 0.075, 'bottom', SANS, 800));
    ctx.save();
    disc(ctx, core * 0.88);
    ctx.clip();
    waves(ctx, R, R * 0.12, R * 0.58, silver, 6);
    ctx.restore();
    turtle(ctx, R, silver);
    emboss(ctx, d * 0.6, silver.lo, () => {
      ctx.font = `800 ${R * 0.062}px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText('TORTUGA CAGUAMA', R * 0.16, R * 0.5);
    });
  } else {
    emboss(ctx, d, gold.mid, () => arcText(ctx, 'CUIDAR EL AGUA', R * 0.8, R * 0.075, 'top', SANS, 800));
    emboss(ctx, d, gold.mid, () => arcText(ctx, '2012', R * 0.8, R * 0.08, 'bottom', SANS, 800));
    emboss(ctx, d * 1.4, silver.mid, () => {
      ctx.font = `800 ${R * 0.34}px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('1000', 0, -R * 0.06);
      ctx.font = `800 ${R * 0.1}px ${SANS}`;
      ctx.fillText('PESOS', 0, R * 0.1);
    });
    ctx.save();
    disc(ctx, core * 0.88);
    ctx.clip();
    waves(ctx, R, R * 0.28, R * 0.6, silver, 5);
    ctx.restore();
  }
  wear(ctx, R, 303 + side * 11, 0.45);
  sheen(ctx, R);
}

function paintYesNo(ctx, R, side) {
  const silver = METAL_PALETTES.plata;
  base(ctx, R, silver, R * 0.9);
  beads(ctx, R * 0.85, 72, R * 0.013, silver, R * 0.01);
  const enamel = side === 0 ? ['#3be07f', '#15994c', '#0b5c2c'] : ['#ff7b7b', '#d62839', '#7d1020'];
  const g = ctx.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.05, 0, 0, R * 0.74);
  g.addColorStop(0, enamel[0]);
  g.addColorStop(0.6, enamel[1]);
  g.addColorStop(1, enamel[2]);
  ctx.fillStyle = g;
  disc(ctx, R * 0.74);
  ctx.fill();
  ctx.strokeStyle = 'rgb(0 0 0 / 0.35)';
  ctx.lineWidth = R * 0.02;
  disc(ctx, R * 0.74);
  ctx.stroke();
  const d = R * 0.016;
  emboss(ctx, d, '#ffffff', () => {
    ctx.lineWidth = R * 0.09;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (side === 0) {
      ctx.moveTo(-R * 0.26, -R * 0.08);
      ctx.lineTo(-R * 0.07, R * 0.1);
      ctx.lineTo(R * 0.28, -R * 0.3);
    } else {
      ctx.moveTo(-R * 0.22, -R * 0.3);
      ctx.lineTo(R * 0.22, R * 0.1);
      ctx.moveTo(R * 0.22, -R * 0.3);
      ctx.lineTo(-R * 0.22, R * 0.1);
    }
    ctx.stroke();
  });
  emboss(ctx, d, '#ffffff', () => {
    ctx.font = `800 ${R * 0.2}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(side === 0 ? 'SÍ' : 'NO', 0, R * 0.46);
  });
  sheen(ctx, R);
}

function paintCustom(ctx, R, side, p, label) {
  base(ctx, R, p, R * 0.9);
  beads(ctx, R * 0.85, 84, R * 0.013, p, R * 0.012);
  const d = R * 0.018;
  const text = label.toUpperCase();
  const size = fitText(ctx, text, R * 1.15, R * 0.36, SERIF);
  emboss(ctx, d * 1.4, p.mid, () => {
    ctx.font = `800 ${size}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, R * 0.02);
  });
  emboss(ctx, d, p.hi, () => {
    star(ctx, 0, -R * 0.5, R * 0.07);
    ctx.fill();
    star(ctx, -R * 0.2, R * 0.5, R * 0.045);
    ctx.fill();
    star(ctx, 0, R * 0.54, R * 0.045);
    ctx.fill();
    star(ctx, R * 0.2, R * 0.5, R * 0.045);
    ctx.fill();
  });
  emboss(ctx, d * 0.7, p.mid, () => arcText(ctx, side === 0 ? 'LADO UNO' : 'LADO DOS', R * 0.72, R * 0.085, 'top'));
  wear(ctx, R, 505 + side * 13, 0.6);
  sheen(ctx, R);
}

const cache = new Map();

// Devuelve una URL de imagen del lado pedido, en caché por diseño, metal, texto y tamaño.
export function coinFaceURL({ design, metal, labels }, side, px) {
  const size = Math.max(96, Math.min(640, Math.round(px / 32) * 32));
  const key = [design, metal, labels.join('|'), side, size].join('·');
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const R = size / 2;
  ctx.translate(R, R);
  ctx.save();
  disc(ctx, R);
  ctx.clip();
  const p = METAL_PALETTES[metal] || METAL_PALETTES.oro;
  if (design === 'mil') paintMil(ctx, R, side);
  else if (design === 'sino') paintYesNo(ctx, R, side);
  else if (design === 'propia') paintCustom(ctx, R, side, p, labels[side]);
  else paintAntique(ctx, R, side, p);
  ctx.restore();
  const url = canvas.toDataURL('image/png');
  if (cache.size > 40) cache.clear();
  cache.set(key, url);
  return url;
}

export function edgeColors(design, metal) {
  const p = design === 'mil' ? METAL_PALETTES.oro : design === 'sino' ? METAL_PALETTES.plata : METAL_PALETTES[metal] || METAL_PALETTES.oro;
  return { light: p.mid, dark: p.deep };
}

export async function loadCoinFonts() {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load(`700 40px ${SERIF}`),
    document.fonts.load(`800 40px ${SANS}`),
  ]).catch(() => {});
}

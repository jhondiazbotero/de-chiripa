// Geometría de los dados: vectores, cuaterniones y sólidos de N caras.

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
};

// Cuaterniones como [w, x, y, z].
export const quat = {
  identity: () => [1, 0, 0, 0],
  axisAngle(axis, angle) {
    const a = v3.norm(axis);
    const s = Math.sin(angle / 2);
    return [Math.cos(angle / 2), a[0] * s, a[1] * s, a[2] * s];
  },
  mul(a, b) {
    const [aw, ax, ay, az] = a;
    const [bw, bx, by, bz] = b;
    return [
      aw * bw - ax * bx - ay * by - az * bz,
      aw * bx + ax * bw + ay * bz - az * by,
      aw * by - ax * bz + ay * bw + az * bx,
      aw * bz + ax * by - ay * bx + az * bw,
    ];
  },
  rotate(q, p) {
    const u = [q[1], q[2], q[3]];
    const t = v3.mul(v3.cross(u, p), 2);
    return v3.add(v3.add(p, v3.mul(t, q[0])), v3.cross(u, t));
  },
  // m en filas: m[fila][columna].
  fromMatrix(m) {
    const tr = m[0][0] + m[1][1] + m[2][2];
    let w, x, y, z;
    if (tr > 0) {
      const s = Math.sqrt(tr + 1) * 2;
      w = s / 4; x = (m[2][1] - m[1][2]) / s; y = (m[0][2] - m[2][0]) / s; z = (m[1][0] - m[0][1]) / s;
    } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
      const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2;
      w = (m[2][1] - m[1][2]) / s; x = s / 4; y = (m[0][1] + m[1][0]) / s; z = (m[0][2] + m[2][0]) / s;
    } else if (m[1][1] > m[2][2]) {
      const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2;
      w = (m[0][2] - m[2][0]) / s; x = (m[0][1] + m[1][0]) / s; y = s / 4; z = (m[1][2] + m[2][1]) / s;
    } else {
      const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2;
      w = (m[1][0] - m[0][1]) / s; x = (m[0][2] + m[2][0]) / s; y = (m[1][2] + m[2][1]) / s; z = s / 4;
    }
    const l = Math.hypot(w, x, y, z);
    return [w / l, x / l, y / l, z / l];
  },
  // Rotación que lleva la base (r, u, n) de una cara a la base destino.
  fromBases(from, to) {
    const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => from.reduce((acc, f, k) => acc + to[k][i] * f[j], 0)));
    return quat.fromMatrix(m);
  },
};

const PHI = (1 + Math.sqrt(5)) / 2;
const EPS = 1e-6;

// Caras de la envolvente convexa por fuerza bruta (pocos vértices).
function hull(points) {
  const faces = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        let nrm = v3.cross(v3.sub(points[j], points[i]), v3.sub(points[k], points[i]));
        if (v3.len(nrm) < 1e-9) continue;
        nrm = v3.norm(nrm);
        const d = v3.dot(nrm, points[i]);
        let pos = false;
        let neg = false;
        for (let m = 0; m < n && !(pos && neg); m++) {
          const s = v3.dot(nrm, points[m]) - d;
          if (s > EPS) pos = true;
          else if (s < -EPS) neg = true;
        }
        if (pos && neg) continue;
        if (pos) nrm = v3.mul(nrm, -1);
        if (faces.some((f) => v3.dot(f.n, nrm) > 1 - EPS)) continue;
        const dd = v3.dot(nrm, points[i]);
        const idx = [];
        for (let m = 0; m < n; m++) if (Math.abs(v3.dot(nrm, points[m]) - dd) < EPS) idx.push(m);
        faces.push({ v: orderAround(points, idx, nrm), n: nrm });
      }
    }
  }
  return faces;
}

function centroid(points, idx) {
  return v3.mul(idx.reduce((acc, i) => v3.add(acc, points[i]), [0, 0, 0]), 1 / idx.length);
}

// Ordena los vértices en sentido antihorario visto desde afuera.
function orderAround(points, idx, normal) {
  const c = centroid(points, idx);
  const a = v3.norm(v3.sub(points[idx[0]], c));
  const b = v3.cross(normal, a);
  const angle = (i) => {
    const d = v3.sub(points[i], c);
    return Math.atan2(v3.dot(d, b), v3.dot(d, a));
  };
  return idx.slice().sort((p, q) => angle(p) - angle(q));
}

function signs(list) {
  return list.flatMap((p) => {
    let out = [p];
    for (let axis = 0; axis < 3; axis++) {
      if (p[axis] === 0) continue;
      out = out.flatMap((q) => [q, q.map((x, i) => (i === axis ? -x : x))]);
    }
    return out;
  });
}

function trapezohedron(n) {
  const c = Math.cos(Math.PI / n);
  const a = (1 - c) / (1 + c);
  const pts = [[0, 0, 1], [0, 0, -1]];
  for (let k = 0; k < 2 * n; k++) {
    const t = (k * Math.PI) / n;
    pts.push([Math.cos(t), Math.sin(t), k % 2 ? -a : a]);
  }
  return pts;
}

function fromHull(points, upRule) {
  const faces = hull(points).map((f) => {
    const c = centroid(points, f.v);
    let up;
    if (upRule === 'pole') {
      const pole = f.v.reduce((best, i) => (Math.abs(points[i][2]) > Math.abs(points[best][2]) ? i : best), f.v[0]);
      up = v3.sub(points[pole], c);
    } else if (f.v.length % 2 === 0) {
      up = v3.sub(v3.mul(v3.add(points[f.v[0]], points[f.v[1]]), 0.5), c);
    } else {
      up = v3.sub(points[f.v[0]], c);
    }
    return { v: f.v, n: f.n, up, labeled: true };
  });
  return { points, faces };
}

// Prisma acostado: las caras laterales son los resultados.
function prism(n) {
  const len = n <= 4 ? 2 : 2.4;
  const pts = [];
  const offset = Math.PI / n;
  for (let k = 0; k < n; k++) {
    const t = (2 * Math.PI * k) / n + offset;
    pts.push([-len / 2, Math.cos(t), Math.sin(t)]);
    pts.push([len / 2, Math.cos(t), Math.sin(t)]);
  }
  const faces = [];
  const axis = [1, 0, 0];
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const idx = [2 * k, 2 * k2, 2 * k2 + 1, 2 * k + 1];
    const mid = (2 * Math.PI * (k + 0.5)) / n + offset;
    const nrm = [0, Math.cos(mid), Math.sin(mid)];
    faces.push({ v: orderAround(pts, idx, nrm), n: nrm, up: v3.cross(nrm, axis), labeled: true });
  }
  const left = [];
  const right = [];
  for (let k = 0; k < n; k++) { left.push(2 * k); right.push(2 * k + 1); }
  faces.push({ v: orderAround(pts, left, [-1, 0, 0]), n: [-1, 0, 0], up: [0, 1, 0], labeled: false });
  faces.push({ v: orderAround(pts, right, [1, 0, 0]), n: [1, 0, 0], up: [0, 1, 0], labeled: false });
  return { points: pts, faces };
}

function coin() {
  const seg = 44;
  const half = 0.09;
  const pts = [];
  for (let k = 0; k < seg; k++) {
    const t = (2 * Math.PI * k) / seg;
    pts.push([Math.cos(t), Math.sin(t), half]);
    pts.push([Math.cos(t), Math.sin(t), -half]);
  }
  const top = [];
  const bottom = [];
  const faces = [];
  for (let k = 0; k < seg; k++) {
    top.push(2 * k);
    bottom.push(2 * k + 1);
    const k2 = (k + 1) % seg;
    const mid = (2 * Math.PI * (k + 0.5)) / seg;
    const nrm = [Math.cos(mid), Math.sin(mid), 0];
    faces.push({ v: orderAround(pts, [2 * k, 2 * k2, 2 * k2 + 1, 2 * k + 1], nrm), n: nrm, up: [0, 0, 1], labeled: false });
  }
  faces.unshift({ v: orderAround(pts, bottom, [0, 0, -1]), n: [0, 0, -1], up: [0, 1, 0], labeled: true });
  faces.unshift({ v: orderAround(pts, top, [0, 0, 1]), n: [0, 0, 1], up: [0, 1, 0], labeled: true });
  return { points: pts, faces };
}

export function shapeInfo(n) {
  if (n === 2) return { kind: 'coin', name: 'Moneda', size: 0.95 };
  if (n === 4) return { kind: 'tetra', name: 'Tetraedro', size: 1.2 };
  if (n === 6) return { kind: 'cube', name: 'Cubo', size: 1 };
  if (n === 8) return { kind: 'octa', name: 'Octaedro', size: 1.05 };
  if (n === 12) return { kind: 'dodeca', name: 'Dodecaedro', size: 1 };
  if (n === 20) return { kind: 'icosa', name: 'Icosaedro', size: 1 };
  if (n % 2 === 0 && n >= 10 && n <= 24) return { kind: 'trap', name: 'Trapezoedro', size: 1 };
  return { kind: 'prism', name: 'Prisma', size: 1.05 };
}

function build(n, kind) {
  switch (kind) {
    case 'coin': return coin();
    case 'tetra': return fromHull([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]);
    case 'cube': return fromHull(signs([[1, 1, 1]]));
    case 'octa': return fromHull(signs([[1, 0, 0], [0, 1, 0], [0, 0, 1]]));
    case 'icosa': return fromHull(signs([[0, 1, PHI], [1, PHI, 0], [PHI, 0, 1]]));
    case 'dodeca': return fromHull(signs([[1, 1, 1], [0, 1 / PHI, PHI], [1 / PHI, PHI, 0], [PHI, 0, 1 / PHI]]));
    case 'trap': return fromHull(trapezohedron(n / 2), 'pole');
    default: return prism(n);
  }
}

// Numeración como en los dados reales: caras opuestas suman N + 1.
function assignLabels(faces) {
  const labeled = faces.filter((f) => f.labeled);
  const total = labeled.length;
  const order = labeled.slice().sort((a, b) => b.n[1] - a.n[1] || Math.atan2(a.n[2], a.n[0]) - Math.atan2(b.n[2], b.n[0]));
  const opposite = (f) => labeled.find((g) => g !== f && v3.dot(g.n, f.n) < -1 + 1e-4);
  const paired = labeled.every((f) => opposite(f));
  if (!paired) {
    order.forEach((f, i) => { f.label = i; });
    return;
  }
  let low = 0;
  for (const f of order) {
    if (f.label !== undefined) continue;
    f.label = low;
    opposite(f).label = total - 1 - low;
    low++;
  }
}

function inside(poly, x, y) {
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0) return false;
  }
  return true;
}

function finalize(raw, size) {
  const radius = Math.max(...raw.points.map((p) => v3.len(p)));
  const points = raw.points.map((p) => v3.mul(p, size / radius));
  const faces = raw.faces.map((f) => {
    const c = centroid(points, f.v);
    const n = v3.norm(f.n);
    const up = v3.norm(v3.sub(f.up, v3.mul(n, v3.dot(f.up, n))));
    const right = v3.cross(up, n);
    const poly = f.v.map((i) => {
      const d = v3.sub(points[i], c);
      return [v3.dot(d, right), v3.dot(d, up)];
    });
    let inr = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i];
      const [bx, by] = poly[(i + 1) % poly.length];
      inr = Math.min(inr, Math.abs(ax * by - ay * bx) / Math.hypot(bx - ax, by - ay));
    }
    return { v: f.v, n, c, up, right, poly, inr, labeled: f.labeled };
  });
  assignLabels(faces);
  faces.forEach((f) => { if (!f.labeled) f.label = -1; });
  // Inclinación de la vista: menor que media separación entre caras vecinas,
  // así la cara del resultado siempre es la que más mira a la cámara.
  let minAngle = Math.PI;
  for (const f of faces) {
    if (!f.labeled) continue;
    for (const g of faces) {
      if (g !== f) minAngle = Math.min(minAngle, Math.acos(Math.max(-1, Math.min(1, v3.dot(f.n, g.n)))));
    }
  }
  return { points, faces, minAngle };
}

const cache = new Map();

export function getShape(n) {
  if (!cache.has(n)) {
    const info = shapeInfo(n);
    const shape = finalize(build(n, info.kind), info.size);
    // En los prismas la cara vecina queda muy de frente: se inclina menos la vista.
    const tilt = Math.min(0.4, shape.minAngle * (info.kind === 'prism' ? 0.28 : 0.45));
    cache.set(n, { ...shape, tilt, info });
  }
  return cache.get(n);
}

// Mayor escala de un rectángulo (w x h por unidad) que cabe en la cara con margen.
export function fitScale(face, ratioW, ratioH, margin = 0.82) {
  const poly = face.poly.map(([x, y]) => [x * margin, y * margin]);
  let lo = 0;
  let hi = face.inr * 3;
  for (let i = 0; i < 18; i++) {
    const s = (lo + hi) / 2;
    const w = (ratioW * s) / 2;
    const h = (ratioH * s) / 2;
    const ok = inside(poly, -w, -h) && inside(poly, w, -h) && inside(poly, w, h) && inside(poly, -w, h);
    if (ok) lo = s;
    else hi = s;
  }
  return lo;
}

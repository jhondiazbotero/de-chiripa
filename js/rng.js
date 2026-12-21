// Azar con la API criptográfica del navegador, sin sesgo de módulo.

const buf = new Uint32Array(1);

export function randomInt(n) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n debe ser un entero positivo');
  const limit = 2 ** 32 - (2 ** 32 % n);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % n;
}

export function randomFloat() {
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}

export function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

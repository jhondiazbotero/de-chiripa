// Modo números al azar: rango, cantidad, sin repetir y animación de tragamonedas.

import { randomInt } from './rng.js';
import { store } from './store.js';
import { chime, tick, unlockAudio } from './sound.js';
import { clamp, debounce, prefersReducedMotion, timeLabel } from './util.js';

const LIMIT = 999999999;
const MAX_COUNT = 1000;
const SCRAMBLE_MAX = 60;
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('es-CO');

export function sanitizeNumbers(raw) {
  const s = { min: 1, max: 100, count: 1, unique: true, sorted: false, history: [], last: [] };
  if (!raw || typeof raw !== 'object') return s;
  for (const k of ['min', 'max']) if (Number.isInteger(raw[k]) && Math.abs(raw[k]) <= LIMIT) s[k] = raw[k];
  if (Number.isInteger(raw.count)) s.count = clamp(raw.count, 1, MAX_COUNT);
  s.unique = raw.unique !== false;
  s.sorted = raw.sorted === true;
  if (Array.isArray(raw.history)) s.history = raw.history.filter((h) => h && Array.isArray(h.r)).slice(0, 20);
  if (Array.isArray(raw.last)) s.last = raw.last.filter((x) => Number.isInteger(x)).slice(0, MAX_COUNT);
  return s;
}

// Sin repetir: Fisher-Yates parcial sobre el rango, con un mapa en vez de un arreglo enorme.
export function drawNumbers(min, max, count, unique) {
  const size = max - min + 1;
  if (!unique) return Array.from({ length: count }, () => min + randomInt(size));
  const swapped = new Map();
  const out = [];
  for (let i = 0; i < count; i++) {
    const j = i + randomInt(size - i);
    const vi = swapped.has(i) ? swapped.get(i) : i;
    const vj = swapped.has(j) ? swapped.get(j) : j;
    swapped.set(j, vi);
    out.push(min + vj);
  }
  return out;
}

export class NumbersMode {
  constructor(app) {
    this.app = app;
    this.state = sanitizeNumbers(store.get('numbers', null));
    this.busy = false;
    this.el = {
      stage: $('num-stage'),
      display: $('num-display'),
      go: $('num-go'),
      min: $('num-min'),
      max: $('num-max'),
      count: $('num-count'),
      unique: $('num-unique'),
      sorted: $('num-sorted'),
      rangeError: $('num-range-error'),
      countError: $('num-count-error'),
      summary: $('num-summary'),
      copy: $('num-copy'),
      history: $('num-history'),
      historyEmpty: $('num-history-empty'),
    };
    this.save = debounce(() => store.set('numbers', this.state), 200);
    this.syncForm();
    this.bind();
    this.validate();
    this.render(this.state.last, false);
    this.renderHistory();
  }

  syncForm() {
    const { min, max, count, unique, sorted } = this.el;
    min.value = String(this.state.min);
    max.value = String(this.state.max);
    count.value = String(this.state.count);
    unique.checked = this.state.unique;
    sorted.checked = this.state.sorted;
  }

  // Valida los tres campos y muestra el error junto al que falla.
  validate() {
    const { min, max, count, rangeError, countError, go } = this.el;
    const int = (input) => (/^-?\d+$/.test(input.value.trim()) ? Number(input.value.trim()) : null);
    const a = int(min);
    const b = int(max);
    const c = int(count);
    let rangeMsg = '';
    let countMsg = '';
    if (a === null || b === null) rangeMsg = 'Escribe números enteros, sin puntos ni comas.';
    else if (Math.abs(a) > LIMIT || Math.abs(b) > LIMIT) rangeMsg = `El rango va de -${fmt(LIMIT)} a ${fmt(LIMIT)}.`;
    else if (a > b) rangeMsg = '«Desde» debe ser menor o igual que «Hasta».';
    if (c === null || c < 1 || c > MAX_COUNT) countMsg = `Escribe una cantidad entre 1 y ${fmt(MAX_COUNT)}.`;
    else if (!rangeMsg && this.el.unique.checked && c > b - a + 1) countMsg = `Sin repetir solo hay ${fmt(b - a + 1)} números entre ${fmt(a)} y ${fmt(b)}.`;
    min.setAttribute('aria-invalid', String(Boolean(rangeMsg) && (a === null || a > b || Math.abs(a) > LIMIT)));
    max.setAttribute('aria-invalid', String(Boolean(rangeMsg) && (b === null || a > b || Math.abs(b) > LIMIT)));
    count.setAttribute('aria-invalid', String(Boolean(countMsg)));
    rangeError.textContent = rangeMsg;
    rangeError.hidden = !rangeMsg;
    countError.textContent = countMsg;
    countError.hidden = !countMsg;
    const ok = !rangeMsg && !countMsg;
    go.disabled = !ok || this.busy;
    if (ok) {
      Object.assign(this.state, { min: a, max: b, count: c, unique: this.el.unique.checked, sorted: this.el.sorted.checked });
      this.el.summary.textContent = `${c === 1 ? 'Un número' : `${fmt(c)} números`} entre ${fmt(a)} y ${fmt(b)}${c > 1 ? (this.state.unique ? ', sin repetir' : ', pueden repetirse') : ''}`;
      this.save();
    }
    return ok;
  }

  trigger() {
    this.generate();
  }

  async generate() {
    if (this.busy || !this.validate()) return;
    unlockAudio();
    const { min, max, count, unique, sorted } = this.state;
    let result = drawNumbers(min, max, count, unique);
    if (sorted) result = result.slice().sort((x, y) => x - y);
    this.busy = true;
    this.el.go.disabled = true;
    await this.render(result, true);
    this.busy = false;
    this.validate();
    this.state.last = result;
    this.state.history.unshift({ r: result.slice(0, 50), n: result.length, min, max, t: Date.now() });
    this.state.history = this.state.history.slice(0, 20);
    this.renderHistory();
    this.save();
    chime();
    if (result.length <= 6) this.app.spotlight(result.map(fmt).join(' · '));
    this.app.announce(result.length === 1 ? `Salió el ${fmt(result[0])}` : `Salieron ${result.length} números: ${result.slice(0, 20).map(fmt).join(', ')}`);
  }

  // Un número grande con dígitos que giran, o una rejilla de fichas.
  render(result, animate) {
    const { display, copy } = this.el;
    copy.disabled = !result.length;
    if (!result.length) {
      const empty = document.createElement('p');
      empty.className = 'num-empty';
      empty.textContent = '?';
      display.replaceChildren(empty);
      display.dataset.mode = 'single';
      return Promise.resolve();
    }
    const reduced = prefersReducedMotion() || !animate;
    if (result.length === 1) {
      display.dataset.mode = 'single';
      const big = document.createElement('p');
      big.className = 'num-big';
      const text = fmt(result[0]);
      big.style.setProperty('--len', String(text.length));
      const spans = [...text].map((ch) => {
        const s = document.createElement('span');
        s.textContent = ch;
        if (/\d/.test(ch)) s.className = 'num-digit';
        big.append(s);
        return s;
      });
      display.replaceChildren(big);
      if (reduced) return Promise.resolve();
      return this.scramble(spans.filter((s) => s.className), 260, 130);
    }
    display.dataset.mode = 'grid';
    const list = document.createElement('ol');
    list.className = 'num-grid';
    list.style.setProperty('--digits', String(Math.max(...result.map((n) => fmt(n).length))));
    // Pocos números se ven como balotas grandes; muchos, como fichas.
    list.dataset.size = result.length <= 8 ? 'xl' : result.length <= 30 ? 'lg' : 'sm';
    const all = [];
    result.forEach((n, i) => {
      const li = document.createElement('li');
      li.className = 'num-chip';
      li.textContent = fmt(n);
      if (!reduced && i < SCRAMBLE_MAX) {
        li.style.animationDelay = `${i * 18}ms`;
        li.classList.add('is-fresh');
        all.push(li);
      }
      list.append(li);
    });
    display.replaceChildren(list);
    if (reduced) return Promise.resolve();
    return this.scramble(all, 180, 14, true);
  }

  // Los dígitos cambian rápido y se van fijando de izquierda a derecha.
  scramble(nodes, base, step, whole = false) {
    const finals = nodes.map((n) => n.textContent);
    const start = performance.now();
    return new Promise((resolve) => {
      const frame = (now) => {
        let done = true;
        nodes.forEach((node, i) => {
          const lockAt = base + i * step;
          if (now - start < lockAt) {
            done = false;
            node.textContent = whole ? finals[i].replace(/\d/g, () => String(randomInt(10))) : String(randomInt(10));
            node.classList.add('is-rolling');
          } else if (node.classList.contains('is-rolling')) {
            node.textContent = finals[i];
            node.classList.remove('is-rolling');
            if (!whole || i % 4 === 0) tick(0.7);
          }
        });
        if (done) resolve();
        else setTimeout(() => requestAnimationFrame(frame), 45);
      };
      requestAnimationFrame(frame);
    });
  }

  renderHistory() {
    const { history, historyEmpty } = this.el;
    historyEmpty.hidden = this.state.history.length > 0;
    history.replaceChildren(
      ...this.state.history.slice(0, 12).map((h) => {
        const li = document.createElement('li');
        const range = document.createElement('span');
        range.className = 'history-tag';
        range.textContent = `${fmt(h.min)}–${fmt(h.max)}`;
        const name = document.createElement('span');
        name.className = 'history-name';
        name.textContent = h.r.map(fmt).join(', ') + (h.n > h.r.length ? '…' : '');
        const time = document.createElement('time');
        time.dateTime = new Date(h.t).toISOString();
        time.textContent = timeLabel(h.t);
        li.append(range, name, time);
        return li;
      })
    );
  }

  bind() {
    const { min, max, count, unique, sorted, go, copy, display } = this.el;
    [min, max, count].forEach((input) => input.addEventListener('input', () => this.validate()));
    [unique, sorted].forEach((input) => input.addEventListener('change', () => this.validate()));
    go.addEventListener('click', () => this.generate());
    display.addEventListener('click', () => this.generate());
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this.state.last.join('\n'));
        this.app.toast('Números copiados, uno por línea.');
      } catch {
        this.app.toast('No se pudo copiar. Selecciónalos a mano.');
      }
    });
    document.querySelectorAll('[data-num-preset]').forEach((b) => b.addEventListener('click', () => {
      const [a, z, c] = b.dataset.numPreset.split(',').map(Number);
      Object.assign(this.state, { min: a, max: z, count: c });
      this.syncForm();
      this.validate();
    }));
    $('num-history-clear').addEventListener('click', () => {
      this.state.history = [];
      this.renderHistory();
      this.save();
    });
  }

  escape() {}

  shareState() {
    const { min, max, count, unique, sorted } = this.state;
    return { min, max, count, unique, sorted };
  }

  loadShared(raw) {
    this.state = sanitizeNumbers({ ...raw, history: this.state.history });
    this.syncForm();
    this.validate();
    this.render([], false);
  }
}

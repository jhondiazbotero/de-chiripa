// Modo barajar: mezcla una lista y, si se quiere, la reparte en grupos.

import { shuffle } from './rng.js';
import { store } from './store.js';
import { chime, tick, unlockAudio } from './sound.js';
import { PALETTES, clamp, debounce, prefersReducedMotion } from './util.js';

export const MAX_SHUFFLE = 200;
const MAX_LEN = 80;
const EXAMPLE = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Elena', 'Felipe', 'Gabriela', 'Hugo', 'Isabel', 'Julián'];
const $ = (id) => document.getElementById(id);
const COLORS = PALETTES.neon.colors;

export function sanitizeShuffle(raw) {
  const s = { text: EXAMPLE.join('\n'), mode: 'none', size: 2, order: [] };
  if (!raw || typeof raw !== 'object') return s;
  if (typeof raw.text === 'string') s.text = raw.text.slice(0, MAX_SHUFFLE * (MAX_LEN + 1) * 2);
  if (Array.isArray(raw.items)) s.text = raw.items.filter((x) => typeof x === 'string').slice(0, MAX_SHUFFLE).join('\n');
  if (['none', 'groups', 'size'].includes(raw.mode)) s.mode = raw.mode;
  if (Number.isInteger(raw.size)) s.size = clamp(raw.size, 2, MAX_SHUFFLE);
  if (Array.isArray(raw.order)) s.order = raw.order.filter((x) => Number.isInteger(x));
  return s;
}

// Reparte en k grupos con tamaños que difieren a lo sumo en uno.
export function splitGroups(list, k) {
  const groups = Array.from({ length: k }, () => []);
  const base = Math.floor(list.length / k);
  const extra = list.length % k;
  let at = 0;
  for (let g = 0; g < k; g++) {
    const size = base + (g < extra ? 1 : 0);
    groups[g] = list.slice(at, at + size);
    at += size;
  }
  return groups;
}

export class ShuffleMode {
  constructor(app) {
    this.app = app;
    this.state = sanitizeShuffle(store.get('shuffle', null));
    this.busy = false;
    this.nodes = new Map();
    this.el = {
      stage: $('shuffle-stage'),
      board: $('shuffle-board'),
      go: $('shuffle-go'),
      copy: $('shuffle-copy'),
      items: $('shuffle-items'),
      count: $('shuffle-count'),
      error: $('shuffle-error'),
      mode: document.querySelectorAll('input[name="shuffle-mode"]'),
      size: $('shuffle-size'),
      sizeRow: $('shuffle-size-row'),
      sizeLabel: $('shuffle-size-label'),
      sizeError: $('shuffle-size-error'),
      summary: $('shuffle-summary'),
    };
    this.save = debounce(() => store.set('shuffle', this.state), 200);
    this.syncForm();
    this.parse();
    this.bind();
  }

  parse() {
    const lines = this.state.text.split('\n').map((l) => l.trim()).filter(Boolean);
    const over = Math.max(0, lines.length - MAX_SHUFFLE);
    const items = lines.slice(0, MAX_SHUFFLE).map((l) => l.slice(0, MAX_LEN));
    const changed = !this.items || items.length !== this.items.length || items.some((x, i) => x !== this.items[i]);
    this.items = items;
    const valid = this.state.order.length === items.length && [...this.state.order].sort((a, b) => a - b).every((x, i) => x === i);
    if (changed && !valid) this.state.order = items.map((_, i) => i);
    const { count, error, items: area } = this.el;
    count.textContent = `${lines.length} / ${MAX_SHUFFLE}`;
    count.classList.toggle('is-over', over > 0);
    let msg = '';
    if (over) msg = `Máximo ${MAX_SHUFFLE} elementos. Sobran ${over}: se usan solo los primeros ${MAX_SHUFFLE}.`;
    else if (items.length < 2) msg = 'Escribe al menos dos elementos para barajar.';
    error.textContent = msg;
    error.hidden = !msg;
    area.setAttribute('aria-invalid', String(Boolean(msg)));
    if (changed) this.nodes.clear();
    this.render(false);
  }

  groupCount() {
    const n = this.items.length;
    const v = this.state.size;
    if (this.state.mode === 'groups') return clamp(v, 1, Math.max(1, n));
    if (this.state.mode === 'size') return Math.max(1, Math.ceil(n / v));
    return 1;
  }

  validateSize() {
    const { size, sizeError } = this.el;
    const raw = size.value.trim();
    const v = Number(raw);
    let msg = '';
    if (!/^\d+$/.test(raw) || v < 2) msg = 'Escribe un número entero desde 2.';
    else if (this.state.mode === 'groups' && v > this.items.length) msg = `Con ${this.items.length} elementos caben máximo ${this.items.length} grupos.`;
    else if (this.state.mode === 'size' && v > this.items.length) msg = `Solo hay ${this.items.length} elementos.`;
    size.setAttribute('aria-invalid', String(Boolean(msg)));
    sizeError.textContent = msg;
    sizeError.hidden = !msg;
    if (!msg) this.state.size = v;
    return !msg;
  }

  node(index) {
    if (!this.nodes.has(index)) {
      const li = document.createElement('li');
      li.className = 'shuffle-item';
      li.style.setProperty('--c', COLORS[index % COLORS.length]);
      const pos = document.createElement('span');
      pos.className = 'shuffle-pos';
      const name = document.createElement('span');
      name.className = 'shuffle-name';
      name.textContent = this.items[index];
      li.append(pos, name);
      this.nodes.set(index, li);
    }
    return this.nodes.get(index);
  }

  // Mueve los mismos nodos a su nuevo lugar y anima la diferencia (FLIP).
  render(animate) {
    const { board, summary, sizeRow } = this.el;
    sizeRow.hidden = this.state.mode === 'none';
    this.el.sizeLabel.textContent = this.state.mode === 'groups' ? 'Cuántos grupos' : 'Personas por grupo';
    const first = new Map();
    if (animate) this.nodes.forEach((n, i) => first.set(i, n.getBoundingClientRect()));

    const order = this.state.order.filter((i) => i < this.items.length);
    const k = this.groupCount();
    const groups = splitGroups(order, k);
    board.dataset.grouped = String(this.state.mode !== 'none');
    const containers = groups.map((g, gi) => {
      const box = document.createElement(this.state.mode === 'none' ? 'div' : 'section');
      box.className = this.state.mode === 'none' ? 'shuffle-group shuffle-group--plain' : 'shuffle-group';
      if (this.state.mode !== 'none') {
        const h = document.createElement('h3');
        h.className = 'shuffle-group-title';
        h.textContent = `Grupo ${gi + 1}`;
        const count = document.createElement('span');
        count.textContent = String(g.length);
        h.append(count);
        box.append(h);
      }
      const list = document.createElement('ol');
      list.className = 'shuffle-list';
      g.forEach((idx, pos) => {
        const li = this.node(idx);
        li.querySelector('.shuffle-pos').textContent = String(pos + 1);
        list.append(li);
      });
      box.append(list);
      return box;
    });
    board.replaceChildren(...containers);

    if (k > 1) {
      const sizes = groups.map((g) => g.length);
      const lo = Math.min(...sizes);
      const hi = Math.max(...sizes);
      summary.textContent = `${k} grupos de ${lo === hi ? lo : `${lo} o ${hi}`}`;
    } else summary.textContent = `${this.items.length} elementos`;

    if (!animate || prefersReducedMotion()) return Promise.resolve();
    const moves = [];
    let i = 0;
    this.nodes.forEach((n, idx) => {
      const a = first.get(idx);
      if (!a) return;
      const b = n.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (!dx && !dy) return;
      const lift = (i % 2 ? 1 : -1) * (2 + (i % 3));
      moves.push(n.animate([
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45}px) scale(1.06) rotate(${lift}deg)`, offset: 0.45 },
        { transform: 'none' },
      ], { duration: 620, delay: Math.min(i * 14, 280), easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }).finished);
      i++;
    });
    return Promise.all(moves);
  }

  trigger() {
    this.shuffle();
  }

  async shuffle() {
    if (this.busy || this.items.length < 2 || (this.state.mode !== 'none' && !this.validateSize())) return;
    unlockAudio();
    this.busy = true;
    this.el.go.disabled = true;
    this.state.order = shuffle(this.items.map((_, i) => i));
    const ticks = setInterval(() => tick(0.5), 60);
    await this.render(true);
    clearInterval(ticks);
    this.busy = false;
    this.el.go.disabled = false;
    chime();
    this.save();
    this.app.announce(`Lista barajada. Primero: ${this.items[this.state.order[0]]}`);
  }

  resultText() {
    const order = this.state.order;
    const k = this.groupCount();
    if (k === 1) return order.map((i, p) => `${p + 1}. ${this.items[i]}`).join('\n');
    return splitGroups(order, k).map((g, gi) => `Grupo ${gi + 1}\n${g.map((i) => `- ${this.items[i]}`).join('\n')}`).join('\n\n');
  }

  syncForm() {
    this.el.items.value = this.state.text;
    this.el.mode.forEach((r) => { r.checked = r.value === this.state.mode; });
    this.el.size.value = String(this.state.size);
  }

  bind() {
    const { items, mode, size, go, copy } = this.el;
    items.addEventListener('input', debounce(() => {
      this.state.text = items.value;
      this.parse();
      this.save();
    }, 150));
    mode.forEach((r) => r.addEventListener('change', () => {
      this.state.mode = r.value;
      if (this.state.mode !== 'none' && this.state.size > this.items.length) {
        this.state.size = 2;
        size.value = '2';
      }
      this.validateSize();
      this.render(true);
      this.save();
    }));
    size.addEventListener('input', () => {
      if (this.validateSize()) {
        this.render(true);
        this.save();
      }
    });
    go.addEventListener('click', () => this.shuffle());
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this.resultText());
        this.app.toast('Resultado copiado.');
      } catch {
        this.app.toast('No se pudo copiar.');
      }
    });
    $('shuffle-example').addEventListener('click', () => {
      this.state.text = EXAMPLE.join('\n');
      this.state.order = [];
      items.value = this.state.text;
      this.parse();
      this.save();
    });
  }

  escape() {}

  shareState() {
    const { mode, size } = this.state;
    return { items: this.items, mode, size };
  }

  loadShared(raw) {
    this.state = sanitizeShuffle(raw);
    this.state.order = [];
    this.items = null;
    this.syncForm();
    this.parse();
  }
}

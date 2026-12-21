// Modo echar suertes: cartas boca abajo que cada persona voltea.

import { shuffle } from './rng.js';
import { store } from './store.js';
import { chime, tick, unlockAudio } from './sound.js';
import { PALETTES, debounce, prefersReducedMotion } from './util.js';

export const MAX_LOTS = 100;
const MAX_LEN = 60;
const EXAMPLE = ['Premio', 'Sigue intentando', 'Sigue intentando', 'Lava los platos', 'Escoge la película', 'Sigue intentando'];
const $ = (id) => document.getElementById(id);
const COLORS = PALETTES.neon.colors;

export function sanitizeLots(raw) {
  const s = { title: '', text: EXAMPLE.join('\n'), deal: [], open: [] };
  if (!raw || typeof raw !== 'object') return s;
  if (typeof raw.title === 'string') s.title = raw.title.slice(0, 60);
  if (typeof raw.text === 'string') s.text = raw.text.slice(0, MAX_LOTS * (MAX_LEN + 1) * 2);
  if (Array.isArray(raw.items)) s.text = raw.items.filter((x) => typeof x === 'string').slice(0, MAX_LOTS).join('\n');
  if (Array.isArray(raw.deal)) s.deal = raw.deal.filter((x) => Number.isInteger(x));
  if (Array.isArray(raw.open)) s.open = raw.open.filter((x) => Number.isInteger(x));
  return s;
}

export class LotsMode {
  constructor(app) {
    this.app = app;
    this.state = sanitizeLots(store.get('lots', null));
    this.cards = [];
    this.el = {
      stage: $('lots-stage'),
      grid: $('lots-grid'),
      titleShown: $('lots-title-display'),
      progress: $('lots-progress'),
      revealAll: $('lots-reveal'),
      redeal: $('lots-redeal'),
      title: $('lots-title'),
      items: $('lots-items'),
      count: $('lots-count'),
      error: $('lots-error'),
    };
    this.save = debounce(() => store.set('lots', this.state), 200);
    this.el.title.value = this.state.title;
    this.el.items.value = this.state.text;
    this.parse(false);
    this.bind();
    new ResizeObserver(() => this.layout()).observe(this.el.grid);
  }

  parse(fresh = true) {
    const lines = this.state.text.split('\n').map((l) => l.trim()).filter(Boolean);
    const over = Math.max(0, lines.length - MAX_LOTS);
    this.items = lines.slice(0, MAX_LOTS).map((l) => l.slice(0, MAX_LEN));
    const { count, error, items } = this.el;
    count.textContent = `${lines.length} / ${MAX_LOTS}`;
    count.classList.toggle('is-over', over > 0);
    let msg = '';
    if (over) msg = `Máximo ${MAX_LOTS} cartas. Sobran ${over}: se usan solo las primeras ${MAX_LOTS}.`;
    else if (!this.items.length) msg = 'Escribe al menos una opción para repartir cartas.';
    error.textContent = msg;
    error.hidden = !msg;
    items.setAttribute('aria-invalid', String(Boolean(msg)));
    const n = this.items.length;
    const valid = this.state.deal.length === n && [...this.state.deal].sort((a, b) => a - b).every((x, i) => x === i);
    if (fresh || !valid) {
      this.state.deal = shuffle(this.items.map((_, i) => i));
      this.state.open = [];
    }
    this.state.open = this.state.open.filter((i) => i < n);
    this.build(fresh);
    this.save();
  }

  build(animate) {
    const { grid, titleShown } = this.el;
    titleShown.textContent = this.state.title;
    titleShown.hidden = !this.state.title;
    this.cards = this.state.deal.map((itemIndex, pos) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'lot';
      card.style.setProperty('--c', COLORS[pos % COLORS.length]);
      const inner = document.createElement('span');
      inner.className = 'lot-inner';
      const back = document.createElement('span');
      back.className = 'lot-back';
      const num = document.createElement('b');
      num.textContent = String(pos + 1);
      back.append(num);
      const front = document.createElement('span');
      front.className = 'lot-front';
      const text = document.createElement('span');
      text.className = 'lot-text';
      const value = this.items[itemIndex];
      text.textContent = value;
      text.style.setProperty('--len', String(Math.max(4, Math.min(value.length, 28))));
      front.append(text);
      inner.append(back, front);
      card.append(inner);
      const open = this.state.open.includes(pos);
      card.classList.toggle('is-open', open);
      card.setAttribute('aria-label', open ? `Carta ${pos + 1}: ${value}` : `Carta ${pos + 1}, cerrada`);
      card.addEventListener('click', () => this.reveal(pos));
      return card;
    });
    grid.replaceChildren(...this.cards);
    this.layout();
    this.renderProgress();
    if (animate) this.dealAnimation();
  }

  // Tamaño de carta: se prueban columnas hasta encontrar la carta más grande que cabe.
  layout() {
    const { grid } = this.el;
    const n = this.cards.length;
    const w = grid.clientWidth;
    const h = grid.clientHeight;
    if (!n || !w || !h) return;
    const gap = 12;
    let best = 0;
    let cols = 1;
    for (let c = 1; c <= n; c++) {
      const rows = Math.ceil(n / c);
      const cw = Math.min((w - gap * (c - 1)) / c, ((h - gap * (rows - 1)) / rows) * 0.72);
      if (cw > best) { best = cw; cols = c; }
    }
    grid.style.setProperty('--cols', String(cols));
    grid.style.setProperty('--card-w', `${Math.floor(Math.min(best, 190))}px`);
  }

  dealAnimation() {
    if (prefersReducedMotion()) return;
    const box = this.el.grid.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    this.cards.forEach((card, i) => {
      const r = card.getBoundingClientRect();
      const dx = cx - (r.left + r.width / 2);
      const dy = cy - (r.top + r.height / 2);
      const rot = ((i * 37) % 24) - 12;
      card.animate([
        { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(.7)`, opacity: 0 },
        { opacity: 1, offset: 0.25 },
        { transform: 'none', opacity: 1 },
      ], { duration: 520, delay: Math.min(i * 35, 900), easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' });
    });
  }

  reveal(pos) {
    if (this.state.open.includes(pos)) return;
    unlockAudio();
    this.state.open.push(pos);
    const card = this.cards[pos];
    const value = this.items[this.state.deal[pos]];
    card.classList.add('is-open');
    card.setAttribute('aria-label', `Carta ${pos + 1}: ${value}`);
    tick(1);
    this.renderProgress();
    this.save();
    this.app.announce(`Carta ${pos + 1}: ${value}`);
    if (!this.revealingAll) this.app.spotlight(value, getComputedStyle(card).getPropertyValue('--c').trim() || undefined);
    if (this.state.open.length === this.cards.length) setTimeout(() => chime(), 300);
  }

  renderProgress() {
    const total = this.cards.length;
    const open = this.state.open.length;
    this.el.progress.textContent = total ? `${open} de ${total} abiertas` : 'Sin cartas';
    this.el.revealAll.disabled = open === total;
  }

  trigger() {
    const next = this.cards.findIndex((_, pos) => !this.state.open.includes(pos));
    if (next >= 0) {
      this.reveal(next);
      this.cards[next].focus({ preventScroll: true });
    }
  }

  redeal() {
    unlockAudio();
    const anyOpen = this.state.open.length > 0;
    this.cards.forEach((c) => c.classList.remove('is-open'));
    // Se esperan las cartas boca abajo antes de cambiar su contenido.
    setTimeout(() => {
      this.state.deal = shuffle(this.items.map((_, i) => i));
      this.state.open = [];
      this.build(true);
      this.save();
      this.app.announce('Cartas repartidas de nuevo');
    }, anyOpen && !prefersReducedMotion() ? 420 : 0);
  }

  bind() {
    const { title, items, revealAll, redeal } = this.el;
    title.addEventListener('input', () => {
      this.state.title = title.value.slice(0, 60);
      this.el.titleShown.textContent = this.state.title;
      this.el.titleShown.hidden = !this.state.title;
      this.layout();
      this.save();
    });
    items.addEventListener('input', debounce(() => {
      this.state.text = items.value;
      this.parse(true);
    }, 400));
    revealAll.addEventListener('click', () => {
      const closed = this.cards.map((_, pos) => pos).filter((pos) => !this.state.open.includes(pos));
      this.revealingAll = true;
      setTimeout(() => { this.revealingAll = false; }, closed.length * 70 + 50);
      closed.forEach((pos, k) => setTimeout(() => this.reveal(pos), prefersReducedMotion() ? 0 : k * 70));
    });
    redeal.addEventListener('click', () => this.redeal());
    $('lots-example').addEventListener('click', () => {
      this.state.text = EXAMPLE.join('\n');
      items.value = this.state.text;
      this.parse(true);
    });
  }

  onShow() {
    this.layout();
  }

  escape() {}

  shareState() {
    return { title: this.state.title, items: this.items };
  }

  loadShared(raw) {
    this.state = sanitizeLots(raw);
    this.state.deal = [];
    this.el.title.value = this.state.title;
    this.el.items.value = this.state.text;
    this.parse(true);
  }
}

// Modo moneda: cara o sello con volteo 3D en CSS.

import { randomInt } from './rng.js';
import { store } from './store.js';
import { clack, chime, unlockAudio } from './sound.js';
import { clamp, debounce, prefersReducedMotion, timeLabel } from './util.js';

const MAX_COINS = 5;
const EDGE_LAYERS = 10;
const $ = (id) => document.getElementById(id);
export const METALS = { oro: 'Oro', plata: 'Plata', cobre: 'Cobre' };

export function sanitizeCoin(raw) {
  const s = { count: 1, labels: ['Cara', 'Sello'], metal: 'oro', stats: [0, 0], history: [], last: [] };
  if (!raw || typeof raw !== 'object') return s;
  if (Number.isInteger(raw.count)) s.count = clamp(raw.count, 1, MAX_COINS);
  if (Array.isArray(raw.labels)) s.labels = [0, 1].map((i) => (typeof raw.labels[i] === 'string' && raw.labels[i].trim() ? raw.labels[i].slice(0, 12) : s.labels[i]));
  if (raw.metal in METALS) s.metal = raw.metal;
  if (Array.isArray(raw.stats)) s.stats = [0, 1].map((i) => (Number.isInteger(raw.stats[i]) && raw.stats[i] >= 0 ? raw.stats[i] : 0));
  if (Array.isArray(raw.history)) s.history = raw.history.filter((h) => h && Array.isArray(h.r)).slice(0, 30);
  if (Array.isArray(raw.last)) s.last = raw.last.filter((x) => x === 0 || x === 1).slice(0, s.count);
  return s;
}

export class CoinMode {
  constructor(app) {
    this.app = app;
    this.state = sanitizeCoin(store.get('coin', null));
    this.busy = false;
    this.coins = [];
    this.el = {
      stage: $('coin-stage'),
      wrap: $('coin-wrap'),
      go: $('coin-go'),
      result: $('coin-result'),
      statA: $('coin-stat-a'),
      statB: $('coin-stat-b'),
      bar: $('coin-bar'),
      streak: $('coin-streak'),
      labelA: $('coin-label-a'),
      labelB: $('coin-label-b'),
      count: document.querySelectorAll('input[name="coin-count"]'),
      metal: document.querySelectorAll('input[name="coin-metal"]'),
      history: $('coin-history'),
      historyEmpty: $('coin-history-empty'),
    };
    this.save = debounce(() => store.set('coin', this.state), 200);
    this.syncForm();
    this.build();
    this.bind();
    this.renderStats();
    this.renderHistory();
  }

  syncForm() {
    const { labelA, labelB, count, metal } = this.el;
    labelA.value = this.state.labels[0];
    labelB.value = this.state.labels[1];
    count.forEach((r) => { r.checked = Number(r.value) === this.state.count; });
    metal.forEach((r) => { r.checked = r.value === this.state.metal; });
  }

  // Cada moneda: dos caras y discos apilados que forman el canto.
  build() {
    const { wrap } = this.el;
    wrap.dataset.metal = this.state.metal;
    wrap.style.setProperty('--coins', String(this.state.count));
    this.coins = Array.from({ length: this.state.count }, (_, i) => {
      const slot = document.createElement('div');
      slot.className = 'coin-slot';
      const shadow = document.createElement('div');
      shadow.className = 'coin-shadow';
      const coin = document.createElement('div');
      coin.className = 'coin';
      for (let k = 0; k < EDGE_LAYERS; k++) {
        const edge = document.createElement('span');
        edge.className = 'coin-edge';
        edge.style.transform = `translateZ(${(k - (EDGE_LAYERS - 1) / 2) * 1.1}px)`;
        coin.append(edge);
      }
      const faces = [0, 1].map((side) => {
        const face = document.createElement('span');
        face.className = `coin-face coin-face--${side ? 'back' : 'front'}`;
        const text = document.createElement('span');
        text.className = 'coin-text';
        text.textContent = this.state.labels[side];
        face.append(text);
        coin.append(face);
        return text;
      });
      slot.append(shadow, coin);
      const result = this.state.last[i] ?? 0;
      const angle = result ? 180 : 0;
      coin.style.transform = `rotateX(${angle}deg)`;
      return { slot, coin, shadow, faces, angle };
    });
    wrap.replaceChildren(...this.coins.map((c) => c.slot));
  }

  relabel() {
    this.coins.forEach((c) => c.faces.forEach((t, side) => { t.textContent = this.state.labels[side]; }));
    this.renderStats();
  }

  trigger() {
    this.flip();
  }

  async flip() {
    if (this.busy) return;
    unlockAudio();
    this.busy = true;
    this.el.go.disabled = true;
    this.el.result.classList.add('is-pending');
    const results = this.coins.map(() => randomInt(2));
    const reduced = prefersReducedMotion();
    await Promise.all(this.coins.map((c, i) => this.animateCoin(c, results[i], i, reduced)));
    this.busy = false;
    this.el.go.disabled = false;
    this.state.last = results;
    results.forEach((r) => { this.state.stats[r]++; });
    this.state.history.unshift({ r: results, t: Date.now() });
    this.state.history = this.state.history.slice(0, 30);
    this.renderStats(true);
    this.renderHistory();
    this.save();
    chime();
    const words = results.map((r) => this.state.labels[r]);
    this.app.announce(`Salió ${words.join(', ')}`);
  }

  animateCoin(c, result, index, reduced) {
    const from = c.angle;
    const turns = reduced ? 0 : 4 + randomInt(3);
    const base = from - (((from % 360) + 360) % 360);
    const to = base + 360 * (turns + 1) + (result ? 180 : 0);
    c.angle = to;
    if (reduced) {
      c.coin.style.transform = `rotateX(${to}deg)`;
      return Promise.resolve();
    }
    const height = Math.min(170, this.el.stage.clientHeight * 0.22);
    const mid = from + (to - from) * 0.55;
    const dur = 1500 + index * 90;
    const delay = index * 70;
    const easing = 'cubic-bezier(.2,.7,.35,1)';
    const anim = c.coin.animate([
      { transform: `translateY(0) rotateX(${from}deg) scale(1)`, easing: 'cubic-bezier(.25,.8,.45,1)' },
      { transform: `translateY(-${height}px) rotateX(${mid}deg) scale(${this.coins.length > 2 ? 1.06 : 1.15})`, offset: 0.48, easing: 'cubic-bezier(.55,0,.85,.35)' },
      { transform: `translateY(0) rotateX(${to - 12}deg) scale(1)`, offset: 0.86, easing },
      { transform: `translateY(-10px) rotateX(${to + 4}deg) scale(1)`, offset: 0.93, easing },
      { transform: `translateY(0) rotateX(${to}deg) scale(1)` },
    ], { duration: dur, delay, fill: 'forwards' });
    c.shadow.animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(0.45)', opacity: 0.35, offset: 0.48 },
      { transform: 'scale(1)', opacity: 1, offset: 0.86 },
      { transform: 'scale(0.9)', opacity: 0.9, offset: 0.93 },
      { transform: 'scale(1)', opacity: 1 },
    ], { duration: dur, delay, easing: 'linear' });
    setTimeout(() => clack(0.8), delay + dur * 0.86);
    setTimeout(() => clack(0.3), delay + dur * 0.99);
    return anim.finished.then(() => {
      c.coin.style.transform = `rotateX(${to}deg)`;
      anim.cancel();
    });
  }

  renderStats(fresh = false) {
    const [a, b] = this.state.stats;
    const total = a + b;
    const pct = (x) => (total ? Math.round((x / total) * 100) : 0);
    const { statA, statB, bar, streak, result } = this.el;
    statA.textContent = `${this.state.labels[0]} ${a} (${pct(a)} %)`;
    statB.textContent = `${this.state.labels[1]} ${b} (${pct(b)} %)`;
    bar.style.setProperty('--a', String(total ? a / total : 0.5));
    result.classList.remove('is-pending');
    result.classList.toggle('is-fresh', fresh);
    const last = this.state.last;
    result.textContent = last.length ? last.map((r) => this.state.labels[r]).join(' · ') : 'Toca la moneda para lanzarla';
    result.classList.toggle('is-empty', !last.length);
    // Racha: cuántos lanzamientos seguidos de una sola moneda dieron lo mismo.
    const singles = this.state.history.filter((h) => h.r.length === 1).map((h) => h.r[0]);
    let n = 0;
    while (n < singles.length && singles[n] === singles[0]) n++;
    streak.hidden = this.state.count !== 1 || n < 2 || this.state.history[0]?.r.length !== 1;
    streak.textContent = `Racha: ${n} veces ${this.state.labels[singles[0]] ?? ''} seguidas`;
  }

  renderHistory() {
    const { history, historyEmpty } = this.el;
    historyEmpty.hidden = this.state.history.length > 0;
    history.replaceChildren(
      ...this.state.history.slice(0, 12).map((h) => {
        const li = document.createElement('li');
        const dots = document.createElement('span');
        dots.className = 'history-dots';
        h.r.forEach((r) => {
          const d = document.createElement('span');
          d.className = `history-dot history-dot--coin${r ? ' is-b' : ''}`;
          dots.append(d);
        });
        const name = document.createElement('span');
        name.className = 'history-name';
        name.textContent = h.r.map((r) => this.state.labels[r]).join(' · ');
        const time = document.createElement('time');
        time.dateTime = new Date(h.t).toISOString();
        time.textContent = timeLabel(h.t);
        li.append(dots, name, time);
        return li;
      })
    );
  }

  bind() {
    const { labelA, labelB, count, metal, go, wrap } = this.el;
    [labelA, labelB].forEach((input, side) => input.addEventListener('input', () => {
      this.state.labels[side] = input.value.trim().slice(0, 12) || (side ? 'Sello' : 'Cara');
      this.relabel();
      this.renderHistory();
      this.save();
    }));
    count.forEach((r) => r.addEventListener('change', () => {
      this.state.count = Number(r.value);
      this.state.last = [];
      this.build();
      this.renderStats();
      this.save();
    }));
    metal.forEach((r) => r.addEventListener('change', () => {
      this.state.metal = r.value;
      wrap.dataset.metal = r.value;
      this.save();
    }));
    go.addEventListener('click', () => this.flip());
    wrap.addEventListener('click', () => this.flip());
    $('coin-reset').addEventListener('click', () => {
      this.state.stats = [0, 0];
      this.state.history = [];
      this.renderStats();
      this.renderHistory();
      this.save();
    });
  }

  escape() {}

  shareState() {
    const { count, labels, metal } = this.state;
    return { count, labels, metal };
  }

  loadShared(raw) {
    this.state = sanitizeCoin({ ...raw, stats: this.state.stats, history: this.state.history });
    this.syncForm();
    this.build();
    this.renderStats();
  }
}

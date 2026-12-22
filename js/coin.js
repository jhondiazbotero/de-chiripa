// Modo moneda: monedas con relieve pintado en canvas y volteo 3D en CSS.

import { randomInt } from './rng.js';
import { store } from './store.js';
import { clack, chime, unlockAudio } from './sound.js';
import { clamp, debounce, prefersReducedMotion, timeLabel } from './util.js';
import { celebrate } from './fiesta.js';
import { COIN_DESIGNS, METAL_PALETTES, coinFaceURL, edgeColors, loadCoinFonts } from './coin-art.js';

const MAX_COINS = 5;
const EDGE_LAYERS = 16;
const $ = (id) => document.getElementById(id);
const DEFAULT_CUSTOM = ['Cara', 'Sello'];

export function sanitizeCoin(raw) {
  const s = { count: 1, design: 'antigua', metal: 'oro', custom: DEFAULT_CUSTOM.slice(), stats: [0, 0], history: [], last: [] };
  if (!raw || typeof raw !== 'object') return s;
  if (Number.isInteger(raw.count)) s.count = clamp(raw.count, 1, MAX_COINS);
  if (raw.design in COIN_DESIGNS) s.design = raw.design;
  if (raw.metal in METAL_PALETTES) s.metal = raw.metal;
  const custom = Array.isArray(raw.custom) ? raw.custom : raw.labels;
  if (Array.isArray(custom)) s.custom = [0, 1].map((i) => (typeof custom[i] === 'string' && custom[i].trim() ? custom[i].trim().slice(0, 10) : DEFAULT_CUSTOM[i]));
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
      designs: $('coin-designs'),
      sidesHint: $('coin-sides-hint'),
      metalField: $('coin-metal-field'),
      customField: $('coin-custom-field'),
      labelA: $('coin-label-a'),
      labelB: $('coin-label-b'),
      count: document.querySelectorAll('input[name="coin-count"]'),
      metal: document.querySelectorAll('input[name="coin-metal"]'),
      history: $('coin-history'),
      historyEmpty: $('coin-history-empty'),
    };
    this.save = debounce(() => store.set('coin', this.state), 200);
    this.paint = debounce(() => this.paintFaces(), 120);
    this.buildDesigns();
    this.syncForm();
    this.build();
    this.bind();
    this.renderStats();
    this.renderHistory();
    new ResizeObserver(() => this.paint()).observe(this.el.wrap);
    loadCoinFonts().then(() => {
      this.thumbs();
      this.paintFaces();
    });
  }

  get labels() {
    return COIN_DESIGNS[this.state.design].labels || this.state.custom;
  }

  look() {
    return { design: this.state.design, metal: this.state.metal, labels: this.state.custom };
  }

  // Tarjetas de diseño con la miniatura real de cada moneda.
  buildDesigns() {
    this.el.designs.replaceChildren(
      ...Object.entries(COIN_DESIGNS).map(([key, d]) => {
        const label = document.createElement('label');
        label.className = 'coin-design';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'coin-design';
        input.value = key;
        input.addEventListener('change', () => this.setDesign(key));
        const img = document.createElement('img');
        img.className = 'coin-design-thumb';
        img.alt = '';
        img.width = 56;
        img.height = 56;
        img.dataset.design = key;
        const name = document.createElement('span');
        name.textContent = d.name;
        label.append(input, img, name);
        return label;
      })
    );
    this.thumbs();
  }

  thumbs() {
    this.el.designs.querySelectorAll('img').forEach((img) => {
      const design = img.dataset.design;
      img.src = coinFaceURL({ design, metal: this.state.metal, labels: this.state.custom }, 0, 128);
    });
  }

  syncForm() {
    const { labelA, labelB, count, metal, designs, sidesHint, metalField, customField } = this.el;
    const d = COIN_DESIGNS[this.state.design];
    labelA.value = this.state.custom[0];
    labelB.value = this.state.custom[1];
    count.forEach((r) => { r.checked = Number(r.value) === this.state.count; });
    metal.forEach((r) => { r.checked = r.value === this.state.metal; });
    designs.querySelectorAll('input').forEach((r) => { r.checked = r.value === this.state.design; });
    metalField.hidden = !d.metal;
    customField.hidden = this.state.design !== 'propia';
    sidesHint.textContent = d.sides
      ? `${d.labels[0]}: ${d.sides[0].toLowerCase()}. ${d.labels[1]}: ${d.sides[1].toLowerCase()}.${d.metal ? '' : ' Esta moneda trae sus propios colores.'}`
      : 'Escribe lo que va en cada lado. Ese texto es también el resultado.';
  }

  setDesign(key) {
    this.state.design = key;
    this.syncForm();
    this.paintFaces();
    this.renderStats();
    this.renderHistory();
    this.save();
  }

  // Cada moneda: inclinación de mesa, canto de discos estriados y dos caras pintadas.
  build() {
    const { wrap } = this.el;
    wrap.style.setProperty('--coins', String(this.state.count));
    this.coins = Array.from({ length: this.state.count }, (_, i) => {
      const slot = document.createElement('div');
      slot.className = 'coin-slot';
      const shadow = document.createElement('div');
      shadow.className = 'coin-shadow';
      const tilt = document.createElement('div');
      tilt.className = 'coin-tilt';
      const coin = document.createElement('div');
      coin.className = 'coin';
      for (let k = 0; k < EDGE_LAYERS; k++) {
        const edge = document.createElement('span');
        edge.className = 'coin-edge';
        edge.style.setProperty('--k', String(k / (EDGE_LAYERS - 1) - 0.5));
        coin.append(edge);
      }
      const faces = [0, 1].map((side) => {
        const face = document.createElement('span');
        face.className = `coin-face coin-face--${side ? 'back' : 'front'}`;
        coin.append(face);
        return face;
      });
      tilt.append(coin);
      slot.append(shadow, tilt);
      const angle = (this.state.last[i] ?? 0) ? 180 : 0;
      coin.style.transform = `rotateX(${angle}deg)`;
      return { slot, coin, shadow, faces, angle };
    });
    wrap.replaceChildren(...this.coins.map((c) => c.slot));
    this.paintFaces();
  }

  paintFaces() {
    const first = this.coins[0];
    if (!first) return;
    const px = first.slot.clientWidth * Math.min(window.devicePixelRatio || 1, 2);
    if (!px) return;
    const look = this.look();
    const urls = [0, 1].map((side) => `url("${coinFaceURL(look, side, px)}")`);
    const edge = edgeColors(look.design, look.metal);
    this.el.wrap.style.setProperty('--edge-l', edge.light);
    this.el.wrap.style.setProperty('--edge-d', edge.dark);
    this.coins.forEach((c) => c.faces.forEach((f, side) => { f.style.backgroundImage = urls[side]; }));
    this.el.wrap.setAttribute('aria-label', `${this.coins.length === 1 ? 'Moneda' : `${this.coins.length} monedas`} ${COIN_DESIGNS[look.design].name.toLowerCase()}`);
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
    this.state.history.unshift({ r: results, d: this.state.design, t: Date.now() });
    this.state.history = this.state.history.slice(0, 30);
    this.renderStats(true);
    this.renderHistory();
    this.save();
    chime();
    const words = results.map((r) => this.labels[r]);
    // Tres monedas o más y todas del mismo lado: eso es de chiripa.
    const all = results.length >= 3 && results.every((r) => r === results[0]);
    if (all) celebrate(this.el.stage, { detail: `Todas cayeron ${this.labels[results[0]]}` });
    this.app.announce(`Salió ${words.join(', ')}${all ? '. ¡Chiripazo! Todas iguales.' : ''}`);
    this.app.spotlight(words.join(' · '), this.state.design === 'sino' ? (results[0] ? '#d62839' : '#15994c') : '#d4a548');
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
    const big = this.coins.length > 2 ? 1.06 : 1.15;
    const easing = 'cubic-bezier(.2,.7,.35,1)';
    const anim = c.coin.animate([
      { transform: `translateY(0) rotateX(${from}deg) scale(1)`, easing: 'cubic-bezier(.25,.8,.45,1)' },
      { transform: `translateY(-${height}px) rotateX(${mid}deg) scale(${big})`, offset: 0.48, easing: 'cubic-bezier(.55,0,.85,.35)' },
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
    const labels = this.labels;
    statA.textContent = `${labels[0]} ${a} (${pct(a)} %)`;
    statB.textContent = `${labels[1]} ${b} (${pct(b)} %)`;
    bar.style.setProperty('--a', String(total ? a / total : 0.5));
    result.classList.remove('is-pending');
    result.classList.toggle('is-fresh', fresh);
    const last = this.state.last;
    result.textContent = last.length ? last.map((r) => labels[r]).join(' · ') : 'Toca la moneda para lanzarla';
    result.classList.toggle('is-empty', !last.length);
    // Racha: lanzamientos seguidos de una sola moneda con el mismo resultado.
    const singles = this.state.history.filter((h) => h.r.length === 1).map((h) => h.r[0]);
    let n = 0;
    while (n < singles.length && singles[n] === singles[0]) n++;
    streak.hidden = this.state.count !== 1 || n < 2 || this.state.history[0]?.r.length !== 1;
    streak.textContent = `Racha: ${n} veces ${labels[singles[0]] ?? ''} seguidas`;
  }

  renderHistory() {
    const { history, historyEmpty } = this.el;
    historyEmpty.hidden = this.state.history.length > 0;
    const labels = this.labels;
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
        name.textContent = h.r.map((r) => labels[r]).join(' · ');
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
    [labelA, labelB].forEach((input, side) => input.addEventListener('input', debounce(() => {
      this.state.custom[side] = input.value.trim().slice(0, 10) || DEFAULT_CUSTOM[side];
      this.paintFaces();
      this.thumbs();
      this.renderStats();
      this.renderHistory();
      this.save();
    }, 200)));
    count.forEach((r) => r.addEventListener('change', () => {
      this.state.count = Number(r.value);
      this.state.last = [];
      this.build();
      this.renderStats();
      this.save();
    }));
    metal.forEach((r) => r.addEventListener('change', () => {
      this.state.metal = r.value;
      this.paintFaces();
      this.thumbs();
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

  onShow() {
    this.paintFaces();
  }

  escape() {}

  shareState() {
    const { count, design, metal, custom } = this.state;
    return { count, design, metal, custom };
  }

  loadShared(raw) {
    this.state = sanitizeCoin({ ...raw, stats: this.state.stats, history: this.state.history });
    this.syncForm();
    this.build();
    this.thumbs();
    this.renderStats();
  }
}

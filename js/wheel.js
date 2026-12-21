// Modo ruleta: lista, dibujo, giro con física simple y resultado.

import { randomInt, randomFloat, shuffle } from './rng.js';
import { tick, chime, unlockAudio } from './sound.js';
import { burst } from './confetti.js';
import { store } from './store.js';
import { PALETTES, contrastText, debounce, prefersReducedMotion, timeLabel, mix } from './util.js';

export const MAX_ITEMS = 100;
const MAX_LEN = 80;
const EXAMPLE = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Elena', 'Felipe', 'Gabriela', 'Hugo'];
const SPEEDS = {
  corta: { ms: 3200, turns: 4 },
  normal: { ms: 5600, turns: 7 },
  larga: { ms: 9000, turns: 11 },
};
const TAU = Math.PI * 2;
// En pantallas táctiles no hay barra espaciadora que mencionar.
const IDLE_HINT = window.matchMedia('(pointer: coarse)').matches ? 'Toca la ruleta para girar' : 'Toca la ruleta o pulsa Espacio';
const mod = (a, n) => ((a % n) + n) % n;
const $ = (id) => document.getElementById(id);

export function sanitizeWheel(raw) {
  const state = { title: '', text: EXAMPLE.join('\n'), hidden: [], palette: 'neon', speed: 'normal', autohide: false, history: [] };
  if (!raw || typeof raw !== 'object') return state;
  if (typeof raw.title === 'string') state.title = raw.title.slice(0, 60);
  if (typeof raw.text === 'string') state.text = raw.text.slice(0, MAX_ITEMS * (MAX_LEN + 1) * 2);
  if (Array.isArray(raw.items)) state.text = raw.items.filter((x) => typeof x === 'string').slice(0, MAX_ITEMS).map((x) => x.slice(0, MAX_LEN)).join('\n');
  if (Array.isArray(raw.hidden)) state.hidden = raw.hidden.filter((x) => typeof x === 'string').slice(0, MAX_ITEMS);
  if (raw.palette in PALETTES) state.palette = raw.palette;
  if (raw.speed in SPEEDS) state.speed = raw.speed;
  state.autohide = raw.autohide === true;
  if (Array.isArray(raw.history)) state.history = raw.history.filter((h) => h && typeof h.name === 'string').slice(0, 20);
  return state;
}

export class WheelMode {
  constructor(app) {
    this.app = app;
    this.state = sanitizeWheel(store.get('wheel', null));
    this.rotation = -Math.PI / 2 - Math.PI / 8;
    this.spinning = false;
    this.result = null;
    this.pointerKick = 0;
    this.el = {
      stage: $('wheel-stage'),
      wheel: $('wheel'),
      canvas: $('wheel-canvas'),
      rim: $('wheel-rim'),
      pointer: $('wheel-pointer'),
      hub: $('wheel-spin'),
      titleShown: $('wheel-title-display'),
      hint: $('wheel-hint'),
      title: $('wheel-title'),
      items: $('wheel-items'),
      count: $('wheel-count'),
      error: $('wheel-error'),
      hiddenSection: $('wheel-hidden-section'),
      hiddenList: $('wheel-hidden'),
      palettes: $('wheel-palettes'),
      speed: document.querySelectorAll('input[name="wheel-speed"]'),
      autohide: $('wheel-autohide'),
      history: $('wheel-history'),
      historyEmpty: $('wheel-history-empty'),
      card: $('wheel-result'),
      cardName: $('wheel-result-name'),
      cardSwatch: $('wheel-result-swatch'),
      cardHide: $('wheel-result-hide'),
      cardAgain: $('wheel-result-again'),
      cardClose: $('wheel-result-close'),
    };
    this.save = debounce(() => store.set('wheel', this.state), 200);
    this.el.hint.textContent = IDLE_HINT;
    this.buildPalettes();
    this.bind();
    this.syncForm();
    this.parse();
    new ResizeObserver(() => this.redraw()).observe(this.el.wheel);
  }

  get palette() {
    return PALETTES[this.state.palette].colors;
  }

  // Opciones válidas de la lista y las que quedan en la ruleta.
  parse() {
    const lines = this.state.text.split('\n').map((l) => l.trim()).filter(Boolean);
    this.overflow = Math.max(0, lines.length - MAX_ITEMS);
    this.all = lines.slice(0, MAX_ITEMS).map((l) => l.slice(0, MAX_LEN));
    const hidden = new Set(this.state.hidden);
    this.items = this.all.filter((x) => !hidden.has(x));
    this.state.hidden = this.state.hidden.filter((h) => this.all.includes(h));
    this.renderMeta();
    this.redraw();
  }

  renderMeta() {
    const { count, error, items } = this.el;
    count.textContent = `${Math.min(this.all.length + this.overflow, 999)} / ${MAX_ITEMS}`;
    count.classList.toggle('is-over', this.overflow > 0);
    let msg = '';
    if (this.overflow > 0) msg = `Máximo ${MAX_ITEMS} opciones. Sobran ${this.overflow}: la ruleta usa solo las primeras ${MAX_ITEMS}.`;
    else if (!this.all.length) msg = 'Escribe al menos una opción para poder girar.';
    else if (!this.items.length) msg = 'Todas las opciones están ocultas. Usa «Mostrar todas».';
    error.textContent = msg;
    error.hidden = !msg;
    items.setAttribute('aria-invalid', String(this.overflow > 0 || !this.all.length));
    this.el.hub.disabled = !this.items.length;

    const { hiddenSection, hiddenList } = this.el;
    hiddenSection.hidden = !this.state.hidden.length;
    hiddenList.replaceChildren(
      ...this.state.hidden.map((name) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip chip--hidden';
        b.textContent = name;
        b.title = `Volver a poner «${name}» en la ruleta`;
        b.addEventListener('click', () => this.unhide(name));
        li.append(b);
        return li;
      })
    );
    this.el.titleShown.textContent = this.state.title;
    this.el.titleShown.hidden = !this.state.title;
    this.el.canvas.setAttribute('aria-label', `Ruleta con ${this.items.length} opciones`);
  }

  colorFor(i, n) {
    const p = this.palette;
    // El último sector no repite el color del primero, que queda a su lado.
    if (n > 1 && i === n - 1 && i % p.length === 0) return p[1];
    return p[i % p.length];
  }

  redraw() {
    this.drawWheel();
    this.drawRim(0);
  }

  drawWheel() {
    const c = this.el.canvas;
    const size = c.clientWidth;
    if (!size) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = c.height = Math.round(size * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, size / 2 * dpr, size / 2 * dpr);
    const R = size / 2 - 1;
    const n = this.items.length;
    const winner = this.result?.index ?? -1;

    if (!n) {
      ctx.fillStyle = '#1c202b';
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
      this.el.canvas.style.transform = `rotate(${this.rotation}rad)`;
      return;
    }

    const seg = TAU / n;
    for (let i = 0; i < n; i++) {
      const color = this.colorFor(i, n);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, i * seg, (i + 1) * seg);
      ctx.closePath();
      ctx.fillStyle = winner >= 0 && i !== winner ? mix(color, '#0a0b0f', 0.62) : color;
      ctx.fill();
    }
    if (n > 1) {
      ctx.strokeStyle = 'rgb(10 11 15 / 0.35)';
      ctx.lineWidth = n > 60 ? 0.5 : 1.25;
      for (let i = 0; i < n; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(i * seg) * R, Math.sin(i * seg) * R);
        ctx.stroke();
      }
    }

    // Etiquetas a lo largo del radio, ajustadas al ancho del sector.
    const fontSize = Math.max(8, Math.min(R * 0.085, seg * R * 0.62 * 0.62, 30));
    ctx.font = `650 ${fontSize}px "Bricolage", ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    // El texto no entra donde el sector ya es más angosto que la letra.
    const inner = Math.max(R * 0.27, (fontSize * 1.15) / seg);
    const maxW = Math.max(fontSize * 2, R * 0.9 - inner);
    for (let i = 0; i < n; i++) {
      const color = this.colorFor(i, n);
      ctx.save();
      ctx.rotate(i * seg + seg / 2);
      const dim = winner >= 0 && i !== winner;
      ctx.fillStyle = dim ? 'rgb(255 255 255 / 0.35)' : contrastText(color);
      ctx.fillText(this.fit(ctx, this.items[i], maxW), R * 0.9, 0);
      ctx.restore();
    }

    // Volumen: sombra suave hacia el borde y brillo arriba.
    const shade = ctx.createRadialGradient(0, 0, R * 0.25, 0, 0, R);
    shade.addColorStop(0, 'rgb(255 255 255 / 0.06)');
    shade.addColorStop(0.75, 'rgb(0 0 0 / 0)');
    shade.addColorStop(1, 'rgb(0 0 0 / 0.28)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    this.el.canvas.style.transform = `rotate(${this.rotation}rad)`;
  }

  fit(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(text.slice(0, mid) + '…').width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return text.slice(0, Math.max(1, lo)) + '…';
  }

  // Aro con luces: se encienden alternadas mientras gira.
  drawRim(phase, blinkOn = null) {
    const c = this.el.rim;
    const size = c.clientWidth;
    if (!size) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(size * dpr)) c.width = c.height = Math.round(size * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, size / 2 * dpr, size / 2 * dpr);
    ctx.clearRect(-size, -size, size * 2, size * 2);
    const R = size / 2;
    const ring = R * 0.085;
    const g = ctx.createLinearGradient(0, -R, 0, R);
    g.addColorStop(0, '#2c3140');
    g.addColorStop(1, '#12141b');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.arc(0, 0, R - ring, 0, TAU, true);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgb(255 255 255 / 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, R - 0.5, 0, TAU);
    ctx.stroke();

    const bulbs = 24;
    const r = R - ring / 2;
    for (let i = 0; i < bulbs; i++) {
      const a = (i / bulbs) * TAU;
      const on = blinkOn === null ? (i + phase) % 2 === 0 : blinkOn;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (on) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, ring * 0.9);
        glow.addColorStop(0, 'rgb(255 244 200 / 0.9)');
        glow.addColorStop(1, 'rgb(255 244 200 / 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, ring * 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = on ? '#fff6d6' : '#5b6072';
      ctx.beginPath();
      ctx.arc(x, y, ring * 0.2, 0, TAU);
      ctx.fill();
    }
  }

  indexAt(rotation) {
    const n = this.items.length;
    return Math.floor(mod(-Math.PI / 2 - rotation, TAU) / (TAU / n)) % n;
  }

  trigger() {
    if (this.result) this.closeResult(false);
    this.spin();
  }

  spin() {
    if (this.spinning) return;
    const n = this.items.length;
    if (!n) {
      this.el.items.focus();
      return;
    }
    unlockAudio();
    this.spinning = true;
    this.el.stage.classList.add('is-spinning');
    this.el.hint.textContent = 'Girando…';

    const index = randomInt(n);
    const seg = TAU / n;
    const within = 0.12 + randomFloat() * 0.76;
    const desired = -Math.PI / 2 - (index + within) * seg;
    const reduced = prefersReducedMotion();
    const speed = SPEEDS[this.state.speed];
    const start = this.rotation;
    const end = start + mod(desired - start, TAU) + (reduced ? 0 : speed.turns * TAU);
    const duration = reduced ? 400 : speed.ms;
    const t0 = performance.now();
    let last = this.indexAt(start);
    let lastRim = 0;

    const frame = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - t) ** 3.4;
      this.rotation = start + (end - start) * eased;
      this.el.canvas.style.transform = `rotate(${this.rotation}rad)`;
      const current = this.indexAt(this.rotation);
      if (current !== last) {
        last = current;
        tick(0.6 + (1 - t) * 0.4);
        this.pointerKick = now;
      }
      const kick = Math.exp(-(now - this.pointerKick) / 70);
      this.el.pointer.style.transform = `rotate(${-24 * kick * (1 - t * 0.5)}deg)`;
      if (now - lastRim > 110) {
        lastRim = now;
        this.drawRim(Math.floor(now / 110));
      }
      if (t < 1) requestAnimationFrame(frame);
      else this.finish(index);
    };
    requestAnimationFrame(frame);
  }

  finish(index) {
    this.spinning = false;
    this.el.stage.classList.remove('is-spinning');
    this.el.pointer.style.transform = '';
    this.el.hint.textContent = IDLE_HINT;
    this.rotation = mod(this.rotation, TAU);
    const name = this.items[index];
    const color = this.colorFor(index, this.items.length);
    this.result = { index, name, color };
    this.drawWheel();
    this.blink();
    chime();
    const box = this.el.wheel.getBoundingClientRect();
    burst(box.left + box.width / 2, box.top + box.height * 0.35, this.palette);
    this.state.history.unshift({ name, color, t: Date.now() });
    this.state.history = this.state.history.slice(0, 20);
    this.renderHistory();
    this.save();
    this.showResult();
    this.app.announce(`Resultado: ${name}`);
  }

  blink() {
    let k = 0;
    const id = setInterval(() => {
      this.drawRim(0, k % 2 === 0);
      if (++k > 6) {
        clearInterval(id);
        this.drawRim(0);
      }
    }, 140);
  }

  showResult() {
    const { card, cardName, cardSwatch, cardHide, cardAgain } = this.el;
    cardName.textContent = this.result.name;
    cardSwatch.style.background = this.result.color;
    cardHide.textContent = `Ocultar «${this.result.name.length > 18 ? this.result.name.slice(0, 18) + '…' : this.result.name}»`;
    cardHide.hidden = this.state.autohide;
    card.hidden = false;
    requestAnimationFrame(() => card.classList.add('is-open'));
    cardAgain.focus({ preventScroll: true });
  }

  closeResult(restoreFocus = true) {
    if (!this.result) return;
    const { card } = this.el;
    if (this.state.autohide) this.hide(this.result.name, false);
    card.classList.remove('is-open');
    card.hidden = true;
    this.result = null;
    this.drawWheel();
    if (restoreFocus) this.el.hub.focus({ preventScroll: true });
  }

  hide(name, close = true) {
    if (!this.state.hidden.includes(name)) this.state.hidden.push(name);
    if (close) {
      this.result = null;
      this.el.card.classList.remove('is-open');
      this.el.card.hidden = true;
      this.el.hub.focus({ preventScroll: true });
    }
    this.parse();
    this.save();
  }

  unhide(name) {
    this.state.hidden = this.state.hidden.filter((h) => h !== name);
    this.parse();
    this.save();
  }

  renderHistory() {
    const { history, historyEmpty } = this.el;
    historyEmpty.hidden = this.state.history.length > 0;
    history.replaceChildren(
      ...this.state.history.slice(0, 12).map((h) => {
        const li = document.createElement('li');
        const dot = document.createElement('span');
        dot.className = 'history-dot';
        dot.style.background = h.color;
        const name = document.createElement('span');
        name.className = 'history-name';
        name.textContent = h.name;
        const time = document.createElement('time');
        time.dateTime = new Date(h.t).toISOString();
        time.textContent = timeLabel(h.t);
        li.append(dot, name, time);
        return li;
      })
    );
  }

  buildPalettes() {
    const wrap = this.el.palettes;
    wrap.replaceChildren(
      ...Object.entries(PALETTES).map(([key, p]) => {
        const label = document.createElement('label');
        label.className = 'palette';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'wheel-palette';
        input.value = key;
        input.addEventListener('change', () => {
          this.state.palette = key;
          this.redraw();
          this.save();
        });
        const strip = document.createElement('span');
        strip.className = 'palette-strip';
        strip.setAttribute('aria-hidden', 'true');
        p.colors.slice(0, 5).forEach((c) => {
          const s = document.createElement('i');
          s.style.background = c;
          strip.append(s);
        });
        const text = document.createElement('span');
        text.className = 'palette-name';
        text.textContent = p.name;
        label.append(input, strip, text);
        return label;
      })
    );
  }

  syncForm() {
    const { title, items, autohide, speed, palettes } = this.el;
    title.value = this.state.title;
    items.value = this.state.text;
    autohide.checked = this.state.autohide;
    speed.forEach((r) => { r.checked = r.value === this.state.speed; });
    palettes.querySelectorAll('input').forEach((r) => { r.checked = r.value === this.state.palette; });
    this.renderHistory();
  }

  setLines(lines) {
    this.state.text = lines.join('\n');
    this.el.items.value = this.state.text;
    this.parse();
    this.save();
  }

  bind() {
    const { items, title, hub, canvas, autohide, speed, cardHide, cardAgain, cardClose, card } = this.el;
    items.addEventListener('input', debounce(() => {
      this.state.text = items.value;
      this.parse();
      this.save();
    }, 120));
    title.addEventListener('input', () => {
      this.state.title = title.value.slice(0, 60);
      this.renderMeta();
      this.save();
    });
    hub.addEventListener('click', () => this.trigger());
    canvas.addEventListener('click', () => this.trigger());
    autohide.addEventListener('change', () => {
      this.state.autohide = autohide.checked;
      this.save();
    });
    speed.forEach((r) => r.addEventListener('change', () => {
      this.state.speed = r.value;
      this.save();
    }));
    $('wheel-shuffle').addEventListener('click', () => this.setLines(shuffle(this.state.text.split('\n').map((l) => l.trim()).filter(Boolean))));
    $('wheel-sort').addEventListener('click', () => this.setLines(this.state.text.split('\n').map((l) => l.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'))));
    $('wheel-example').addEventListener('click', () => {
      this.state.hidden = [];
      this.setLines(EXAMPLE);
    });
    $('wheel-unhide-all').addEventListener('click', () => {
      this.state.hidden = [];
      this.parse();
      this.save();
    });
    $('wheel-history-clear').addEventListener('click', () => {
      this.state.history = [];
      this.renderHistory();
      this.save();
    });
    cardHide.addEventListener('click', () => this.result && this.hide(this.result.name));
    cardAgain.addEventListener('click', () => this.trigger());
    cardClose.addEventListener('click', () => this.closeResult());
    card.addEventListener('click', (e) => { if (e.target === card) this.closeResult(); });
  }

  escape() {
    if (this.result) this.closeResult();
  }

  onShow() {
    this.redraw();
  }

  shareState() {
    const { title, palette, speed, autohide } = this.state;
    return { title, items: this.all, palette, speed, autohide };
  }

  loadShared(raw) {
    const clean = sanitizeWheel({ ...raw, history: this.state.history });
    clean.hidden = [];
    this.state = clean;
    this.syncForm();
    this.parse();
    this.save();
  }
}

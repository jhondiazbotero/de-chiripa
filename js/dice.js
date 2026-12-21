// Modo dados: caras configurables (cantidad, texto y color) y lanzamiento.

import { DiceStage } from './dice-render.js';
import { getShape } from './geometry.js';
import { randomInt } from './rng.js';
import { unlockAudio, chime } from './sound.js';
import { burst } from './confetti.js';
import { store } from './store.js';
import { MATERIALS } from './materials.js';
import { clamp, debounce, isHexColor, timeLabel } from './util.js';

export const MIN_FACES = 2;
export const MAX_FACES = 100;
const MAX_DICE = 6;
const MAX_TEXT = 24;
const $ = (id) => document.getElementById(id);

export const BODY_COLORS = [
  { name: 'Marfil', hex: '#f3efe6' },
  { name: 'Rojo', hex: '#d62839' },
  { name: 'Lima', hex: '#d6ff3f' },
  { name: 'Azul', hex: '#2f6bff' },
  { name: 'Carbón', hex: '#23262f' },
];

const RAINBOW = [
  { text: 'Rojo', color: '#e5383b' },
  { text: 'Naranja', color: '#fb8500' },
  { text: 'Amarillo', color: '#ffd60a' },
  { text: 'Verde', color: '#2dc653' },
  { text: 'Azul', color: '#2f6bff' },
  { text: 'Morado', color: '#8e44ec' },
];

export const TEMPLATES = {
  numeros: { name: 'Números' },
  jenga: { name: 'Jenga de colores', n: 6 },
  colores: { name: 'Solo colores', n: 6 },
  sino: { name: 'Sí o no', n: 2 },
};

function numberFaces(n, color) {
  return Array.from({ length: n }, (_, i) => ({ text: String(i + 1), color }));
}

function templateFaces(key, n, color) {
  if (key === 'jenga') return RAINBOW.map((f) => ({ ...f }));
  if (key === 'colores') return RAINBOW.map((f) => ({ text: '', color: f.color }));
  if (key === 'sino') return [{ text: 'Sí', color: '#2dc653' }, { text: 'No', color: '#e5383b' }];
  return numberFaces(n, color);
}

export function sanitizeDice(raw) {
  const state = { n: 6, count: 1, template: 'numeros', body: BODY_COLORS[0].hex, pips: false, material: 'plastico', faces: numberFaces(6, BODY_COLORS[0].hex), history: [], last: [] };
  if (!raw || typeof raw !== 'object') return state;
  if (Number.isInteger(raw.n)) state.n = clamp(raw.n, MIN_FACES, MAX_FACES);
  if (Number.isInteger(raw.count)) state.count = clamp(raw.count, 1, MAX_DICE);
  if (raw.template in TEMPLATES || raw.template === 'personalizado') state.template = raw.template;
  if (isHexColor(raw.body)) state.body = raw.body;
  state.pips = raw.pips === true;
  if (raw.material in MATERIALS) state.material = raw.material;
  const faces = Array.isArray(raw.faces) ? raw.faces : [];
  state.faces = Array.from({ length: state.n }, (_, i) => {
    const f = faces[i];
    return {
      text: typeof f?.text === 'string' ? f.text.slice(0, MAX_TEXT) : String(i + 1),
      color: isHexColor(f?.color) ? f.color : state.body,
    };
  });
  if (Array.isArray(raw.history)) state.history = raw.history.filter((h) => h && Array.isArray(h.r)).slice(0, 20);
  if (Array.isArray(raw.last)) state.last = raw.last.filter((x) => Number.isInteger(x) && x >= 0 && x < state.n).slice(0, state.count);
  return state;
}

export class DiceMode {
  constructor(app) {
    this.app = app;
    this.state = sanitizeDice(store.get('dice', null));
    this.rolling = false;
    this.el = {
      stage: $('dice-stage'),
      canvas: $('dice-canvas'),
      roll: $('dice-roll'),
      results: $('dice-results'),
      total: $('dice-total'),
      hint: $('dice-hint'),
      n: $('dice-n'),
      nError: $('dice-n-error'),
      shape: $('dice-shape'),
      quick: $('dice-quick'),
      count: document.querySelectorAll('input[name="dice-count"]'),
      templates: document.querySelectorAll('input[name="dice-template"]'),
      bodies: $('dice-bodies'),
      faces: $('dice-faces'),
      pipsRow: $('dice-pips-row'),
      pips: $('dice-pips'),
      material: document.querySelectorAll('input[name="dice-material"]'),
      tip: $('dice-tip'),
      history: $('dice-history'),
      historyEmpty: $('dice-history-empty'),
    };
    this.save = debounce(() => store.set('dice', this.state), 200);
    if (window.matchMedia('(pointer: coarse)').matches) this.el.hint.textContent = 'Toca el dado para lanzarlo';
    this.stage = new DiceStage(this.el.canvas);
    this.buildBodies();
    this.bind();
    this.syncForm();
    this.renderFaces();
    this.apply(this.state.last.length === this.state.count ? this.state.last : null);
    this.renderResults(false);
    this.renderHistory();
  }

  apply(results) {
    const { n, count, faces, pips, material } = this.state;
    this.stage.setConfig({ faces: faces.slice(0, n), count, pips, material }, results);
    const info = getShape(n).info;
    this.el.shape.textContent = info.kind === 'prism' ? `Prisma de ${n} caras` : `${info.name} · ${n} caras`;
    this.el.pipsRow.hidden = n !== 6;
    this.el.tip.hidden = n <= 30;
    this.el.canvas.setAttribute('aria-label', `${count === 1 ? 'Un dado' : `${count} dados`} de ${n} caras`);
  }

  setFaceCount(n, { focus = false } = {}) {
    n = clamp(n, MIN_FACES, MAX_FACES);
    const { faces } = this.state;
    // Las caras nuevas siguen la numeración; las existentes no se pierden.
    for (let i = faces.length; i < n; i++) faces.push({ text: String(i + 1), color: this.state.body });
    this.state.faces = faces.slice(0, n);
    this.state.n = n;
    this.state.last = [];
    if (this.state.template === 'jenga' || this.state.template === 'colores' || this.state.template === 'sino') {
      if (TEMPLATES[this.state.template].n !== n) this.state.template = 'personalizado';
    }
    this.syncForm(focus);
    this.renderFaces();
    this.apply(null);
    this.renderResults(false);
    this.save();
  }

  setTemplate(key) {
    const def = TEMPLATES[key];
    const n = def.n || this.state.n;
    this.state.template = key;
    this.state.n = n;
    this.state.faces = templateFaces(key, n, this.state.body);
    this.state.pips = false;
    this.state.last = [];
    this.syncForm();
    this.renderFaces();
    this.apply(null);
    this.renderResults(false);
    this.save();
  }

  setBody(hex) {
    this.state.body = hex;
    this.state.faces.forEach((f) => { f.color = hex; });
    this.renderFaces();
    this.apply(this.state.last.length === this.state.count ? this.state.last : null);
    this.syncBodies();
    this.save();
  }

  markCustom() {
    if (this.state.template !== 'personalizado') {
      this.state.template = 'personalizado';
      this.el.templates.forEach((r) => { r.checked = false; });
    }
  }

  trigger() {
    this.roll();
  }

  async roll() {
    if (this.rolling) return;
    unlockAudio();
    this.rolling = true;
    this.el.stage.classList.add('is-rolling');
    this.el.roll.disabled = true;
    this.el.results.classList.add('is-pending');
    const results = Array.from({ length: this.state.count }, () => randomInt(this.state.n));
    await this.stage.roll(results);
    this.rolling = false;
    this.el.stage.classList.remove('is-rolling');
    this.el.roll.disabled = false;
    this.state.last = results;
    const faces = results.map((r) => this.state.faces[r]);
    this.state.history.unshift({ r: faces.map((f, i) => ({ text: f.text || `Cara ${results[i] + 1}`, color: f.color })), t: Date.now() });
    this.state.history = this.state.history.slice(0, 20);
    this.renderResults(true);
    this.renderHistory();
    this.save();
    const same = results.length > 1 && results.every((r) => r === results[0]);
    // Máximo: todas las caras que salieron tienen el número más alto del dado.
    const nums = this.state.faces.map((f) => (/^-?\d+$/.test(f.text.trim()) ? Number(f.text) : null));
    const top = nums.every((n) => n !== null) ? Math.max(...nums) : null;
    const max = top !== null && this.state.faces.length > 2 && results.every((r) => nums[r] === top);
    if (same || max) {
      this.app.toast(max ? `¡Chiripazo! ${results.length > 1 ? 'Todos sacaron' : 'Sacaste'} el máximo.` : '¡Chiripazo! Todos iguales.');
      chime();
      const box = this.el.canvas.getBoundingClientRect();
      burst(box.left + box.width / 2, box.top + box.height * 0.4, faces.map((f) => f.color).concat(['#d6ff3f', '#ffffff']));
    }
    const said = faces.map((f, i) => f.text || `cara ${results[i] + 1}`).join(', ');
    const sum = this.totalOf(faces);
    this.app.spotlight(sum !== null ? `${faces.map((f) => f.text).join(' + ')} = ${sum}` : faces.map((f, i) => f.text || `Cara ${results[i] + 1}`).join(' · '), faces[0].color);
    this.app.announce(`${results.length > 1 ? 'Resultados' : 'Resultado'}: ${said}${this.totalOf(faces) !== null ? `. Total ${this.totalOf(faces)}` : ''}${max ? '. ¡Chiripazo! El máximo.' : same ? '. ¡Chiripazo! Todos iguales.' : ''}`);
  }

  totalOf(faces) {
    if (faces.length < 2 || !faces.every((f) => /^-?\d+$/.test(f.text.trim()))) return null;
    return faces.reduce((acc, f) => acc + Number(f.text), 0);
  }

  renderResults(fresh) {
    const { results, total, hint } = this.el;
    results.classList.remove('is-pending');
    const last = this.state.last;
    if (!last.length) {
      results.replaceChildren();
      total.hidden = true;
      hint.hidden = false;
      return;
    }
    hint.hidden = true;
    const faces = last.map((r) => this.state.faces[r]);
    results.replaceChildren(
      ...faces.map((f, i) => {
        const li = document.createElement('li');
        li.className = 'result-chip';
        if (fresh) li.style.animationDelay = `${i * 50}ms`;
        li.classList.toggle('is-fresh', fresh);
        const sw = document.createElement('span');
        sw.className = 'result-chip-swatch';
        sw.style.background = f.color;
        const name = document.createElement('span');
        name.className = 'result-chip-text';
        name.textContent = f.text || `Cara ${last[i] + 1}`;
        li.append(sw, name);
        return li;
      })
    );
    const sum = this.totalOf(faces);
    total.hidden = sum === null;
    if (sum !== null) total.querySelector('strong').textContent = String(sum);
  }

  renderHistory() {
    const { history, historyEmpty } = this.el;
    historyEmpty.hidden = this.state.history.length > 0;
    history.replaceChildren(
      ...this.state.history.slice(0, 12).map((h) => {
        const li = document.createElement('li');
        const dots = document.createElement('span');
        dots.className = 'history-dots';
        h.r.slice(0, MAX_DICE).forEach((x) => {
          const d = document.createElement('span');
          d.className = 'history-dot';
          d.style.background = isHexColor(x.color) ? x.color : '#888';
          dots.append(d);
        });
        const name = document.createElement('span');
        name.className = 'history-name';
        name.textContent = h.r.map((x) => String(x.text)).join(' · ');
        const time = document.createElement('time');
        time.dateTime = new Date(h.t).toISOString();
        time.textContent = timeLabel(h.t);
        li.append(dots, name, time);
        return li;
      })
    );
  }

  renderFaces() {
    const { faces } = this.el;
    const rows = this.state.faces.map((f, i) => {
      const li = document.createElement('li');
      li.className = 'face-row';
      const num = document.createElement('span');
      num.className = 'face-num';
      num.textContent = String(i + 1);
      const color = document.createElement('input');
      color.type = 'color';
      color.value = f.color;
      color.className = 'face-color';
      color.setAttribute('aria-label', `Color de la cara ${i + 1}`);
      color.addEventListener('input', () => {
        f.color = color.value;
        this.markCustom();
        this.syncBodies();
        this.apply(this.state.last.length === this.state.count ? this.state.last : null);
        this.renderResults(false);
        this.save();
      });
      const text = document.createElement('input');
      text.type = 'text';
      text.value = f.text;
      text.maxLength = MAX_TEXT;
      text.placeholder = 'Solo color';
      text.className = 'face-text';
      text.setAttribute('aria-label', `Texto de la cara ${i + 1}`);
      text.addEventListener('input', () => {
        f.text = text.value.slice(0, MAX_TEXT);
        this.markCustom();
        this.apply(this.state.last.length === this.state.count ? this.state.last : null);
        this.renderResults(false);
        this.save();
      });
      li.append(num, color, text);
      return li;
    });
    faces.replaceChildren(...rows);
  }

  buildBodies() {
    this.el.bodies.replaceChildren(
      ...BODY_COLORS.map((b) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'swatch';
        btn.style.setProperty('--sw', b.hex);
        btn.title = `Todas las caras en ${b.name.toLowerCase()}`;
        btn.setAttribute('aria-label', `Todas las caras en ${b.name.toLowerCase()}`);
        btn.dataset.hex = b.hex;
        btn.addEventListener('click', () => this.setBody(b.hex));
        return btn;
      })
    );
    const custom = document.createElement('label');
    custom.className = 'swatch swatch--custom';
    custom.title = 'Otro color para todas las caras';
    const input = document.createElement('input');
    input.type = 'color';
    input.value = this.state.body;
    input.setAttribute('aria-label', 'Otro color para todas las caras');
    input.addEventListener('input', () => this.setBody(input.value));
    custom.append(input);
    this.el.bodies.append(custom);
    this.syncBodies();
  }

  syncBodies() {
    // Solo se marca si de verdad todas las caras tienen ese color.
    const uniform = this.state.faces.every((f) => f.color === this.state.body);
    this.el.bodies.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(uniform && b.dataset.hex === this.state.body)));
  }

  syncForm(keepN = false) {
    const { n, count, templates, pips, quick } = this.el;
    if (!keepN) n.value = String(this.state.n);
    n.removeAttribute('aria-invalid');
    this.el.nError.hidden = true;
    count.forEach((r) => { r.checked = Number(r.value) === this.state.count; });
    templates.forEach((r) => { r.checked = r.value === this.state.template; });
    pips.checked = this.state.pips;
    this.el.material.forEach((r) => { r.checked = r.value === this.state.material; });
    quick.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === this.state.n)));
    this.syncBodies();
  }

  bind() {
    const { n, nError, roll, canvas, count, templates, pips, quick } = this.el;
    const readN = () => {
      const raw = n.value.trim();
      const value = Number(raw);
      const ok = /^\d+$/.test(raw) && value >= MIN_FACES && value <= MAX_FACES;
      n.setAttribute('aria-invalid', String(!ok));
      nError.hidden = ok;
      return ok ? value : null;
    };
    n.addEventListener('input', debounce(() => {
      const value = readN();
      if (value !== null && value !== this.state.n) this.setFaceCount(value, { focus: true });
    }, 250));
    n.addEventListener('change', () => {
      if (readN() === null) {
        n.value = String(this.state.n);
        readN();
      }
    });
    $('dice-minus').addEventListener('click', () => this.setFaceCount(this.state.n - 1));
    $('dice-plus').addEventListener('click', () => this.setFaceCount(this.state.n + 1));
    quick.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.setFaceCount(Number(b.dataset.n))));
    count.forEach((r) => r.addEventListener('change', () => {
      this.state.count = Number(r.value);
      this.state.last = [];
      this.apply(null);
      this.renderResults(false);
      this.save();
    }));
    templates.forEach((r) => r.addEventListener('change', () => this.setTemplate(r.value)));
    this.el.material.forEach((r) => r.addEventListener('change', () => {
      if (!(r.value in MATERIALS)) return;
      this.state.material = r.value;
      this.apply(this.state.last.length === this.state.count ? this.state.last : null);
      this.save();
    }));
    pips.addEventListener('change', () => {
      this.state.pips = pips.checked;
      this.apply(this.state.last.length === this.state.count ? this.state.last : null);
      this.save();
    });
    $('dice-renumber').addEventListener('click', () => {
      this.state.faces.forEach((f, i) => { f.text = String(i + 1); });
      this.markCustom();
      this.renderFaces();
      this.apply(this.state.last.length === this.state.count ? this.state.last : null);
      this.renderResults(false);
      this.save();
    });
    $('dice-history-clear').addEventListener('click', () => {
      this.state.history = [];
      this.renderHistory();
      this.save();
    });
    roll.addEventListener('click', () => this.roll());
    canvas.addEventListener('click', () => this.roll());
  }

  escape() {}

  shareState() {
    const { n, count, template, body, pips, material, faces } = this.state;
    return { n, count, template, body, pips, material, faces: faces.slice(0, n) };
  }

  loadShared(raw) {
    this.state = sanitizeDice({ ...raw, history: this.state.history, last: [] });
    this.syncForm();
    this.renderFaces();
    this.apply(null);
    this.renderResults(false);
    this.save();
  }
}

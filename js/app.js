// Arranque: pestañas, atajos de teclado, sonido, compartir y pantalla completa.

import { WheelMode } from './wheel.js';
import { DiceMode } from './dice.js';
import { NumbersMode } from './numbers.js';
import { CoinMode } from './coin.js';
import { ShuffleMode } from './shuffle.js';
import { LotsMode } from './lots.js';
import { setSoundEnabled } from './sound.js';
import { store } from './store.js';

const $ = (id) => document.getElementById(id);
const MODES = ['ruleta', 'dados', 'numeros', 'moneda', 'barajar', 'suertes'];
const TITLES = {
  ruleta: 'Ruleta aleatoria',
  dados: 'Dados personalizables',
  numeros: 'Números al azar',
  moneda: 'Cara o sello',
  barajar: 'Barajar y hacer grupos',
  suertes: 'Echar suertes',
};
const STAGES = { ruleta: 'wheel-stage', dados: 'dice-stage', numeros: 'num-stage', moneda: 'coin-stage', barajar: 'shuffle-stage', suertes: 'lots-stage' };
const SHARED_TOAST = {
  ruleta: 'Abriste una ruleta compartida.',
  dados: 'Abriste un dado compartido.',
  numeros: 'Abriste un rango de números compartido.',
  moneda: 'Abriste una moneda compartida.',
  barajar: 'Abriste una lista compartida.',
  suertes: 'Abriste unas cartas compartidas.',
};

function encode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(text) {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

const app = {
  mode: 'ruleta',
  announce(text) {
    const el = $('announcer');
    el.textContent = '';
    requestAnimationFrame(() => { el.textContent = text; });
  },
  toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('is-visible');
    clearTimeout(this.toastId);
    this.toastId = setTimeout(() => el.classList.remove('is-visible'), 2600);
  },
};

const modes = {
  ruleta: new WheelMode(app),
  dados: new DiceMode(app),
  numeros: new NumbersMode(app),
  moneda: new CoinMode(app),
  barajar: new ShuffleMode(app),
  suertes: new LotsMode(app),
};

function show(mode, { focus = false } = {}) {
  if (!MODES.includes(mode)) mode = 'ruleta';
  app.mode = mode;
  MODES.forEach((m) => {
    const tab = $(`tab-${m}`);
    const view = $(`view-${m}`);
    const active = m === mode;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    view.hidden = !active;
  });
  document.title = `${TITLES[mode]} · Azar`;
  if (location.hash !== `#${mode}`) history.replaceState(null, '', `#${mode}`);
  store.set('mode', mode);
  const tab = $(`tab-${mode}`);
  if (focus) tab.focus();
  tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  modes[mode].onShow?.();
}

// Enlace compartido: #ruleta=... o #dados=...
function readHash() {
  const m = location.hash.match(new RegExp(`^#(${MODES.join('|')})(?:=([\\w-]+))?$`));
  if (!m) return store.get('mode', 'ruleta');
  if (m[2]) {
    try {
      modes[m[1]].loadShared(decode(m[2]));
      app.toast(SHARED_TOAST[m[1]]);
    } catch {
      app.toast('El enlace compartido no se pudo leer.');
    }
  }
  return m[1];
}

async function share() {
  const url = `${location.origin}${location.pathname}#${app.mode}=${encode(modes[app.mode].shareState())}`;
  try {
    await navigator.clipboard.writeText(url);
    app.toast('Enlace copiado. Quien lo abra verá esta misma configuración.');
  } catch {
    window.prompt('Copia este enlace:', url);
  }
}

function toggleFullscreen() {
  const stage = $(STAGES[app.mode]);
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.().catch(() => app.toast('Este navegador no permite pantalla completa.'));
}

function bindChrome() {
  MODES.forEach((m, i) => {
    const tab = $(`tab-${m}`);
    tab.addEventListener('click', () => show(m));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      show(MODES[(i + (e.key === 'ArrowRight' ? 1 : MODES.length - 1)) % MODES.length], { focus: true });
    });
  });

  const sound = $('btn-sound');
  let soundOn = store.get('sound', true);
  const syncSound = () => {
    setSoundEnabled(soundOn);
    sound.setAttribute('aria-pressed', String(soundOn));
    sound.setAttribute('aria-label', soundOn ? 'Silenciar' : 'Activar sonido');
    sound.title = soundOn ? 'Silenciar' : 'Activar sonido';
  };
  syncSound();
  sound.addEventListener('click', () => {
    soundOn = !soundOn;
    store.set('sound', soundOn);
    syncSound();
  });

  $('btn-share').addEventListener('click', share);
  $('btn-fullscreen').addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    $('btn-fullscreen').setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
    setTimeout(() => modes[app.mode].onShow?.(), 60);
  });

  document.querySelectorAll('[data-clear-data]').forEach((b) => b.addEventListener('click', () => {
    if (!window.confirm('¿Borrar las listas, los dados y el historial guardados en este navegador?')) return;
    store.clear();
    location.hash = '';
    location.reload();
  }));

  // Espacio o Enter lanzan, salvo cuando se escribe o se usa un control.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      modes[app.mode].escape();
      return;
    }
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t.closest('input, textarea, select, button, a, label, summary, [contenteditable="true"]')) return;
    e.preventDefault();
    modes[app.mode].trigger();
  });
}

bindChrome();
show(readHash());
window.addEventListener('hashchange', () => show(readHash()));

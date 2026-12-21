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

const PREFS_DEFAULT = { theme: 'dark', table: 'pizarra', big: 'fullscreen' };
const prefs = { ...PREFS_DEFAULT, ...store.get('prefs', {}) };
const THEMES = ['dark', 'light', 'auto'];
const TABLES = ['pizarra', 'fieltro', 'madera'];
const BIG = ['never', 'fullscreen', 'always'];

const app = {
  mode: 'ruleta',
  // Resultado a pantalla completa: se cierra solo, con clic o con cualquier tecla.
  spotlight(text, color = '#d6ff3f', title = '¡Chiripazo!') {
    const on = prefs.big === 'always' || (prefs.big === 'fullscreen' && document.fullscreenElement);
    if (!on || !text) return;
    document.querySelector('.spotlight')?.remove();
    const el = document.createElement('div');
    el.className = 'spotlight';
    el.style.setProperty('--spot', color);
    el.setAttribute('role', 'presentation');
    const label = document.createElement('p');
    label.className = 'spotlight-label';
    label.textContent = title;
    const big = document.createElement('p');
    big.className = 'spotlight-text';
    big.textContent = text;
    big.style.setProperty('--len', String(Math.min(40, Math.max(3, [...text].length))));
    el.append(label, big);
    (document.fullscreenElement || document.body).append(el);
    requestAnimationFrame(() => el.classList.add('is-open'));
    const close = () => {
      el.classList.remove('is-open');
      setTimeout(() => el.remove(), 250);
      document.removeEventListener('keydown', close, true);
    };
    el.addEventListener('click', close);
    setTimeout(() => document.addEventListener('keydown', close, true), 300);
    setTimeout(close, 3200);
  },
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
  document.title = `${TITLES[mode]} · ¡De Chiripa!`;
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

function applyPrefs() {
  const root = document.documentElement;
  const dark = prefs.theme === 'dark' || (prefs.theme === 'auto' && !matchMedia('(prefers-color-scheme: light)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.table = prefs.table;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0a0b0f' : '#f1efe9';
  document.querySelector('meta[name="color-scheme"]').content = dark ? 'dark' : 'light';
  for (const [name, value] of [['pref-theme', prefs.theme], ['pref-table', prefs.table], ['pref-big', prefs.big]]) {
    document.querySelectorAll(`input[name="${name}"]`).forEach((r) => { r.checked = r.value === value; });
  }
  modes.ruleta?.redraw?.();
}

function bindSettings() {
  const dialog = $('settings');
  $('btn-settings').addEventListener('click', () => dialog.showModal());
  $('settings-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  const bindGroup = (name, key, allowed) => document.querySelectorAll(`input[name="${name}"]`).forEach((r) => r.addEventListener('change', () => {
    if (!allowed.includes(r.value)) return;
    prefs[key] = r.value;
    store.set('prefs', prefs);
    applyPrefs();
  }));
  bindGroup('pref-theme', 'theme', THEMES);
  bindGroup('pref-table', 'table', TABLES);
  bindGroup('pref-big', 'big', BIG);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => prefs.theme === 'auto' && applyPrefs());

  // Instalar como app: Chrome y Android dan el aviso; en iPhone se explica el paso.
  const install = $('btn-install');
  const status = $('install-status');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let deferred = null;
  status.textContent = standalone
    ? 'Ya la tienes instalada: la estás usando como app.'
    : ios
      ? 'En iPhone: abre esta página en Safari, toca Compartir y luego «Agregar a inicio».'
      : 'Si tu navegador lo permite, aparece el botón para instalarla. También puedes buscar «Instalar» o «Agregar a pantalla de inicio» en su menú.';
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    install.hidden = false;
  });
  install.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    deferred = null;
    install.hidden = true;
    if (choice?.outcome === 'accepted') app.toast('Listo: ¡De Chiripa! quedó instalada.');
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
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

  // Un clic con el mouse o el dedo no deja el foco pegado en el control:
  // así la barra espaciadora vuelve a lanzar en vez de repetir ese botón.
  document.addEventListener('click', (e) => {
    if (e.detail === 0) return;
    const control = e.target.closest('button, [role="tab"], input[type="radio"], input[type="checkbox"], summary, label');
    if (control && !control.closest('dialog')) setTimeout(() => document.activeElement?.matches('button, input[type="radio"], input[type="checkbox"], summary') && document.activeElement.blur(), 0);
  });

  // Espacio o Enter lanzan, salvo cuando se escribe o cuando el teclado está sobre un control.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      modes[app.mode].escape();
      return;
    }
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target;
    const typing = t.closest('input:not([type="radio"]):not([type="checkbox"]), textarea, select, [contenteditable="true"]');
    if (typing) return;
    // Sobre una pestaña, Espacio también lanza; sobre otros botones manda el botón.
    if (t.closest('button:not([role="tab"]), a, summary, input, label') ) return;
    e.preventDefault();
    modes[app.mode].trigger();
  });
}

bindChrome();
bindSettings();
applyPrefs();
show(readHash());
window.addEventListener('hashchange', () => show(readHash()));

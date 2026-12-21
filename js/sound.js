// Sonidos sintetizados con Web Audio: sin archivos que descargar.

let ctx = null;
let enabled = true;
let noise = null;
let lastTick = 0;

export function setSoundEnabled(value) {
  enabled = value;
}

function audio() {
  if (!enabled) return null;
  if (!ctx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// El navegador solo deja sonar después de un gesto de la persona.
export function unlockAudio() {
  audio();
}

function noiseBuffer(a) {
  if (noise) return noise;
  noise = a.createBuffer(1, a.sampleRate * 0.25, a.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

export function tick(strength = 1) {
  const a = audio();
  if (!a) return;
  const now = performance.now();
  if (now - lastTick < 28) return;
  lastTick = now;
  const t = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.03);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.09 * strength, t + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + 0.05);
}

export function clack(strength = 1) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noiseBuffer(a);
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1400 + Math.random() * 1400;
  band.Q.value = 3;
  const gain = a.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.5 * strength, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  src.connect(band).connect(gain).connect(a.destination);
  src.start(t);
  src.stop(t + 0.08);

  const thump = a.createOscillator();
  const tg = a.createGain();
  thump.frequency.setValueAtTime(180, t);
  thump.frequency.exponentialRampToValueAtTime(70, t + 0.06);
  tg.gain.setValueAtTime(0.0001, t);
  tg.gain.exponentialRampToValueAtTime(0.25 * strength, t + 0.004);
  tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  thump.connect(tg).connect(a.destination);
  thump.start(t);
  thump.stop(t + 0.09);
}

export function chime() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  [659.25, 987.77, 1318.5].forEach((freq, i) => {
    const osc = a.createOscillator();
    const gain = a.createGain();
    const start = t + i * 0.07;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.07, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
    osc.connect(gain).connect(a.destination);
    osc.start(start);
    osc.stop(start + 0.65);
  });
}

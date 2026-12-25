// Micrófono y tonos de referencia con la Web Audio API.

import { detectPitch } from './pitch.js';
import { midiToFreq } from './music.js';
import { brightness, cleanliness } from './timbre.js';

let ctx, analyser, stream, buf;

function context() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  // iOS usa además 'interrupted' tras una llamada o al bloquear la pantalla.
  if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
  return ctx;
}

/** Pide el micrófono. Debe llamarse desde un toque del usuario (requisito de iOS). */
export async function openMic() {
  const ac = context();
  if (stream?.active) return;
  // Sin los filtros de llamada: distorsionan el tono de una nota sostenida.
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  analyser = ac.createAnalyser();
  analyser.fftSize = 2048;
  buf = new Float32Array(analyser.fftSize);
  ac.createMediaStreamSource(stream).connect(analyser);
}

export function closeMic() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

export function readPitch() {
  if (!stream) return null;
  analyser.getFloatTimeDomainData(buf);
  return detectPitch(buf, ctx.sampleRate);
}

/** Brillo y limpieza del instante actual, o null si no hay voz. */
export function readTimbre() {
  if (!stream) return null;
  analyser.getFloatTimeDomainData(buf);
  // Umbral más permisivo que el del afinador, para no descartar la voz aireada.
  const pitch = detectPitch(buf, ctx.sampleRate, { threshold: 0.5 });
  if (!pitch) return null;
  const db = new Float32Array(analyser.frequencyBinCount);
  analyser.getFloatFrequencyData(db);
  const bright = brightness(db, ctx.sampleRate);
  return bright === null ? null : { brightness: bright, cleanliness: cleanliness(pitch.clarity) };
}

// Armónicos fuertes: los parlantes de celular casi no reproducen los graves puros.
const HARMONICS = [1, 0.6, 0.4, 0.25];
const PEAK = 0.9; // volumen máximo sin saturar (1 es el tope)

let playing = [];

let guide = null;

/** Nota continua y suave para cantar encima (con audífonos). */
export function startGuide(midi) {
  stopGuide();
  const ac = context();
  const gain = ac.createGain();
  gain.gain.value = 0.12;
  gain.connect(ac.destination);
  guide = [1, 2].map((harmonic) => {
    const osc = ac.createOscillator();
    osc.frequency.value = midiToFreq(midi) * harmonic;
    osc.connect(gain);
    osc.start();
    return osc;
  });
}

export function stopGuide() {
  guide?.forEach((osc) => osc.stop());
  guide = null;
}

/** Corta la nota de referencia si todavía suena. */
export function stopNote() {
  stopGuide();
  playing.forEach((osc) => osc.stop());
  playing = [];
}

/** Toca la nota de referencia. */
export function playNote(midi, seconds = 2) {
  const ac = context();
  const t = ac.currentTime;
  const level = PEAK / HARMONICS.reduce((a, b) => a + b);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.04);
  gain.gain.setValueAtTime(level, t + seconds - 0.15);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  gain.connect(ac.destination);

  HARMONICS.forEach((amount, i) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.frequency.value = midiToFreq(midi) * (i + 1);
    g.gain.value = amount;
    osc.connect(g).connect(gain);
    osc.start(t);
    osc.stop(t + seconds);
    playing.push(osc);
    osc.onended = () => (playing = playing.filter((o) => o !== osc));
  });
}

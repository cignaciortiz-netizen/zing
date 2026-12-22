// Micrófono y tonos de referencia con la Web Audio API.

import { detectPitch } from './pitch.js';
import { midiToFreq } from './music.js';

let ctx, analyser, stream, buf;

function context() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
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

/** Toca la nota de referencia (fundamental + armónicos suaves). */
export function playNote(midi, seconds = 1) {
  const ac = context();
  const t = ac.currentTime;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.04);
  gain.gain.setValueAtTime(0.25, t + seconds - 0.15);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  gain.connect(ac.destination);

  [[1, 1], [2, 0.3], [3, 0.12]].forEach(([harmonic, level]) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.frequency.value = midiToFreq(midi) * harmonic;
    g.gain.value = level;
    osc.connect(g).connect(gain);
    osc.start(t);
    osc.stop(t + seconds);
  });
}

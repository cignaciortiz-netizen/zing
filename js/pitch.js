// Detección de tono con el algoritmo YIN (de Cheveigné y Kawahara, 2002).

const MIN_HZ = 60;
const MAX_HZ = 1200;

/**
 * @param {Float32Array} buf muestras de audio
 * @param {number} sampleRate
 * @returns {{freq: number, clarity: number} | null} null si es silencio o no hay un tono claro
 */
export function detectPitch(buf, sampleRate, { minRms = 0.004, threshold = 0.15 } = {}) {
  const half = buf.length >> 1;

  let energy = 0;
  for (let i = 0; i < buf.length; i++) energy += buf[i] * buf[i];
  if (Math.sqrt(energy / buf.length) < minRms) return null;

  const tauMin = Math.max(2, Math.floor(sampleRate / MAX_HZ));
  const tauMax = Math.min(half - 1, Math.ceil(sampleRate / MIN_HZ));

  // Diferencia acumulada, normalizada por su media.
  const d = new Float32Array(tauMax + 1);
  d[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const diff = buf[i] - buf[i + tau];
      sum += diff * diff;
    }
    running += sum;
    d[tau] = running ? (sum * tau) / running : 1;
  }

  // Primer mínimo bajo el umbral (evita errores de octava).
  let tau = tauMin;
  while (tau <= tauMax && d[tau] >= threshold) tau++;
  if (tau > tauMax) return null;
  while (tau < tauMax && d[tau + 1] < d[tau]) tau++;

  // Interpolación parabólica para precisión de fracción de muestra.
  let better = tau;
  if (tau > 1 && tau < tauMax) {
    const a = d[tau - 1], b = d[tau], c = d[tau + 1];
    const den = a + c - 2 * b;
    if (den) better = tau + (a - c) / (2 * den);
  }

  return { freq: sampleRate / better, clarity: 1 - d[tau] };
}

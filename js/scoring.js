// Convierte las muestras de afinación de una nota en un puntaje 0-100.

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * @param {number[]} cents desviaciones de cada muestra con voz
 * @param {number} tolerance margen en cents que cuenta como afinado
 */
export function scoreNote(cents, tolerance) {
  if (cents.length < 5) return { voiced: false, score: 0, inTune: 0, bias: 0, spread: 0 };

  const abs = cents.map(Math.abs);
  const inTune = abs.filter((c) => c <= tolerance).length / cents.length;
  const typical = median(abs);
  const closeness = Math.min(1, Math.max(0, 1 - (typical - 10) / 90));
  const bias = median(cents); // + = agudo, - = grave
  const spread = median(cents.map((c) => Math.abs(c - bias))); // estabilidad: menor es mejor

  return {
    voiced: true,
    score: Math.round(100 * (0.7 * inTune + 0.3 * closeness)),
    inTune,
    bias: Math.round(bias),
    spread: Math.round(spread),
  };
}

/** Si saltas la nota sin completar el tiempo, el puntaje se reduce en proporción. */
export const holdScore = (score, held, target) => Math.round(score * Math.min(1, held / target));

export const starsFor = (score) => (score >= 88 ? 3 : score >= 75 ? 2 : score >= 60 ? 1 : 0);

/** Notas que conviene repetir: sin voz, bajo 75 puntos o sin completar el tiempo. Sin repetidas. */
export const failedNotes = (results, target) =>
  [...new Set(results.filter((r) => !r.voiced || r.score < 75 || r.held < target - 0.05).map((r) => r.midi))];

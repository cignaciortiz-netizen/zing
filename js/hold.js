// Nota sostenida: solo cuenta el tiempo SEGUIDO dentro del margen.

export const SECONDS = [3, 5, 6, 8];
export const PHRASE_SECONDS = [2, 3, 5, 6];
/** Cuánto suena cada nota de una frase, en segundos. */
export const TEMPOS = { lenta: 1.8, normal: 1.2, rapida: 0.7 };
export const MARGINS = { suave: 1.3, exigente: 1, experto: 0.7 };

/** Margen final en cents para un nivel según la exigencia elegida. */
export const toleranceFor = (base, margin) => Math.max(10, Math.round(base * (MARGINS[margin] ?? 1)));

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s[s.length >> 1];
};

/**
 * @param {number} target segundos que hay que sostener
 * @param {number} tolerance margen en cents
 * grace: un desliz o corte más corto que esto no reinicia la cuenta.
 * window: se promedia este tramo para que un vibrato natural no la reinicie.
 */
export function createHold({ target, tolerance, grace = 0.35, window = 0.2 }) {
  let recent = [], time = 0, held = 0, off = 0, best = 0;

  return {
    /** @param {number|null} cents desviación actual, o null si no hay voz */
    update(cents, dt) {
      time += dt;
      let smooth = null;
      if (cents === null) {
        recent = [];
      } else {
        recent = [...recent.filter((r) => time - r.time < window), { time, cents }];
        smooth = median(recent.map((r) => r.cents));
      }

      const inTune = smooth !== null && Math.abs(smooth) <= tolerance;
      if (inTune) {
        held += dt;
        off = 0;
      } else {
        off += dt;
        if (off > grace) held = 0;
      }
      best = Math.max(best, held);
      return { held, best, inTune, smooth, done: held >= target - 1e-9 };
    },
    /** Corta la racha (p. ej. al volver a escuchar la nota); la mejor marca se conserva. */
    reset() {
      recent = [];
      held = 0;
      off = 0;
    },
  };
}

// Reto del día: las mismas frases todo el día, distintas mañana.

export const DAILY_BONUS = 50;

/** Generador pseudoaleatorio con semilla (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {string} day 'AAAA-MM-DD' */
export function dailyLevel(day) {
  const rng = seeded(Number(day.replaceAll('-', '')));
  const steps = [0, 2, 4, 5, 7];
  const patterns = Array.from({ length: 4 }, () => {
    const phrase = [0];
    while (phrase.length < 3) {
      const step = steps[Math.floor(rng() * steps.length)];
      if (step !== phrase.at(-1)) phrase.push(step);
    }
    return phrase;
  });
  return { id: 0, daily: true, echo: true, name: 'Reto del día', tolerance: 28, patterns };
}

/** Entrega el premio una sola vez por día, con 60 puntos o más. Devuelve la XP ganada. */
export function claimDaily(state, score, day) {
  if (score < 60 || state.daily === day) return 0;
  state.daily = day;
  state.xp += DAILY_BONUS;
  return DAILY_BONUS;
}

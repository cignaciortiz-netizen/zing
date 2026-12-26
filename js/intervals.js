// Qué saltos de nota te cuestan. Un salto se mide en semitonos, con signo (+ sube, - baja).

const NAMES = ['', 'Medio tono', 'Tono', '3ª menor', '3ª mayor (Do-Mi)', '4ª (Do-Fa)', 'Tritono', '5ª (Do-Sol)', '6ª menor', '6ª mayor (Do-La)', '7ª menor', '7ª mayor', 'Octava'];

export const intervalName = (steps) => `${steps > 0 ? '⬆️' : '⬇️'} ${NAMES[Math.abs(steps)] ?? `${Math.abs(steps)} semitonos`}`;

const RECENT = 20;

export function recordIntervals(intervals, results) {
  for (const r of results) {
    if (!r.voiced || !r.interval) continue;
    const list = (intervals[r.interval] ??= []);
    list.push(r.score);
    list.splice(0, list.length - RECENT);
  }
}

/** Saltos con al menos 2 intentos, del que más cuesta al que mejor sale. */
export const intervalStats = (intervals) => Object.entries(intervals)
  .filter(([, list]) => list.length >= 2)
  .map(([steps, list]) => ({ steps: Number(steps), score: Math.round(list.reduce((a, b) => a + b, 0) / list.length) }))
  .sort((a, b) => a.score - b.score);

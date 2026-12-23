// Niveles del camino. Cada patrón son semitonos sobre una nota base que se ajusta a tu rango.

export const LEVELS = [
  { id: 1, track: 'camino', first: true, icon: '🌱', name: 'Primera nota', desc: 'Sostén una nota sin moverte.', patterns: [[0], [0], [0], [0], [0]], tolerance: 40 },
  { id: 2, track: 'camino', icon: '🎯', name: 'Puntería', desc: 'Notas sueltas en distintos lugares de tu voz.', patterns: [[0], [4], [2], [7], [5], [9]], tolerance: 35 },
  { id: 3, track: 'camino', icon: '🪜', name: 'Tres peldaños', desc: 'Do, Re, Mi: subir y bajar paso a paso.', patterns: [[0, 2, 4, 2, 0]], reps: 2, tolerance: 35 },
  { id: 4, track: 'camino', icon: '⛰️', name: 'Cinco notas', desc: 'La escala de calentamiento clásica.', patterns: [[0, 2, 4, 5, 7, 5, 4, 2, 0]], tolerance: 30 },
  { id: 5, track: 'camino', icon: '🦘', name: 'Saltos cortos', desc: 'Terceras: saltar sin pasar por la nota del medio.', patterns: [[0, 4], [2, 5], [4, 7], [7, 4], [4, 0]], tolerance: 30 },
  { id: 6, track: 'camino', icon: '🔺', name: 'Arpegio', desc: 'Do, Mi, Sol, Do agudo y de vuelta.', patterns: [[0, 4, 7, 12, 7, 4, 0]], reps: 2, tolerance: 25 },
  { id: 7, track: 'camino', icon: '🌈', name: 'Escala mayor', desc: 'La octava completa.', patterns: [[0, 2, 4, 5, 7, 9, 11, 12]], tolerance: 25 },
  { id: 8, track: 'camino', icon: '🌙', name: 'Color menor', desc: 'Escala menor: medios tonos más finos.', patterns: [[0, 2, 3, 5, 7, 8, 10, 12]], tolerance: 22 },
  { id: 9, track: 'camino', icon: '🔬', name: 'Medio tono', desc: 'Cromáticos: distancias muy pequeñas.', patterns: [[0, 1, 2, 3, 4, 3, 2, 1, 0]], tolerance: 20 },
  { id: 10, track: 'camino', icon: '🚀', name: 'Grandes saltos', desc: 'Quintas y octavas.', patterns: [[0, 7], [0, 12], [12, 0], [2, 9], [7, 0]], tolerance: 20 },
  { id: 11, track: 'camino', icon: '🎲', name: 'Sorpresa', desc: 'Notas al azar en todo tu rango.', random: 10, tolerance: 18 },
  { id: 12, track: 'camino', icon: '👑', name: 'Maestría', desc: 'Al azar, sostenidas y con margen mínimo.', random: 12, tolerance: 15 },

  // Control de voz: se abre desde el principio.
  { id: 13, track: 'control', first: true, icon: '🏓', name: 'Ida y vuelta', desc: 'Do-Re, Do-Mi, Do-Fa, Do-Sol: siempre volviendo a la base.', patterns: [[0, 2, 0, 4, 0, 5, 0, 7, 0]], tolerance: 30 },
  { id: 14, track: 'control', icon: '🤏', name: 'Medios tonos', desc: 'Alejarte medio tono, uno, uno y medio… y volver.', patterns: [[0, 1, 0, 2, 0, 3, 0, 4, 0]], tolerance: 25 },
  { id: 15, track: 'control', icon: '🐜', name: 'Escalera cromática', desc: 'Subir y bajar solo de a medio tono.', patterns: [[0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]], tolerance: 25 },
  { id: 16, track: 'control', icon: '🤸', name: 'Saltos largos', desc: 'Desde la base cada vez más lejos, hasta la octava.', patterns: [[0, 5, 0, 7, 0, 9, 0, 11, 0, 12, 0]], tolerance: 22 },
  { id: 17, track: 'control', icon: '🧠', name: 'Salto y ajuste', desc: 'Salto grande y enseguida medio tono.', patterns: [[0, 4, 3, 4, 0, 7, 6, 7, 0, 5, 4, 5, 0]], tolerance: 20 },
];

export const getLevel = (id) => LEVELS.find((l) => l.id === id);

const randInt = (lo, hi, rng) => lo + Math.floor(rng() * (hi - lo + 1));

/** Devuelve las notas MIDI que hay que cantar, dentro del rango {low, high}. */
export function buildNotes(level, range, rng = Math.random) {
  const { low, high } = range;

  if (level.random) {
    const notes = [];
    while (notes.length < level.random) {
      const n = randInt(low, high, rng);
      if (n !== notes.at(-1) || low === high) notes.push(n);
    }
    return notes;
  }

  const all = level.patterns.flat();
  const span = Math.max(...all);
  // Si el patrón es más ancho que el rango, se centra.
  const root = span >= high - low
    ? Math.round((low + high - span) / 2)
    : randInt(low, high - span, rng);

  const once = level.patterns.flat().map((step) => root + step);
  return Array.from({ length: level.reps ?? 1 }, () => once).flat();
}

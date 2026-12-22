// Niveles del camino. Cada patrón son semitonos sobre una nota base que se ajusta a tu rango.

export const LEVELS = [
  { id: 1, icon: '🌱', name: 'Primera nota', desc: 'Sostén una nota sin moverte.', patterns: [[0], [0], [0], [0], [0]], tolerance: 50, hold: 1.5 },
  { id: 2, icon: '🎯', name: 'Puntería', desc: 'Notas sueltas en distintos lugares de tu voz.', patterns: [[0], [4], [2], [7], [5], [9]], tolerance: 45, hold: 1.5 },
  { id: 3, icon: '🪜', name: 'Tres peldaños', desc: 'Do, Re, Mi: subir y bajar paso a paso.', patterns: [[0, 2, 4, 2, 0]], reps: 2, tolerance: 45, hold: 1.2 },
  { id: 4, icon: '⛰️', name: 'Cinco notas', desc: 'La escala de calentamiento clásica.', patterns: [[0, 2, 4, 5, 7, 5, 4, 2, 0]], tolerance: 40, hold: 1.1 },
  { id: 5, icon: '🦘', name: 'Saltos cortos', desc: 'Terceras: saltar sin pasar por la nota del medio.', patterns: [[0, 4], [2, 5], [4, 7], [7, 4], [4, 0]], tolerance: 40, hold: 1.2 },
  { id: 6, icon: '🔺', name: 'Arpegio', desc: 'Do, Mi, Sol, Do agudo y de vuelta.', patterns: [[0, 4, 7, 12, 7, 4, 0]], reps: 2, tolerance: 35, hold: 1.2 },
  { id: 7, icon: '🌈', name: 'Escala mayor', desc: 'La octava completa.', patterns: [[0, 2, 4, 5, 7, 9, 11, 12]], tolerance: 35, hold: 1 },
  { id: 8, icon: '🌙', name: 'Color menor', desc: 'Escala menor: medios tonos más finos.', patterns: [[0, 2, 3, 5, 7, 8, 10, 12]], tolerance: 30, hold: 1 },
  { id: 9, icon: '🔬', name: 'Medio tono', desc: 'Cromáticos: distancias muy pequeñas.', patterns: [[0, 1, 2, 3, 4, 3, 2, 1, 0]], tolerance: 30, hold: 1 },
  { id: 10, icon: '🚀', name: 'Grandes saltos', desc: 'Quintas y octavas.', patterns: [[0, 7], [0, 12], [12, 0], [2, 9], [7, 0]], tolerance: 25, hold: 1.2 },
  { id: 11, icon: '🎲', name: 'Sorpresa', desc: 'Notas al azar en todo tu rango.', random: 10, tolerance: 25, hold: 1.2 },
  { id: 12, icon: '👑', name: 'Maestría', desc: 'Al azar, sostenidas y con margen mínimo.', random: 12, tolerance: 15, hold: 2 },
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

// Estado del jugador: XP, estrellas, racha, logros y estadísticas por nota.
// Funciones puras sobre un objeto serializable; la app lo guarda en localStorage.

import { LEVELS, getLevel } from './levels.js';
import { starsFor } from './scoring.js';
import { recordIntervals } from './intervals.js';
import { SECONDS, PHRASE_SECONDS, MARGINS, TEMPOS } from './hold.js';

export const DAILY_GOAL = 20; // notas cantadas por día
const MAX_HISTORY = 500;
const RECENT = 20; // puntajes recientes guardados por nota

export const freshState = () => ({
  version: 1,
  range: null, // {low, high} en MIDI
  anyOctave: true,
  seconds: 5, // cuánto hay que sostener cada nota
  phraseSeconds: 3, // lo mismo, dentro de una frase de Control de voz
  margin: 'exigente',
  tempo: 'normal', // velocidad de las frases
  xp: 0,
  stars: {}, // nivel -> 0..3
  notes: {}, // midi -> {count, total, bias, best, first:[], recent:[]}
  history: [], // {at, day, level, score, sung}
  intervals: {}, // semitonos del salto -> puntajes recientes
  custom: { steps: [2, 4, 5, 7], back: false }, // tu ejercicio armado
  achievements: {}, // id -> fecha
  daily: null, // último día en que se ganó el reto
});

export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const prevDay = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
};

/** Sesiones terminadas (sin las que se dejaron a la mitad). */
export const fullSessions = (state) => state.history.filter((h) => !h.partial);

/** Días seguidos practicando. La racha sigue viva si practicaste hoy o ayer. */
export function streak(state, today = dayKey()) {
  const days = new Set(state.history.map((h) => h.day));
  let day = days.has(today) ? today : prevDay(today);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = prevDay(day);
  }
  return n;
}

export const sungToday = (state, today = dayKey()) =>
  state.history.filter((h) => h.day === today).reduce((sum, h) => sum + h.sung, 0);

/** Notas cantadas en cada uno de los últimos días, del más antiguo a hoy. */
export function activity(state, days = 14, today = dayKey()) {
  const out = [];
  for (let day = today; out.length < days; day = prevDay(day)) out.unshift({ day, sung: sungToday(state, day) });
  return out;
}

/** Rango del jugador: cada uno cuesta un poco más que el anterior. */
export function rankFor(xp) {
  const titles = ['Susurro', 'Tarareo', 'Corista', 'Voz firme', 'Solista', 'Afinado', 'Virtuoso', 'Oído de oro', 'Leyenda'];
  let level = 1, floor = 0, need = 100;
  while (xp >= floor + need) {
    floor += need;
    level++;
    need += 60;
  }
  return { level, title: titles[Math.min(level - 1, titles.length - 1)], into: xp - floor, need };
}

export const isUnlocked = (state, id) => Boolean(getLevel(id).first) || (state.stars[id - 1] ?? 0) >= 1;

export const ACHIEVEMENTS = [
  { id: 'first', icon: '🎤', name: 'Primer canto', desc: 'Completa una sesión.', test: (s) => fullSessions(s).length >= 1 },
  { id: 'perfect', icon: '💎', name: 'Diana', desc: 'Saca 95 o más en una nota.', test: (s, x) => x.results.some((r) => r.score >= 95) },
  { id: 'three', icon: '⭐', name: 'Tres estrellas', desc: 'Domina un nivel.', test: (s) => Object.values(s.stars).includes(3) },
  { id: 'streak3', icon: '🔥', name: 'En llamas', desc: '3 días seguidos.', test: (s, x) => streak(s, x.today) >= 3 },
  { id: 'streak7', icon: '📅', name: 'Semana completa', desc: '7 días seguidos.', test: (s, x) => streak(s, x.today) >= 7 },
  { id: 'n100', icon: '💯', name: 'Cien notas', desc: 'Canta 100 notas.', test: (s) => s.history.reduce((a, h) => a + h.sung, 0) >= 100 },
  { id: 'explorer', icon: '🧭', name: 'Explorador', desc: 'Canta 12 notas distintas.', test: (s) => Object.keys(s.notes).length >= 12 },
  { id: 'half', icon: '🏔️', name: 'Media cumbre', desc: 'Supera el nivel 6.', test: (s) => (s.stars[6] ?? 0) >= 1 },
  { id: 'master', icon: '👑', name: 'Maestría', desc: 'Supera el último nivel.', test: (s) => (s.stars[12] ?? 0) >= 1 },
  { id: 'control', icon: '🎛️', name: 'Control total', desc: 'Supera Salto y ajuste.', test: (s) => (s.stars[18] ?? 0) >= 1 },
];

/**
 * Registra una sesión terminada y devuelve lo ganado.
 * @param {object} state se modifica
 * @param {number} levelId 0 para la práctica de refuerzo
 * @param {{midi:number, voiced:boolean, score:number, bias:number}[]} results
 * assisted: se usó la nota guía; es práctica y no cambia estrellas ni estadísticas por nota.
 * partial: se salió a la mitad; cuentan las notas y la racha, no las estrellas ni el gráfico.
 */
export function recordSession(state, levelId, results, now = new Date(), { partial = false, assisted = false } = {}) {
  const sung = results.filter((r) => r.voiced);
  if (!sung.length) return { score: 0, stars: 0, xp: 0, unlocked: null, achievements: [], records: [] };

  // Las notas sin voz bajan el puntaje del nivel, pero no cuentan como "nota difícil".
  const score = Math.round(results.reduce((a, r) => a + r.score, 0) / results.length);
  const today = dayKey(now);

  partial ||= assisted;

  // Récord de aguante: superar por 0,2 s o más tu mejor marca en una nota ya cantada.
  const records = new Map();
  for (const r of assisted ? [] : sung) {
    const old = state.notes[r.midi]?.best;
    if (old > 0 && r.held >= old + 0.2 && r.held > (records.get(r.midi) ?? 0)) records.set(r.midi, r.held);
  }
  for (const r of assisted ? [] : sung) {
    const n = (state.notes[r.midi] ??= { count: 0, total: 0, bias: 0, best: 0, first: [], recent: [] });
    n.count++;
    n.total += r.score;
    n.bias += r.bias;
    n.best = Math.max(n.best, r.held ?? 0);
    if (n.first.length < 5) n.first.push(r.score);
    n.recent = [...n.recent, r.score].slice(-RECENT);
  }

  if (!assisted) recordIntervals(state.intervals, results);

  const stars = levelId && !partial ? starsFor(score) : 0;
  const before = state.stars[levelId] ?? 0;
  const newStars = Math.max(0, stars - before);
  const xp = sung.reduce((a, r) => a + Math.round(r.score / 10), 0) + newStars * 20;
  state.xp += xp;

  let unlocked = null;
  if (newStars) {
    state.stars[levelId] = stars;
    const next = getLevel(levelId + 1);
    if (before === 0 && next && !next.first) unlocked = next.id;
  }

  state.history = [...state.history, { at: now.getTime(), day: today, level: levelId, score, sung: sung.length, ...(partial && { partial }) }]
    .slice(-MAX_HISTORY);

  const achievements = ACHIEVEMENTS.filter((a) => !state.achievements[a.id] && a.test(state, { results, today }));
  for (const a of achievements) state.achievements[a.id] = today;

  return { score, stars, xp, unlocked, achievements, records: [...records].map(([midi, held]) => ({ midi, held })) };
}

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/** Resumen por nota, de grave a agudo. */
export function noteStats(state) {
  return Object.entries(state.notes)
    .map(([midi, n]) => {
      const last = n.recent.slice(-5);
      return {
        midi: Number(midi),
        count: n.count,
        best: n.best,
        score: Math.round(avg(n.recent)),
        bias: Math.round(n.bias / n.count),
        // Mejora: últimos 5 intentos contra los primeros 5 (con al menos 10 para que no se solapen).
        change: n.count >= 10 ? Math.round(avg(last) - avg(n.first)) : null,
      };
    })
    .sort((a, b) => a.midi - b.midi);
}

/** Las notas que más cuestan (con al menos 2 intentos) y que siguen dentro de tu rango. */
export const hardestNotes = (state, n = 3) =>
  noteStats(state).filter((s) => s.count >= 2 && (!state.range || (s.midi >= state.range.low && s.midi <= state.range.high))).sort((a, b) => a.score - b.score).slice(0, n);

/** Lee un respaldo y descarta todo lo que no tenga la forma esperada. */
export function sanitize(raw) {
  const s = freshState();
  if (!raw || typeof raw !== 'object') return s;
  const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
  const nums = (a) => (Array.isArray(a) ? a.filter(Number.isFinite) : []);

  // Solo notas que una persona puede cantar; con datos raros se vuelve a medir.
  const low = Math.round(raw.range?.low), high = Math.round(raw.range?.high);
  if (low >= 28 && high <= 100 && high > low) s.range = { low, high };
  s.anyOctave = raw.anyOctave !== false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.daily)) s.daily = raw.daily;
  if (SECONDS.includes(raw.seconds)) s.seconds = raw.seconds;
  if (PHRASE_SECONDS.includes(raw.phraseSeconds)) s.phraseSeconds = raw.phraseSeconds;
  if (Object.hasOwn(TEMPOS, raw.tempo)) s.tempo = raw.tempo;
  if (Object.hasOwn(MARGINS, raw.margin)) s.margin = raw.margin;
  s.xp = Math.max(0, num(raw.xp));
  for (const l of LEVELS) {
    const v = raw.stars?.[l.id];
    if ([1, 2, 3].includes(v)) s.stars[l.id] = v;
  }
  const steps = [...new Set(nums(raw.custom?.steps))].filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
  if (steps.length) s.custom = { steps, back: raw.custom.back === true };
  for (const [steps, list] of Object.entries(raw.intervals ?? {})) {
    const scores = nums(list).slice(-RECENT);
    if (/^-?([1-9]|[1-3]\d)$/.test(steps) && scores.length) s.intervals[steps] = scores;
  }
  for (const [midi, n] of Object.entries(raw.notes ?? {})) {
    const recent = nums(n?.recent);
    if (!Number.isInteger(Number(midi)) || midi < 0 || midi > 127 || !recent.length) continue;
    s.notes[midi] = {
      count: Math.max(recent.length, num(n.count)),
      total: num(n.total),
      bias: num(n.bias),
      best: num(n.best),
      first: nums(n.first).slice(0, 5),
      recent: recent.slice(-RECENT),
    };
  }
  s.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && /^\d{4}-\d{2}-\d{2}$/.test(h.day) && Number.isFinite(h.score))
    .map((h) => ({ at: num(h.at), day: h.day, level: num(h.level), score: h.score, sung: num(h.sung), ...(h.partial === true && { partial: true }) }))
    .slice(-MAX_HISTORY);
  for (const a of ACHIEVEMENTS) {
    const d = raw.achievements?.[a.id];
    if (typeof d === 'string') s.achievements[a.id] = d;
  }
  return s;
}

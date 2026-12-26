import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHold, toleranceFor } from '../js/hold.js';
import { brightness, cleanliness } from '../js/timbre.js';
import { dailyLevel, claimDaily } from '../js/daily.js';
import { intervalStats, intervalName } from '../js/intervals.js';
import { vibrato } from '../js/vibrato.js';
import { tipsFor, restTip, addPractice, REST_AFTER } from '../js/coach.js';
import { detectPitch } from '../js/pitch.js';
import { centsOff, midiToFreq, noteName } from '../js/music.js';
import { scoreNote, starsFor, failedNotes } from '../js/scoring.js';
import { LEVELS, buildNotes, buildPhrases, getLevel, builtLevel } from '../js/levels.js';
import {
  freshState, recordSession, activity, streak, isUnlocked, noteStats, hardestNotes, sanitize, rankFor,
} from '../js/progress.js';

const tone = (freq, rate = 48000, harmonics = [1]) => Float32Array.from({ length: 2048 }, (_, i) =>
  harmonics.reduce((s, a, k) => s + a * 0.3 * Math.sin((2 * Math.PI * freq * (k + 1) * i) / rate), 0));

test('detecta el tono dentro de 5 cents, de grave a agudo', () => {
  for (const rate of [44100, 48000]) {
    for (const f of [82.4, 130.8, 220, 440, 880]) {
      const p = detectPitch(tone(f, rate), rate);
      assert.ok(p, `${f} Hz`);
      assert.ok(Math.abs(1200 * Math.log2(p.freq / f)) < 5, `${f} -> ${p.freq}`);
    }
  }
});

test('no confunde la octava cuando los armónicos son fuertes', () => {
  const p = detectPitch(tone(196, 48000, [0.5, 1, 0.7]), 48000);
  assert.ok(Math.abs(p.freq - 196) < 1, String(p.freq));
});

test('detecta una voz suave', () => {
  const soft = tone(220).map((v) => v / 30); // volumen cercano a 0,007
  assert.ok(Math.abs(detectPitch(soft, 48000).freq - 220) < 1);
});

test('silencio y ruido no cuentan como nota', () => {
  assert.equal(detectPitch(new Float32Array(2048), 48000), null);
  let seed = 1;
  const noise = Float32Array.from({ length: 2048 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5));
  assert.equal(detectPitch(noise, 48000), null);
});

test('nombres y cents', () => {
  assert.equal(noteName(60), 'Do4');
  assert.equal(noteName(69), 'La4');
  assert.ok(Math.abs(centsOff(midiToFreq(57), 69)) < 0.01);
  assert.ok(Math.abs(centsOff(midiToFreq(57), 69, false) + 1200) < 0.01);
});

test('puntaje: afinado alto, desafinado bajo, sin voz cero', () => {
  assert.equal(scoreNote(Array(40).fill(3), 30).score, 100);
  assert.equal(scoreNote(Array(40).fill(150), 30).score, 0);
  assert.equal(scoreNote(Array(40).fill(-40), 30).bias, -40);
  assert.equal(scoreNote([], 30).voiced, false);
  assert.deepEqual([59, 60, 75, 88].map(starsFor), [0, 1, 2, 3]);
});

test('las notas de cada nivel caben en un rango de al menos una octava', () => {
  const range = { low: 48, high: 62 };
  for (const level of LEVELS) {
    for (let i = 0; i < 50; i++) {
      const notes = buildNotes(level, range);
      assert.ok(notes.length >= 5);
      assert.ok(notes.every((n) => n >= range.low && n <= range.high), `nivel ${level.id}: ${notes}`);
    }
  }
});

const result = (midi, score) => ({ midi, score, voiced: true, bias: 0 });
const day = (d) => new Date(2026, 2, d, 12);

test('pasar un nivel da estrellas, XP y desbloquea el siguiente', () => {
  const s = freshState();
  assert.equal(isUnlocked(s, 2), false);
  const out = recordSession(s, 1, [result(60, 80), result(60, 80)], day(1));
  assert.equal(out.stars, 2);
  assert.equal(out.unlocked, 2);
  assert.equal(out.xp, 16 + 40);
  assert.equal(isUnlocked(s, 2), true);
  // Repetir peor no quita estrellas.
  recordSession(s, 1, [result(60, 10)], day(1));
  assert.equal(s.stars[1], 2);
});

test('Control de voz está abierto y no desbloquea entre secciones', () => {
  const s = freshState();
  assert.equal(isUnlocked(s, 13), true);
  assert.equal(isUnlocked(s, 14), false);
  assert.equal(recordSession(s, 13, [result(60, 90)], day(1)).unlocked, 14);
  assert.equal(recordSession(s, 12, [result(60, 90)], day(1)).unlocked, null);
});

test('el eco agrupa en frases que comparten la base', () => {
  const phrases = buildPhrases(getLevel(13), { low: 48, high: 64 }, () => 0);
  assert.deepEqual(phrases, [[48, 50], [48, 52], [48, 53], [48, 55]]);
  assert.ok(buildPhrases(getLevel(1), { low: 48, high: 64 }).every((p) => p.length === 1));
});

test('una sesión sin voz no registra nada', () => {
  const s = freshState();
  recordSession(s, 1, [{ midi: 60, score: 0, voiced: false, bias: 0 }]);
  assert.deepEqual(s, freshState());
});

test('racha de días seguidos', () => {
  const s = freshState();
  for (const d of [1, 2, 3]) recordSession(s, 1, [result(60, 70)], day(d));
  assert.equal(streak(s, '2026-03-03'), 3);
  assert.equal(streak(s, '2026-03-04'), 3);
  assert.equal(streak(s, '2026-03-05'), 0);
});

test('notas difíciles y mejora por nota', () => {
  const s = freshState();
  for (let i = 0; i < 5; i++) recordSession(s, 0, [result(60, 40), result(64, 95)], day(1));
  for (let i = 0; i < 5; i++) recordSession(s, 0, [result(60, 70)], day(2));
  assert.equal(hardestNotes(s)[0].midi, 60);
  assert.equal(noteStats(s).find((n) => n.midi === 60).change, 30);
  assert.equal(noteStats(s).find((n) => n.midi === 64).change, null);
});

test('el respaldo sobrevive ida y vuelta y descarta basura', () => {
  const s = freshState();
  s.range = { low: 48, high: 64 };
  recordSession(s, 1, [result(60, 90)], day(1));
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  const bad = sanitize({ xp: 'x', notes: { a: {}, 60: null }, history: [null, { day: 1 }], stars: { 1: 9 } });
  assert.deepEqual(bad, freshState());
});

test('los rangos suben con la XP', () => {
  assert.equal(rankFor(0).level, 1);
  assert.equal(rankFor(100).level, 2);
});

const feed = (hold, cents, seconds) => {
  let out;
  for (let i = 0; i < Math.round(seconds * 50); i++) out = hold.update(typeof cents === 'function' ? cents(i / 50) : cents, 0.02);
  return out;
};

test('solo completa la nota tras el tiempo seguido afinado', () => {
  const h = createHold({ target: 5, tolerance: 25 });
  assert.equal(feed(h, 0, 4.8).done, false);
  assert.equal(feed(h, 0, 0.3).done, true);
});

test('salirse del margen o callarse reinicia la cuenta', () => {
  for (const bad of [80, null]) {
    const h = createHold({ target: 5, tolerance: 25 });
    feed(h, 0, 3);
    const out = feed(h, bad, 1);
    assert.equal(out.held, 0);
    assert.ok(out.best > 2.9);
    assert.equal(feed(h, 0, 3).done, false);
  }
});

test('un desliz corto y el vibrato no reinician', () => {
  const h = createHold({ target: 5, tolerance: 25 });
  feed(h, 0, 3);
  feed(h, null, 0.2);
  assert.equal(feed(h, 0, 2.1).done, true);
  const v = createHold({ target: 5, tolerance: 25 });
  assert.equal(feed(v, (t) => 40 * Math.sin(2 * Math.PI * 5.5 * t), 5.2).done, true);
});

test('la exigencia cambia el margen', () => {
  assert.ok(toleranceFor(30, 'experto') < toleranceFor(30, 'exigente'));
  assert.ok(toleranceFor(30, 'suave') > toleranceFor(30, 'exigente'));
});

test('un respaldo con rangos o notas imposibles no rompe los ejercicios', () => {
  assert.deepEqual(sanitize({ range: { low: 48.4, high: 63.6 } }).range, { low: 48, high: 64 });
  assert.equal(sanitize({ range: { low: -900, high: 5000 } }).range, null);
  assert.equal(sanitize({ range: { low: 60, high: 60.2 } }).range, null);
  assert.deepEqual(sanitize({ notes: { 999: { recent: [50] } } }).notes, {});
});

test('salir a la mitad guarda las notas sin dar estrellas', () => {
  const s = freshState();
  recordSession(s, 1, [result(60, 100)], day(1), { partial: true });
  assert.equal(s.notes[60].count, 1);
  assert.deepEqual(s.stars, {});
  assert.equal(s.achievements.first, undefined);
  assert.equal(streak(s, '2026-03-01'), 1);
  assert.equal(sanitize(JSON.parse(JSON.stringify(s))).history[0].partial, true);
});

test('los consejos responden a lo medido', () => {
  const r = (midi, extra = {}) => ({ midi, voiced: true, score: 90, bias: 0, spread: 5, entry: 0.5, ...extra });
  assert.match(tipsFor([])[0], /No escuché/);
  assert.match(tipsFor([r(60), r(62)])[0], /Buen centro/);
  assert.match(tipsFor([r(60, { bias: 30 })])[0], /agudo/);
  assert.match(tipsFor([r(60, { spread: 40 })])[0], /se te mueve/);
  assert.match(tipsFor([r(60, { entry: 4 })])[0], /demoras/);
  assert.match(tipsFor([r(50), r(52), r(70, { score: 40 }), r(72, { score: 40 })])[0], /agudas/);
  assert.equal(tipsFor([r(60, { bias: -30, spread: 40, entry: 4 })]).length, 3);
});

test('actividad de los últimos días, cruzando de mes', () => {
  const s = freshState();
  recordSession(s, 1, [result(60, 70), result(60, 70)], new Date(2026, 1, 28, 12));
  const days = activity(s, 3, '2026-03-02');
  assert.deepEqual(days, [{ day: '2026-02-28', sung: 2 }, { day: '2026-03-01', sung: 0 }, { day: '2026-03-02', sung: 0 }]);
});

test('el brillo sube con la energía aguda y la limpieza con la periodicidad', () => {
  const spectrum = (high) => Float32Array.from({ length: 1024 }, (_, i) => {
    const hz = (i * 48000) / 2048;
    return hz < 2000 ? -30 : hz <= 4000 ? high : -100;
  });
  assert.ok(Math.abs(brightness(spectrum(-20), 48000) - brightness(spectrum(-40), 48000) - 20) < 0.01);
  assert.ok(cleanliness(0.99) > cleanliness(0.85));
  assert.ok(Number.isFinite(cleanliness(1)) && Number.isFinite(cleanliness(0)));
});

test('los niveles al azar no repiten la nota anterior ni se cuelgan', () => {
  for (const rng of [() => 0, () => 0.999999, Math.random]) {
    const notes = buildNotes(getLevel(11), { low: 50, high: 57 }, rng);
    assert.ok(notes.every((n, i) => n >= 50 && n <= 57 && n !== notes[i - 1]), String(notes));
  }
});

test('el repaso junta solo las notas falladas, sin repetir', () => {
  const r = (midi, score, held = 5, voiced = true) => ({ midi, score, held, voiced });
  assert.deepEqual(failedNotes([r(60, 90), r(62, 50), r(62, 40), r(64, 90, 2), r(65, 0, 0, false)], 5), [62, 64, 65]);
});

test('con nota guía no hay estrellas ni cambian las notas', () => {
  const s = freshState();
  const out = recordSession(s, 1, [result(60, 100)], day(1), { assisted: true });
  assert.equal(out.stars, 0);
  assert.deepEqual(s.notes, {});
  assert.equal(s.history[0].partial, true);
  assert.ok(s.xp > 0);
});

test('récord de aguante solo al superar la marca anterior', () => {
  const s = freshState();
  const r = (held) => ({ ...result(60, 80), held });
  assert.deepEqual(recordSession(s, 1, [r(3)], day(1)).records, []);
  assert.deepEqual(recordSession(s, 1, [r(3.1)], day(1)).records, []);
  assert.deepEqual(recordSession(s, 1, [r(5), r(4)], day(2)).records, [{ midi: 60, held: 5 }]);
});

test('sugiere descansar tras 10 minutos cantando', () => {
  assert.equal(restTip(REST_AFTER - 1), null);
  assert.match(restTip(REST_AFTER), /10 minutos/);
});

test('el reto es igual todo el día, cabe en el rango y premia una vez', () => {
  assert.deepEqual(dailyLevel('2026-12-25'), dailyLevel('2026-12-25'));
  assert.notDeepEqual(dailyLevel('2026-12-25').patterns, dailyLevel('2026-12-26').patterns);
  const phrases = buildPhrases(dailyLevel('2026-12-25'), { low: 50, high: 57 });
  assert.equal(phrases.length, 4);
  assert.ok(phrases.flat().every((n) => n >= 50 && n <= 57));
  const s = freshState();
  assert.equal(claimDaily(s, 40, '2026-12-25'), 0);
  assert.equal(claimDaily(s, 80, '2026-12-25'), 50);
  assert.equal(claimDaily(s, 90, '2026-12-25'), 0);
  assert.equal(sanitize(JSON.parse(JSON.stringify(s))).daily, '2026-12-25');
});

test('el refuerzo no pide notas fuera del rango actual', () => {
  const s = freshState();
  for (let i = 0; i < 2; i++) recordSession(s, 0, [result(40, 10), result(60, 50)], day(1));
  s.range = { low: 55, high: 67 };
  assert.deepEqual(hardestNotes(s).map((n) => n.midi), [60]);
});

test('un descanso reinicia la cuenta de práctica', () => {
  const p = { seconds: 0, last: 0 };
  addPractice(p, 300, 1_000_000);
  addPractice(p, 300, 1_060_000);
  assert.equal(p.seconds, 600);
  addPractice(p, 1, 1_060_000 + 6 * 60 * 1000);
  assert.equal(p.seconds, 1);
});

test('estadísticas de saltos, del más difícil al más fácil', () => {
  const s = freshState();
  const r = (interval, score) => ({ ...result(60, score), interval });
  for (let i = 0; i < 2; i++) recordSession(s, 13, [r(0, 90), r(4, 90), r(-1, 40)], day(1));
  assert.deepEqual(intervalStats(s.intervals), [{ steps: -1, score: 40 }, { steps: 4, score: 90 }]);
  assert.match(intervalName(-1), /⬇️ Medio tono/);
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))).intervals, s.intervals);
  assert.deepEqual(sanitize({ intervals: { x: [1], 0: [2], 4: 'a' } }).intervals, {});
});

test('el ejercicio armado respeta los saltos elegidos', () => {
  assert.deepEqual(builtLevel({ steps: [7, 2], back: true }).patterns, [[0, 2, 0], [0, 7, 0]]);
  assert.deepEqual(buildPhrases(builtLevel({ steps: [4], back: false }), { low: 48, high: 64 }, () => 0), [[48, 52]]);
  assert.deepEqual(sanitize({ custom: { steps: [3, 3, 99, 'x'], back: true } }).custom, { steps: [3], back: true });
  assert.deepEqual(sanitize({ custom: { steps: [] } }).custom, freshState().custom);
});

test('mide el vibrato y no lo inventa en notas rectas o que se deslizan', () => {
  const take = (fn) => Array.from({ length: 120 }, (_, i) => ({ time: i / 60, cents: 6000 + fn(i / 60) }));
  const v = vibrato(take((t) => 40 * Math.sin(2 * Math.PI * 5.5 * t)));
  assert.ok(Math.abs(v.rate - 5.5) < 0.3, String(v.rate));
  assert.ok(Math.abs(v.extent - 40) < 5, String(v.extent));
  assert.equal(vibrato(take(() => 0)), null);
  assert.equal(vibrato(take((t) => 60 * t)), null);
  assert.equal(vibrato(take(() => 0).slice(0, 20)), null);
});

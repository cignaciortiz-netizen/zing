import { openMic, closeMic, readPitch, readTimbre, playNote, stopNote, startGuide, stopGuide } from './audio.js';
import { centsOff, freqToMidi, noteName } from './music.js';
import { LEVELS, getLevel, buildPhrases, customLevel, builtLevel } from './levels.js';
import { scoreNote, holdScore, failedNotes } from './scoring.js';
import { createHold, toleranceFor, SECONDS, PHRASE_SECONDS, TEMPOS } from './hold.js';
import {
  freshState, sanitize, recordSession, rankFor, streak, sungToday, isUnlocked,
  noteStats, hardestNotes, fullSessions, activity, dayKey, ACHIEVEMENTS, DAILY_GOAL,
} from './progress.js';
import { intervalName, intervalStats } from './intervals.js';
import { vibrato } from './vibrato.js';
import { keepAwake } from './wake.js';
import { tipsFor, restTip, addPractice } from './coach.js';
import { WARMUP } from './warmup.js';
import { dailyLevel, claimDaily, DAILY_BONUS } from './daily.js';

const KEY = 'zing-state';
const VERSION = '8 (25 dic)';
const main = document.querySelector('main');
const announcer = document.getElementById('announcer');

/** Aviso para lectores de pantalla: solo cuando cambia el mensaje, no en cada cuadro. */
let lastSaid = '', saidAt = 0;
function say(text) {
  const now = performance.now();
  if (text === lastSaid || now - saidAt < 1200) return;
  lastSaid = text;
  saidAt = now;
  announcer.textContent = text;
}
const nav = document.querySelector('nav');
const hud = document.querySelector('header');

let state = load();
let track = 'camino'; // sección visible en Niveles
let showSettings = false;
let run = 0; // cada pantalla nueva invalida los bucles de audio de la anterior

function load() {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return freshState();
  }
}
let warned = false;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Modo privado o almacenamiento lleno: la app sigue, pero avisa una vez.
    if (!warned) alert('No pude guardar tu progreso en este navegador. Revisa que no esté en modo privado.');
    warned = true;
  }
}

/** Crea un elemento: el('button.btn', {onclick}, 'texto', hijo) */
function el(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== false && c !== undefined));
  return node;
}

const button = (label, onclick, cls = '') => el(`button.btn${cls}`, { type: 'button', onclick }, label);
const scoreColor = (score) => `hsl(${Math.round(score * 1.2)} 75% 55%)`;
const bar = (ratio) => el('div.bar', {}, el('i', { style: `width:${Math.min(100, ratio * 100)}%` }));
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

function renderHud() {
  const rank = rankFor(state.xp);
  hud.replaceChildren(
    el('div.brand', {}, 'Zing'),
    el('div.rank', {}, el('small', {}, `Nv ${rank.level} · ${rank.title} · ${state.xp} XP`), bar(rank.into / rank.need)),
    el('div.streak', { title: 'Días seguidos' }, `🔥 ${streak(state)}`),
  );
}

let onLeave = null; // qué guardar si se abandona la pantalla actual

function leave() {
  const hook = onLeave;
  onLeave = null;
  hook?.();
}
window.addEventListener('pagehide', leave);
window.addEventListener('popstate', () => {
  if (nav.hidden) levelsScreen();
});

const practice = { seconds: 0, last: 0 }; // canto continuo, para sugerir descanso
let interruptions = 0; // veces que la app pasó a segundo plano
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    interruptions++;
    stopNote();
  }
});

function show(tab, ...content) {
  run++;
  stopNote();
  leave();
  keepAwake(false);
  // Las pantallas sin menú agregan un paso al historial, para que "atrás" vuelva a Niveles.
  if (tab === null && !history.state?.zing) history.pushState({ zing: true }, '');
  else if (tab !== null && history.state?.zing) history.back();
  renderHud();
  nav.hidden = tab === null;
  for (const b of nav.children) {
    b.classList.toggle('on', b.dataset.tab === tab);
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  main.replaceChildren(...content.flat().filter(Boolean));
  window.scrollTo(0, 0);
}

async function ensureMic() {
  try {
    await openMic();
    return true;
  } catch (err) {
    alert(err.name === 'NotAllowedError'
      ? 'Zing necesita tu micrófono. Actívalo en los permisos del navegador y vuelve a intentar.'
      : `No pude abrir el micrófono (${err.name}). Usa Chrome, Safari o Firefox en una página https.`);
    return false;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(r));

/* ---------- Camino de niveles ---------- */

function levelsScreen() {
  closeMic();
  const today = sungToday(state);
  const hard = hardestNotes(state);
  // El primer nivel abierto que todavía no tiene estrellas.
  const next = state.range && LEVELS.find((l) => l.track === track && isUnlocked(state, l.id) && !state.stars[l.id]);
  show('levels',
    !state.range && el('div.card.cta', {},
      el('h2', {}, 'Antes de empezar'),
      el('p', {}, 'Midamos tu rango para que los ejercicios queden cómodos para tu voz. Son 10 segundos.'),
      button('Medir mi voz', calibrate, '.primary'),
    ),
    next && button(`▶️ Seguir: ${next.name}`, () => play(next.id), '.primary.wide'),
    el('div.card', {},
      el('div.row', {}, el('strong', {}, 'Meta de hoy'), el('span', {}, `${Math.min(today, DAILY_GOAL)}/${DAILY_GOAL} notas${today >= DAILY_GOAL ? ' ✅' : ''}`)),
      bar(today / DAILY_GOAL),
    ),
    el('div.two.actions', {},
      button('🫁 Calentar (1 min)', warmupScreen),
      button(state.daily === dayKey() ? '🗓️ Reto cumplido ✅' : `🗓️ Reto del día +${DAILY_BONUS} XP`, () => play(dailyLevel(dayKey()))),
    ),
    hard.length > 0 && button(`🎯 Refuerzo: ${hard.map((n) => noteName(n.midi)).join(', ')}`, () => play(0), '.wide'),
    difficulty(),
    el('div.tracks', {}, [['camino', '🗺️ Camino'], ['control', '🏓 Control de voz']].map(([id, label]) =>
      button(label, () => { track = id; levelsScreen(); }, track === id ? '.primary' : ''))),
    el('ol.path', {}, LEVELS.filter((l) => l.track === track).map((l, i) => {
      const open = isUnlocked(state, l.id);
      return el(`li${open ? '' : '.locked'}`, {},
        el('button.node', { type: 'button', disabled: !open, onclick: () => play(l.id), 'aria-label': `Nivel ${i + 1}: ${l.name}` }, open ? l.icon : '🔒'),
        el('div', {},
          el('strong', {}, `${i + 1}. ${l.name}`),
          el('p', {}, l.desc),
          el('span.stars', {}, starText(state.stars[l.id] ?? 0)),
        ),
      );
    })),
    track === 'control' && builder(),
  );
}

/* ---------- Arma tu ejercicio ---------- */

const STEPS = ['', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si', 'Do’'];

function builder() {
  const { custom } = state;
  const start = button('▶️ Practicar mi ejercicio', () => play(builtLevel(state.custom)), '.primary');
  const chips = STEPS.slice(1).map((name, i) => {
    const step = i + 1;
    const chip = el('button.chip', { type: 'button', 'aria-pressed': custom.steps.includes(step), onclick: () => {
      const on = !custom.steps.includes(step);
      custom.steps = on ? [...custom.steps, step] : custom.steps.filter((s) => s !== step);
      chip.setAttribute('aria-pressed', on);
      start.disabled = !custom.steps.length;
      save();
    } }, `Do-${name}`);
    return chip;
  });
  start.disabled = !custom.steps.length;
  return el('div.card', {},
    el('strong', {}, '🛠️ Arma tu ejercicio'),
    el('p', {}, 'Elige los saltos. “Do” es una nota base cómoda para tu voz.'),
    el('div.chips', {}, chips),
    el('label.row', {}, 'Volver a la base (Do-Mi-Do)',
      el('input', { type: 'checkbox', checked: custom.back, onchange: (e) => { custom.back = e.target.checked; save(); } })),
    start,
  );
}

/* ---------- Calentamiento ---------- */

async function warmupScreen() {
  const text = el('p.status', { role: 'status' });
  const count = el('div.bignote.huge');
  const progress = bar(0);
  show(null, el('div.row', {}, button('✕ Salir', levelsScreen)),
    el('div.card.center', {}, el('h2', {}, 'Calentamiento'), text, count, progress,
      el('p', {}, 'Si te mareas, respira normal y descansa.')));
  const mine = run;
  keepAwake(true);
  for (const [i, step] of WARMUP.entries()) {
    text.textContent = step.text;
    progress.firstChild.style.width = `${(i / WARMUP.length) * 100}%`;
    for (let left = step.seconds; left > 0; left--) {
      count.textContent = String(left);
      await sleep(1000);
      if (mine !== run) return;
    }
  }
  progress.firstChild.style.width = '100%';
  text.textContent = '✅ Listo. Ahora a cantar.';
  count.textContent = '🎤';
  keepAwake(false);
}

/* ---------- Ejercicio ---------- */

const secs = (s) => `${s.toFixed(1)} s`;

/** Selectores de duración y exigencia (se usan en Niveles). */
function difficulty() {
  const pick = (key, label, options) => el('label.row', {}, label,
    el('select', {
      onchange: (e) => {
        state[key] = key === 'margin' || key === 'tempo' ? e.target.value : Number(e.target.value);
        save();
      },
    }, options.map(([value, text]) => el('option', { value, selected: state[key] === value }, text))));
  const margins = { suave: 'Suave', exigente: 'Exigente', experto: 'Experto' };
  const summary = () => `⚙️ Exigencia: ${track === 'control' ? state.phraseSeconds : state.seconds} s por nota · ${margins[state.margin]}`;
  const title = el('summary', {}, summary());
  return el('details.card', { open: showSettings, ontoggle: (e) => (showSettings = e.target.open), onchange: () => (title.textContent = summary()) },
    title,
    track === 'control'
      ? pick('phraseSeconds', 'Sostener cada nota de la frase', PHRASE_SECONDS.map((s) => [s, `${s} segundos`]))
      : pick('seconds', 'Sostener cada nota', SECONDS.map((s) => [s, `${s} segundos`])),
    track === 'control' && pick('tempo', 'Velocidad de la frase', [['lenta', 'Lenta'], ['normal', 'Normal'], ['rapida', 'Rápida']]),
    pick('margin', 'Margen de afinación', [['suave', 'Suave'], ['exigente', 'Exigente'], ['experto', 'Experto']]),
    el('p', {}, 'Solo cuenta el tiempo seguido dentro de la zona verde. No avanzas hasta completarlo.'),
  );
}

function reinforcementLevel() {
  const notes = hardestNotes(state).map((n) => n.midi);
  return {
    id: 0, name: 'Refuerzo', tolerance: 35,
    notes: [...notes, ...notes, ...notes].slice(0, 9),
  };
}

/** Abre el micrófono y confirma que seguimos en la misma pantalla. */
let opening = false;
async function micForThisScreen() {
  if (opening) return false; // doble toque
  opening = true;
  const from = run;
  const ok = await ensureMic();
  opening = false;
  if (ok && from !== run) closeMic();
  return ok && from === run;
}

/** @param {number|object} what id de nivel, 0 para refuerzo, o un nivel armado al vuelo */
async function play(what) {
  if (!state.range) return calibrate();
  if (!(await micForThisScreen())) return;

  const level = typeof what === 'object' ? what : what ? getLevel(what) : reinforcementLevel();
  const phrases = buildPhrases(level, state.range);
  const notes = phrases.flat();
  const results = [];

  const target = level.echo ? state.phraseSeconds : state.seconds;
  const tolerance = toleranceFor(level.tolerance, state.margin);
  const title = el('h2', {}, level.name);
  const progress = bar(0);
  const big = el('div.bignote', {}, '…');
  const chips = el('div.phrase');
  const status = el('p.status', {}, 'Prepárate');
  const clock = el('div.clock');
  const canvas = el('canvas', { width: 600, height: 240, 'aria-label': 'Gráfico de tu afinación' });
  const holdBar = bar(0);
  const dots = el('div.dots', {}, notes.map((n) => el('span', { title: noteName(n) })));
  let skip = false, replay = false, paused = false;
  const pauseButton = button('⏸ Pausa', () => setPaused(!paused));
  function setPaused(value) {
    paused = value;
    pauseButton.textContent = paused ? '▶️ Seguir' : '⏸ Pausa';
    if (paused) stopNote();
  }

  // Nota guía continua. Si se usa una vez, la sesión cuenta como práctica.
  let guideOn = false, assisted = false, sounding = null;
  const guideButton = button('🎧 Nota guía: no', () => {
    guideOn = !guideOn;
    assisted ||= guideOn;
    guideButton.textContent = `🎧 Nota guía: ${guideOn ? 'sí' : 'no'}`;
    guideButton.setAttribute('aria-pressed', guideOn);
    guideNote.hidden = !guideOn;
    if (!guideOn) silence();
  });
  const guideNote = el('p', { hidden: true }, 'Usa audífonos: por el parlante, el micrófono la capta. Con guía no se suman estrellas ni cambian tus estadísticas.');
  const silence = () => {
    sounding = null;
    stopGuide();
  };

  show(null,
    el('div.row', {}, button('✕ Salir', levelsScreen), el('span', {}, `Margen ±${tolerance} cents`)),
    title, progress, big, chips, status, canvas, clock, holdBar, dots,
    el('div.row.controls', {}, button(level.echo ? '🔊 Repetir frase' : '🔊 Repetir nota', () => (replay = true)), pauseButton, button('Saltar ›', () => {
      setPaused(false);
      skip = true;
    })),
    el('div.row', {}, guideButton), guideNote,
  );
  const mine = run;
  keepAwake(true);
  onLeave = () => {
    if (!results.length) return;
    recordSession(state, level.id, results, new Date(), { partial: true, assisted });
    save();
  };

  const tick = (held, best) => {
    clock.textContent = `${secs(held)} de ${target} s · mejor ${secs(best)}`;
    holdBar.firstChild.style.width = `${Math.min(1, held / target) * 100}%`;
  };

  /** Marca en la frase la nota que suena o que toca cantar. */
  const mark = (j) => [...chips.children].forEach((c, k) => c.classList.toggle('on', k === j));

  /** Toca las notas seguidas. Devuelve false si se salió de la pantalla. */
  async function listenTo(phrase) {
    const single = phrase.length === 1;
    status.textContent = single ? '👂 Escucha…' : '👂 Escucha la frase completa…';
    for (let k = 0; k < phrase.length; k++) {
      if (paused) break;
      mark(k);
      big.textContent = noteName(phrase[k]);
      const length = single ? 2 : TEMPOS[state.tempo];
      playNote(phrase[k], length);
      await sleep(length * 1000 + (single ? 200 : 100)); // no medir mientras suena la referencia
      if (mine !== run) return false;
    }
    return true;
  }

  let i = 0;
  for (const phrase of phrases) for (let j = 0; j < phrase.length; j++, i++) {
    const midi = phrase[j];
    // Al pasar de una nota a otra dentro de la frase, el deslizamiento no se puntúa.
    const settle = j ? 0.8 : 0.25;
    const hold = createHold({ target, tolerance });
    const samples = [];
    const trace = [];
    let current = { held: 0, best: 0, done: false };
    skip = false;
    replay = j === 0; // cada frase se escucha antes de cantarla
    if (j === 0) chips.replaceChildren(...(phrase.length > 1 ? phrase.map((n) => el('span', {}, noteName(n))) : []));
    mark(j);
    progress.firstChild.style.width = `${(i / notes.length) * 100}%`;
    big.textContent = noteName(midi);
    big.style.color = '';
    draw(canvas, [], tolerance);
    tick(0, 0);

    let voiced = 0, last = performance.now();
    let seen = interruptions;
    let elapsed = 0, entry = null; // cuánto tardas en afinar por primera vez
    if (!replay) status.textContent = '🎤 Sigue con la próxima';
    while (!current.done && !skip) {
      if (paused) {
        status.textContent = '⏸ En pausa';
        silence();
        while (paused && mine === run) await frame();
        if (mine !== run) return;
        replay = !skip; // al seguir se escucha de nuevo y la cuenta parte de cero
        last = performance.now();
        continue;
      }
      if (replay) {
        replay = false;
        silence();
        hold.reset();
        tick(0, current.best);
        if (!(await listenTo(phrase))) return;
        if (paused) continue; // se volverá a escuchar al seguir
        mark(j);
        big.textContent = noteName(midi);
        status.textContent = phrase.length > 1 ? `🎤 Tu turno: parte en ${noteName(midi)}` : '🎤 ¡Canta y sostén!';
        say(`Tu turno: ${noteName(midi)}`);
        last = performance.now();
        continue;
      }
      await frame();
      if (mine !== run) return;
      if (seen !== interruptions) {
        // Volviste tras bloquear o cambiar de app: se escucha de nuevo y la cuenta parte de cero.
        seen = interruptions;
        silence();
        if (!(await micForThisScreen())) return levelsScreen();
        replay = true;
        continue;
      }
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (guideOn && sounding !== midi) {
        startGuide(midi);
        sounding = midi;
      }
      const p = readPitch();
      const cents = p ? centsOff(p.freq, midi, state.anyOctave) : null;
      if (p) {
        voiced += dt;
        addPractice(practice, dt, Date.now());
        // El ataque no se puntúa.
        if (voiced > settle) samples.push(cents);
      }
      current = hold.update(cents, dt);
      elapsed += dt;
      if (entry === null && current.inTune) entry = elapsed;
      trace.push(current.smooth);
      if (p) {
        const off = `${Math.abs(Math.round(current.smooth))} cents`;
        status.textContent = current.inTune ? '✨ ¡Ahí! No lo sueltes' : current.smooth > 0 ? `⬇️ Baja ${off}` : `⬆️ Sube ${off}`;
      } else if (voiced) {
        status.textContent = '😮‍💨 Respira y vuelve a la nota';
      }
      if (p) say(current.inTune ? 'Afinado' : current.smooth > 0 ? 'Baja' : 'Sube');
      draw(canvas, trace, tolerance);
      tick(current.held, current.best);
    }

    silence();
    const s = scoreNote(samples, tolerance);
    const r = { midi, interval: j ? midi - phrase[j - 1] : 0, ...s, trace, tolerance, entry, held: current.best, score: current.done ? s.score : holdScore(s.score, current.best, target) };
    results.push(r);
    dots.children[i].style.background = r.voiced ? scoreColor(r.score) : '#555';
    big.style.color = r.voiced ? scoreColor(r.score) : '';
    status.textContent = current.done ? `✅ ¡Sostenida! ${r.score} puntos` : r.voiced ? `${r.score} puntos` : 'Nota saltada';
    saidAt = 0;
    say(status.textContent);
    await sleep(j < phrase.length - 1 ? 250 : 900);
    if (mine !== run) return;
  }

  onLeave = null;
  const summary = recordSession(state, level.id, results, new Date(), { assisted });
  if (level.daily && !assisted) summary.bonus = claimDaily(state, summary.score, dayKey());
  save();
  resultScreen(level, results, summary, target, assisted);
}

/** Dibuja la traza de la voz; la franja verde es la zona afinada. */
function draw(canvas, trace, tolerance) {
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const span = 150; // cents visibles hacia arriba y abajo
  const y = (c) => h / 2 - (Math.max(-span, Math.min(span, c)) / span) * (h / 2 - 8);

  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(62, 214, 140, .18)';
  g.fillRect(0, y(tolerance), w, y(-tolerance) - y(tolerance));
  g.strokeStyle = 'rgba(62, 214, 140, .8)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, h / 2);
  g.lineTo(w, h / 2);
  g.stroke();

  const visible = trace.slice(-150);
  g.lineWidth = 5;
  g.lineCap = 'round';
  for (let i = 1; i < visible.length; i++) {
    const a = visible[i - 1], b = visible[i];
    if (a === null || b === null) continue;
    g.strokeStyle = Math.abs(b) <= tolerance ? '#3ed68c' : '#ffb454';
    g.beginPath();
    g.moveTo(((i - 1) / 150) * w, y(a));
    g.lineTo((i / 150) * w, y(b));
    g.stroke();
  }
}

/** Fila del resultado; al tocarla muestra cómo se movió tu voz en esa nota. */
function noteRow(r) {
  const canvas = el('canvas', { width: 600, height: 240, 'aria-label': `Curva de ${noteName(r.midi)}` });
  return el('details.result', {
    ontoggle: (e) => {
      // Toda la nota comprimida al ancho del gráfico (que muestra 150 puntos).
      const step = Math.max(1, r.trace.length / 150);
      if (e.target.open) draw(canvas, Array.from({ length: Math.min(150, r.trace.length) }, (_, i) => r.trace[Math.floor(i * step)]), r.tolerance);
    },
  },
  el('summary.row', {},
    el('strong', {}, noteName(r.midi)),
    el('span', {}, r.voiced ? `${r.bias > 0 ? '+' : ''}${r.bias} cents` : 'sin voz'),
    el('span', { title: 'Tiempo sostenido' }, `⏱ ${secs(r.held)}`),
    el('span', { title: 'Lo que tardaste en afinar' }, r.entry === null ? '🎯 —' : `🎯 ${secs(r.entry)}`),
    el('span', { style: `color:${scoreColor(r.score)}` }, String(r.score)),
  ), canvas);
}

function resultScreen(level, results, summary, target, assisted) {
  closeMic();
  const failed = failedNotes(results, target);
  const after = level.id > 0 && getLevel(level.id + 1);
  const next = after && !after.first && isUnlocked(state, after.id) ? after : null;
  const rest = restTip(practice.seconds);
  if (rest) practice.seconds = 0;
  show(null,
    el('div.card.center', {},
      el('h2', {}, level.name),
      !assisted && level.id > 0 && el('div.bigstars', {}, starText(summary.stars)),
      el('div.bignote', { style: `color:${scoreColor(summary.score)}` }, String(summary.score)),
      el('p', {}, `+${summary.xp} XP`),
      summary.bonus > 0 && el('p.unlock', {}, `🗓️ Reto del día cumplido: +${summary.bonus} XP`),
      rest && el('p.unlock', {}, rest),
      tipsFor(results).map((tip) => el('p', {}, `💡 ${tip}`)),
      summary.records.map((r) => el('p.unlock', {}, `🏅 Récord de aguante en ${noteName(r.midi)}: ${secs(r.held)}`)),
      summary.unlocked && el('p.unlock', {}, `🔓 Desbloqueaste: ${getLevel(summary.unlocked).name}`),
      summary.achievements.map((a) => el('p.unlock', {}, `${a.icon} Logro: ${a.name}`)),
      assisted && el('p', {}, '🎧 Con nota guía es práctica: no suma estrellas ni cambia tus estadísticas.'),
      !assisted && level.id > 0 && summary.stars === 0 && el('p', {}, 'Necesitas 60 puntos para pasar. ¡Otra vez!'),
    ),
    el('div.card', {}, el('p', {}, '⏱ tiempo sostenido · 🎯 lo que tardaste en afinar. Toca una nota para ver su curva.'), results.map(noteRow)),
    failed.length > 0 && button(`🔁 Repasar solo lo que falló (${failed.map(noteName).join(', ')})`,
      () => play(customLevel('Repaso', failed))),
    next && button(`Siguiente nivel ▶️ ${next.name}`, () => play(next.id), '.primary.wide'),
    el('div.row', {}, button('Repetir', () => play(level.id || level)), button('Continuar', levelsScreen, next ? '' : '.primary')),
  );
}

/* ---------- Calibración del rango ---------- */

async function calibrate() {
  const status = el('p.status', { role: 'status' }, 'Vamos a medir tu nota más grave y la más aguda que cantes cómodo, sin forzar.');
  const big = el('div.bignote', {}, '🎙️');
  const progress = bar(0);
  const go = button('Empezar', start, '.primary');
  show(null, el('div.row', {}, button('✕ Salir', levelsScreen)), el('div.card.center', {}, el('h2', {}, 'Tu rango vocal'), status, big, progress, go),
    el('div.card', {}, el('p', {}, '¿Prefieres no medirlo? Elige uno aproximado:'),
      el('div.row', {},
        button('Grave', () => setRange(43, 60)),
        button('Media', () => setRange(50, 67)),
        button('Aguda', () => setRange(57, 74)),
      )));
  const mine = run;

  async function capture(message) {
    status.textContent = message;
    const heard = [];
    let voiced = 0, waited = 0, last = performance.now();
    while (voiced < 2.5) {
      await frame();
      if (mine !== run) return null;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = readPitch();
      if (p) {
        voiced += dt;
        waited = 0;
        const midi = freqToMidi(p.freq);
        // El arranque suele llegar desafinado: no se usa para medir.
        if (voiced > 0.4) heard.push(midi);
        big.textContent = noteName(midi);
        status.textContent = message;
      } else if ((waited += dt) > 4) {
        status.textContent = 'No te escucho: acércate al micrófono y canta un “aaa” seguido.';
      }
      progress.firstChild.style.width = `${Math.min(1, voiced / 2.5) * 100}%`;
    }
    heard.sort((a, b) => a - b);
    return Math.round(heard[heard.length >> 1]);
  }

  async function start() {
    if (!(await micForThisScreen())) return;
    keepAwake(true);
    go.hidden = true;
    const low = await capture('Canta tu nota más GRAVE cómoda: “aaa”');
    if (low === null) return;
    status.textContent = `Grave: ${noteName(low)} ✅ Respira…`;
    await sleep(1500);
    if (mine !== run) return;
    const high = await capture('Ahora tu nota más AGUDA cómoda: “aaa”');
    if (high === null) return;
    confirmRange(Math.min(low, high), Math.max(low, high));
  }

  function confirmRange(low, high) {
    keepAwake(false);
    closeMic();
    progress.firstChild.style.width = '100%';
    big.textContent = `${noteName(low)} – ${noteName(high)}`;
    status.textContent = high - low < 5
      ? 'Las dos notas salieron muy parecidas. Conviene medir de nuevo, bajando y subiendo más.'
      : `Tu voz cómoda abarca ${high - low} semitonos.`;
    go.textContent = 'Medir de nuevo';
    go.className = 'btn';
    go.hidden = false;
    const use = button('Usar este rango', () => setRange(low, high), '.primary');
    go.onclick = calibrate;
    go.before(use);
  }
}

function setRange(low, high) {
  // Mínimo una quinta, para que haya notas distintas que practicar.
  const missing = Math.max(0, 7 - (high - low));
  state.range = { low: low - Math.floor(missing / 2), high: high + Math.ceil(missing / 2) };
  save();
  levelsScreen();
}

/* ---------- Afinador libre ---------- */

async function tunerScreen() {
  const big = el('div.bignote.huge', {}, '—');
  const status = el('p.status', {}, 'Canta cualquier nota');
  const vibratoText = el('p', {}, 'Sostén una nota para ver tu vibrato.');
  const canvas = el('canvas', { width: 600, height: 240 });
  const start = button('Activar micrófono', listen, '.primary');
  const takes = [null, null]; // [base, intento]
  let capture = null;
  const timbreText = el('p', { role: 'status' }, 'Canta una “a” normal y graba la base. Luego repite la misma nota, al mismo volumen y distancia, probando más brillo (twang).');
  const record = (slot) => {
    capture = { slot, samples: [] };
    timbreText.textContent = '🎤 Grabando 3 segundos de voz… sostén la “a”.';
  };
  const takeButtons = [button('1. Grabar base', () => record(0)), button('2. Grabar intento', () => record(1))];
  const timbre = el('div.card', { hidden: true },
    el('strong', {}, 'Timbre (experimental)'),
    timbreText,
    el('div.row', {}, takeButtons),
    el('p', {}, 'Es una aproximación para compararte contigo. No mide tus cuerdas vocales, y el volumen o el celular cambian el resultado.'),
  );

  const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  const signed = (v) => {
    const r = Math.round(v * 10) / 10 || 0; // sin "-0.0"
    return `${r >= 0 ? '+' : ''}${r.toFixed(1)} dB`;
  };
  function finishTake({ slot, samples }) {
    takes[slot] = { brightness: median(samples.map((s) => s.brightness)), cleanliness: median(samples.map((s) => s.cleanliness)) };
    const [base, attempt] = takes;
    if (!base || !attempt) {
      timbreText.textContent = slot === 0 ? '✅ Base lista. Ahora graba el intento.' : '✅ Intento listo. Falta la base.';
      return;
    }
    const bright = attempt.brightness - base.brightness;
    const clean = attempt.cleanliness - base.cleanliness;
    const say = (v, up, down) => (Math.abs(v) < 2 ? 'casi igual' : v > 0 ? up : down);
    timbreText.textContent = `Frente a la base, brillo: ${say(bright, 'más brillante', 'más oscuro')} (${signed(bright)}). `
      + `Sonido: ${say(clean, 'más limpio', 'con más aire o menos estable')} (${signed(clean)}).`;
  }

  show('tuner', el('div.card.center', {}, el('h2', {}, 'Afinador libre'), big, status, vibratoText, canvas, start,
    el('p', {}, 'Aquí no se guarda nada: es para explorar tu voz.')), timbre);
  const mine = run;

  async function listen() {
    if (!(await micForThisScreen())) return;
    keepAwake(true);
    start.hidden = true;
    timbre.hidden = false;
    const trace = [];
    let recent = [], shownAt = 0; // últimos 2 s de tono, para el vibrato
    let seen = interruptions;
    while (mine === run) {
      await frame();
      if (mine === run && seen !== interruptions) {
        // Al volver de otra app el micrófono puede haber quedado cerrado.
        seen = interruptions;
        capture = null;
        if (!(await micForThisScreen())) break;
      }
      if (capture) {
        const t = readTimbre();
        // ~3 segundos de voz a 60 cuadros por segundo.
        if (t && capture.samples.push(t) >= 180) {
          finishTake(capture);
          capture = null;
        }
      }
      const p = readPitch();
      if (p) {
        const nearest = Math.round(freqToMidi(p.freq));
        const cents = centsOff(p.freq, nearest, false);
        big.textContent = noteName(nearest);
        big.style.color = Math.abs(cents) <= 20 ? '#3ed68c' : '#ffb454';
        status.textContent = `${p.freq.toFixed(1)} Hz · ${cents >= 0 ? '+' : ''}${Math.round(cents)} cents`;
        trace.push(cents);
      } else {
        trace.push(null);
      }
      if (trace.length > 150) trace.shift();

      const time = performance.now() / 1000;
      if (p) recent.push({ time, cents: freqToMidi(p.freq) * 100 });
      else recent = [];
      recent = recent.filter((s) => time - s.time <= 2);
      if (p && time - shownAt > 0.5 && recent.length && time - recent[0].time > 1.2) {
        shownAt = time;
        const v = vibrato(recent);
        vibratoText.textContent = v ? `〰️ Vibrato: ${v.rate.toFixed(1)} por segundo, ±${Math.round(v.extent)} cents` : '➖ Nota recta (sin vibrato claro)';
      }
      draw(canvas, trace, 20);
    }
  }
}

/* ---------- Progreso ---------- */

function chart(history) {
  const data = history.slice(-30).map((h) => h.score);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 300 110');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Puntaje de tus últimas ${data.length} sesiones`);
  const x = (i) => 24 + (data.length === 1 ? 135 : (i / (data.length - 1)) * 270);
  const y = (v) => 100 - v * 0.92;
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    svg.append(n);
  };
  for (const v of [0, 50, 100]) {
    add('line', { x1: 24, x2: 294, y1: y(v), y2: y(v), class: 'grid' });
    add('text', { x: 0, y: y(v) + 3 }, String(v));
  }
  add('polyline', { points: data.map((v, i) => `${x(i)},${y(v)}`).join(' '), class: 'line' });
  data.forEach((v, i) => add('circle', { cx: x(i), cy: y(v), r: 2.5, fill: scoreColor(v) }));
  return svg;
}

function calendar() {
  const days = activity(state);
  const practiced = days.filter((d) => d.sung).length;
  const total = days.reduce((a, d) => a + d.sung, 0);
  return el('div.card', {},
    el('strong', {}, 'Tus últimos 14 días'),
    el('div.calendar', {}, days.map((d) => el(`div${d.sung >= DAILY_GOAL ? '.full' : d.sung ? '.some' : ''}`,
      { title: `${d.day}: ${d.sung} notas` }, String(Number(d.day.slice(-2)))))),
    el('p', {}, `Practicaste ${practiced} de 14 días y cantaste ${total} notas. Verde fuerte: meta de ${DAILY_GOAL} cumplida.`),
  );
}

function bestHold(stats) {
  const top = stats.reduce((a, b) => (b.best > a.best ? b : a));
  return top.best > 0 && el('div.card', {}, el('strong', {}, '🏅 Tu mayor aguante'), el('p', {}, `${secs(top.best)} en ${noteName(top.midi)}`));
}

function jumps() {
  const list = intervalStats(state.intervals);
  return el('div.card', {},
    el('strong', {}, '🏓 Tus saltos (del más difícil al más fácil)'),
    list.length
      ? list.map((s) => el('div.row', {}, el('span', {}, intervalName(s.steps)), el('span', { style: `color:${scoreColor(s.score)}` }, String(s.score))))
      : el('p', {}, 'Practica en Control de voz y aquí verás qué saltos te cuestan.'));
}

function statsScreen() {
  closeMic();
  const stats = noteStats(state);
  if (!stats.length) {
    return show('stats', el('div.card.center', {}, el('h2', {}, 'Tu progreso'), el('p', {}, 'Completa un nivel y aquí verás cómo va tu voz.')));
  }

  const ranked = stats.filter((s) => s.count >= 2).sort((a, b) => b.score - a.score);
  const half = Math.min(3, Math.floor(ranked.length / 2));
  const list = (title, items) => el('div.card', {}, el('strong', {}, title),
    items.length
      ? items.map((s) => el('div.row', {}, el('span', {}, noteName(s.midi)), el('span', { style: `color:${scoreColor(s.score)}` }, `${s.score}`)))
      : el('p', {}, 'Faltan datos.'));

  const sessions = fullSessions(state);
  const window_ = Math.min(5, Math.floor(sessions.length / 2));
  const mean = (a) => a.reduce((t, h) => t + h.score, 0) / a.length;
  const delta = window_ ? Math.round(mean(sessions.slice(-window_)) - mean(sessions.slice(0, window_))) : null;

  show('stats',
    calendar(),
    bestHold(stats),
    el('div.card', {},
      el('strong', {}, 'Puntaje por sesión'),
      chart(sessions),
      el('p', {}, delta === null
        ? 'Con 2 sesiones o más comparo tu avance.'
        : `${window_ === 1 ? 'Tu última sesión vs. la primera' : `Tus últimas ${window_} sesiones vs. las primeras ${window_}`}: ${delta >= 0 ? '📈 +' : '📉 '}${delta} puntos.`),
    ),
    el('div.two', {}, list('💪 Te salen mejor', ranked.slice(0, half)), list('🧗 Te cuestan más', ranked.slice(ranked.length - half).reverse())),
    el('div.card', {},
      el('strong', {}, 'Mapa de tu voz (de grave a agudo)'),
      el('div.heat', {}, stats.map((s) => el('button', {
        type: 'button',
        style: `background:${scoreColor(s.score)}`,
        'aria-label': `Practicar ${noteName(s.midi)}, puntaje ${s.score}`,
        onclick: () => play(customLevel(`Practicar ${noteName(s.midi)}`, [s.midi, s.midi, s.midi])),
      }, el('b', {}, noteName(s.midi)), el('span', {}, String(s.score))))),
      el('p', {}, 'Toca una nota para practicarla.'),
    ),
    jumps(),
    el('div.card', {},
      el('strong', {}, 'Detalle por nota'),
      el('div.scroll', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Nota', 'Intentos', 'Puntaje', 'Aguante', 'Tendencia', 'Mejora'].map((t) => el('th', {}, t)))),
        el('tbody', {}, stats.map((s) => el('tr', {},
          el('td', {}, noteName(s.midi)),
          el('td', {}, String(s.count)),
          el('td', {}, String(s.score)),
          el('td', {}, s.best ? secs(s.best) : '—'),
          el('td', {}, Math.abs(s.bias) < 10 ? 'centrada' : s.bias > 0 ? `aguda +${s.bias}` : `grave ${s.bias}`),
          el('td', {}, s.change === null ? '—' : `${s.change >= 0 ? '+' : ''}${s.change}`),
        ))),
      )),
      el('p', {}, '“Aguante” es tu mejor tiempo seguido afinado. “Mejora” compara tus últimos 5 intentos con los primeros 5 (desde 10 intentos).'),
    ),
  );
}

/* ---------- Perfil ---------- */

function profileScreen() {
  closeMic();
  const file = el('input', { type: 'file', accept: 'application/json', hidden: true, onchange: importBackup });

  async function importBackup() {
    try {
      const raw = JSON.parse(await file.files[0].text());
      if (raw?.version !== 1) throw new Error('formato');
      if (!confirm('Esto reemplaza tu progreso actual por el del respaldo. ¿Continuar?')) return;
      state = sanitize(raw);
      save();
      profileScreen();
    } catch {
      alert('Ese archivo no es un respaldo de Zing.');
    }
  }

  function exportBackup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    el('a', { href: url, download: 'zing-respaldo.json' }).click();
    URL.revokeObjectURL(url);
  }

  show('profile',
    el('div.card', {},
      el('strong', {}, 'Logros'),
      el('div.badges', {}, ACHIEVEMENTS.map((a) => el(`div${state.achievements[a.id] ? '' : '.locked'}`, {},
        el('b', {}, a.icon), el('span', {}, a.name), el('small', {}, a.desc)))),
    ),
    el('div.card', {},
      el('strong', {}, 'Tu rango'),
      el('p', {}, state.range ? `${noteName(state.range.low)} a ${noteName(state.range.high)}` : 'Sin medir'),
      button('Medir de nuevo', calibrate),
    ),
    el('div.card', {},
      el('label.row', {}, 'Aceptar la nota en otra octava',
        el('input', { type: 'checkbox', checked: state.anyOctave, onchange: (e) => { state.anyOctave = e.target.checked; save(); } })),
    ),
    el('div.card', {},
      el('strong', {}, 'Tus datos'),
      el('p', {}, 'Todo se guarda solo en este navegador. Tu audio no se graba ni se envía a ninguna parte.'),
      el('div.row', {}, button('Exportar respaldo', exportBackup), button('Importar', () => file.click()), file),
      button('Borrar progreso', () => {
        if (!confirm('¿Borrar TODO tu progreso? No se puede deshacer.')) return;
        state = freshState();
        save();
        levelsScreen();
      }, '.danger'),
    ),
    el('p', {}, `Zing · versión ${VERSION}`),
  );
}

const screens = { levels: levelsScreen, tuner: tunerScreen, stats: statsScreen, profile: profileScreen };
for (const b of nav.children) b.onclick = () => { closeMic(); screens[b.dataset.tab](); };
levelsScreen();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

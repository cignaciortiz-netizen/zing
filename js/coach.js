// Convierte las mediciones de una sesión en consejos concretos (máximo tres).

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/** @param {{midi:number, voiced:boolean, score:number, bias:number, spread:number, entry:?number}[]} results */
export function tipsFor(results) {
  const sung = results.filter((r) => r.voiced);
  if (!sung.length) return ['No escuché tu voz. Acércate al micrófono y canta con un “aaa” firme.'];
  const tips = [];

  const bias = mean(sung.map((r) => r.bias));
  if (bias >= 10) tips.push('Tiendes a irte agudo: relaja la mandíbula y apunta un poquito más abajo.');
  else if (bias <= -10) tips.push('Tiendes a quedarte grave: mantén el aire constante y apunta un poquito más arriba.');

  if (mean(sung.map((r) => r.spread)) > 22) {
    tips.push('La nota se te mueve. Practica un “sss” parejo de 10 segundos y luego canta con ese mismo aire.');
  }

  const entries = sung.map((r) => r.entry).filter(Number.isFinite);
  if (entries.length && mean(entries) > 1.5) {
    tips.push('Te demoras en encontrar la nota. Escúchala entera, imagínala y tararéala suave antes de abrir la boca.');
  }

  // ¿Fallan más las notas de arriba o las de abajo?
  const sorted = [...sung].sort((a, b) => a.midi - b.midi);
  const half = sorted.length >> 1;
  if (half >= 2 && sorted[0].midi !== sorted.at(-1).midi) {
    const gap = mean(sorted.slice(-half).map((r) => r.score)) - mean(sorted.slice(0, half).map((r) => r.score));
    if (gap <= -12) tips.push('Las agudas te cuestan más: no levantes el mentón ni empujes; prueba primero con una “u” suave.');
    if (gap >= 12) tips.push('Las graves te cuestan más: no aprietes la garganta ni busques volumen ahí.');
  }

  if (!tips.length) tips.push('Buen centro y nota estable. Para subir la exigencia, prueba más segundos o margen Experto.');
  return tips.slice(0, 3);
}

export const REST_AFTER = 10 * 60; // segundos de práctica antes de sugerir una pausa

/** Cuidado vocal: aviso de descanso, o null si todavía no toca. */
export const restTip = (seconds) => (seconds >= REST_AFTER
  ? `💧 Llevas ${Math.round(seconds / 60)} minutos cantando: toma agua y descansa la voz unos 5 minutos. Si duele o quedas ronco, para por hoy.`
  : null);

const BREAK = 5 * 60 * 1000; // ms sin cantar que cuentan como descanso

/** Suma práctica continua; tras un descanso de 5 minutos la cuenta parte de cero. */
export function addPractice(practice, seconds, now) {
  if (now - practice.last > BREAK) practice.seconds = 0;
  practice.seconds += seconds;
  practice.last = now;
}

// Detecta vibrato: una oscilación regular del tono alrededor de su centro.

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/**
 * @param {{time:number, cents:number}[]} samples tono en cents (absolutos) con su tiempo en segundos
 * @returns {{rate:number, extent:number} | null} Hz y ± cents, o null si no hay vibrato claro
 */
export function vibrato(samples) {
  if (samples.length < 30 || samples.at(-1).time - samples[0].time < 1) return null;

  // Se quita la deriva lenta restando el promedio de ±0,1 s (un ciclo aproximado).
  const wave = samples
    .map((s) => ({ time: s.time, value: s.cents - mean(samples.filter((o) => Math.abs(o.time - s.time) <= 0.1).map((o) => o.cents)) }))
    .filter((s) => s.time - samples[0].time >= 0.1 && samples.at(-1).time - s.time >= 0.1);

  const crossings = [];
  for (let i = 1; i < wave.length; i++) {
    if (wave[i - 1].value <= 0 && wave[i].value > 0) crossings.push(wave[i].time);
  }
  if (crossings.length < 4) return null;
  const periods = crossings.slice(1).map((t, i) => t - crossings[i]);
  const period = mean(periods);
  const irregular = mean(periods.map((p) => Math.abs(p - period))) > period * 0.25;
  const rate = 1 / period;

  // Amplitud desde los datos originales, para no perder lo que suaviza la resta.
  const center = mean(samples.map((s) => s.cents));
  const extent = Math.SQRT2 * Math.sqrt(mean(samples.map((s) => (s.cents - center) ** 2)));

  if (irregular || rate < 3.5 || rate > 8.5 || extent < 15 || extent > 150) return null;
  return { rate, extent };
}

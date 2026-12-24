// Medidas aproximadas del timbre. Sirven para comparar tus propios intentos en las
// mismas condiciones (vocal, distancia, celular); no miden las cuerdas vocales.

/**
 * Brillo: energía entre 2 y 4 kHz (zona del "twang") frente a la de 80 Hz a 2 kHz, en dB.
 * @param {Float32Array} db espectro en decibeles (getFloatFrequencyData)
 */
export function brightness(db, sampleRate) {
  const hz = sampleRate / (db.length * 2);
  let low = 0, high = 0;
  for (let i = Math.ceil(80 / hz); i * hz <= 4000 && i < db.length; i++) {
    const power = 10 ** (db[i] / 10);
    if (i * hz < 2000) low += power;
    else high += power;
  }
  return low && high ? 10 * Math.log10(high / low) : null;
}

/** Limpieza: cuánto tono hay frente a ruido (aire), en dB, según la periodicidad de la señal. */
export function cleanliness(clarity) {
  const c = Math.min(0.999, Math.max(0.001, clarity));
  return 10 * Math.log10(c / (1 - c));
}

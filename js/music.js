// Matemática musical básica. Las notas se representan como números MIDI (La4 = 69 = 440 Hz).

export const NAMES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

export const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);
export const midiToFreq = (m) => 440 * 2 ** ((m - 69) / 12);

export const noteName = (midi) => {
  const n = Math.round(midi);
  return `${NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
};

/**
 * Diferencia en cents (100 = un semitono) entre lo cantado y la nota objetivo.
 * Con anyOctave, cantar la misma nota en otra octava cuenta como acierto.
 */
export const centsOff = (freq, targetMidi, anyOctave = true) => {
  let cents = (freqToMidi(freq) - targetMidi) * 100;
  if (anyOctave) cents -= 1200 * Math.round(cents / 1200);
  return cents;
};

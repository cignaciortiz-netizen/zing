// Calentamiento de respiración: tomar aire y soltarlo en "sss" cada vez más largo.

export const WARMUP = [8, 10, 12, 15].flatMap((out) => [
  { text: '🌬️ Toma aire por la nariz, sin subir los hombros', seconds: 4 },
  { text: '🐍 Suelta en “sss” parejo, sin apretar', seconds: out },
]);

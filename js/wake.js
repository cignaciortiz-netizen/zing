// Evita que el celular apague la pantalla mientras cantas.

let lock = null;
let wanted = false;

async function request() {
  if (!wanted || lock || document.hidden || !navigator.wakeLock) return;
  try {
    const got = await navigator.wakeLock.request('screen');
    if (!wanted) return got.release();
    lock = got;
    got.addEventListener('release', () => (lock = null));
  } catch {
    // Batería baja o sin permiso: se sigue sin bloquear la pantalla.
  }
}

export function keepAwake(on) {
  wanted = on;
  if (on) return request();
  lock?.release();
  lock = null;
}

document.addEventListener('visibilitychange', request);

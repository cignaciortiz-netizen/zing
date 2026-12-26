// Recorre la app completa en Chromium con un micrófono simulado que "canta" un La3.
// Requiere Playwright instalado: npm run e2e
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

function wav(file, freq, amp = 9000, seconds = 120) {
  const rate = 48000, n = rate * seconds, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(amp * Math.sin((2 * Math.PI * freq * i) / rate)), 44 + i * 2);
  fs.writeFileSync(file, b);
}

const server = http.createServer((req, res) => {
  let file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (file.endsWith(path.sep)) file += 'index.html';
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const STATE = { version: 1, range: { low: 57, high: 72 }, seconds: 3, phraseSeconds: 2 };

const scenarios = [];
const test = (name, fn) => scenarios.push({ name, fn });

/* ---------- Escenarios ---------- */
const nav = (page, tab) => page.locator(`nav button[data-tab=${tab}]`).click();
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zing-state')));
const seed = async (page, extra = {}) => {
  await page.evaluate((s) => localStorage.setItem('zing-state', JSON.stringify(s)), { ...STATE, ...extra });
  await page.reload();
};

test('primera visita y calibración', async (page) => {
  await page.getByRole('button', { name: 'Medir mi voz' }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByText('salieron muy parecidas').waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Usar este rango' }).click();
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).waitFor({ timeout: 30000 });
  const { range } = await saved(page);
  assert.ok(range.low <= 57 && range.high >= 57 && range.high - range.low >= 7, JSON.stringify(range));
});

test('nivel 1 completo y desbloqueo', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.getByRole('button', { name: 'Continuar' }).waitFor({ timeout: 60000 });
  await page.screenshot({ path: path.join(OUT, 'resultado.png'), fullPage: true });
  await page.getByText('💡').first().waitFor();
  await page.locator('.result summary').first().click();
  await page.waitForFunction(() => {
    const c = document.querySelector('.result[open] canvas');
    return c && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v === 255);
  });
  const s = await saved(page);
  assert.equal(s.stars[1], 3);
  await page.getByRole('button', { name: /Siguiente nivel ▶️ Puntería/ }).waitFor();
  await page.getByRole('button', { name: 'Continuar' }).click();
  assert.ok(await page.getByRole('button', { name: 'Nivel 2: Puntería' }).isEnabled());
});

test('control de voz por frases', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: /Control de voz/ }).click();
  await page.getByRole('button', { name: 'Nivel 1: Ida y vuelta' }).click();
  await page.locator('.phrase span').first().waitFor();
  await page.locator('#announcer', { hasText: /Tu turno|Sube|Baja|Afinado/ }).waitFor({ state: 'attached' });
  assert.equal(await page.locator('.phrase span').count(), 2);
  await page.getByRole('button', { name: /Repetir frase/ }).click();
  await page.screenshot({ path: path.join(OUT, 'eco.png') });
  for (let i = 0; i < 40; i++) {
    if (await page.getByRole('button', { name: 'Continuar' }).count()) break;
    await page.getByRole('button', { name: 'Saltar ›' }).click().catch(() => {});
    await page.waitForTimeout(1500);
  }
  await page.getByRole('button', { name: 'Continuar' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await nav(page, 'stats');
  await page.getByText(/Tus saltos|Completa un nivel/).first().waitFor();
});

test('refuerzo, progreso y afinador', async (page) => {
  const notes = { 57: { count: 4, bias: 0, best: 3, first: [40, 40], recent: [40, 40] }, 59: { count: 3, bias: 0, best: 3, first: [90], recent: [90, 90] } };
  await seed(page, { notes, history: [{ at: 1, day: '2026-01-01', level: 1, score: 50, sung: 5 }, { at: 2, day: '2026-01-02', level: 1, score: 80, sung: 5 }] });
  await page.getByRole('button', { name: /Refuerzo:/ }).click();
  await page.getByRole('heading', { name: 'Refuerzo' }).waitFor();
  await page.getByRole('button', { name: '✕ Salir' }).click();
  await nav(page, 'stats');
  await page.getByText('Mapa de tu voz').waitFor();
  assert.equal(await page.locator('.calendar div').count(), 14);
  await page.getByText('Practica en Control de voz').waitFor();
  await page.getByText('Tu última sesión vs. la primera').waitFor();
  assert.ok(await page.locator('.scroll').evaluate((e) => e.scrollWidth <= e.clientWidth), 'la tabla se corta');
  await page.screenshot({ path: path.join(OUT, 'progreso.png'), fullPage: true });
  await nav(page, 'tuner');
  await page.getByRole('button', { name: 'Activar micrófono' }).click();
  await page.locator('.bignote', { hasText: 'La3' }).waitFor();
  await page.getByText('Nota recta').waitFor();
  await page.getByRole('button', { name: '1. Grabar base' }).click();
  await page.getByText('Base lista').waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: '2. Grabar intento' }).click();
  await page.getByText(/brillo: casi igual/).waitFor({ timeout: 30000 });
  await page.screenshot({ path: path.join(OUT, 'afinador.png'), fullPage: true });
});

test('perfil: opciones, exportar, borrar e importar', async (page) => {
  await seed(page, { xp: 250 });
  await nav(page, 'profile');
  await page.screenshot({ path: path.join(OUT, 'perfil.png'), fullPage: true });
  await page.getByRole('checkbox', { name: /otra octava/ }).uncheck();
  assert.equal((await saved(page)).anyOctave, false);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar respaldo' }).click()]);
  const backup = path.join(OUT, 'respaldo.json');
  await download.saveAs(backup);
  page.acceptDialogs = true;
  await page.getByRole('button', { name: 'Borrar progreso' }).click();
  assert.equal((await saved(page)).xp, 0);
  await nav(page, 'profile');
  await page.locator('input[type=file]').setInputFiles(backup);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('zing-state')).xp === 250);
});

test('datos guardados dañados no rompen la app', async (page) => {
  await page.evaluate(() => localStorage.setItem('zing-state', '{no es json'));
  await page.reload();
  await page.getByRole('button', { name: 'Medir mi voz' }).waitFor();
});

test('si no se puede guardar, avisa una vez y sigue', async (page) => {
  await seed(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('lleno'); }; });
  const avisos = [];
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => { avisos.push(d.message()); d.accept(); });
  await nav(page, 'profile');
  const box = page.getByRole('checkbox', { name: /otra octava/ });
  await box.click();
  await box.click();
  assert.equal(avisos.length, 1);
  await nav(page, 'levels');
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).waitFor();
});

test('salir a la mitad conserva lo cantado', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.locator('.status', { hasText: 'Sostenida' }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: '✕ Salir' }).click();
  const s = await saved(page);
  assert.equal(s.notes[57].count, 1);
  assert.equal(s.history[0].partial, true);
  assert.equal(s.stars[1], undefined);
});

const setHidden = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

test('tras bloquear la pantalla no se suma tiempo y se repite la nota', async (page) => {
  await seed(page, { seconds: 8 });
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.locator('.clock', { hasText: /^[2-7]\./ }).waitFor();
  await setHidden(page, true);
  await setHidden(page, false);
  await page.locator('.status', { hasText: 'Escucha' }).waitFor();
  assert.match(await page.locator('.clock').innerText(), /^0\.0 s/);
});

test('la pantalla queda encendida solo mientras cantas', async (page) => {
  await seed(page);
  await page.evaluate(() => {
    window.locks = 0;
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
      window.locks++;
      return { release: async () => window.locks--, addEventListener() {} };
    } } });
  });
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.waitForFunction(() => window.locks === 1);
  await page.getByRole('button', { name: '✕ Salir' }).click();
  await page.waitForFunction(() => window.locks === 0);
});

test('al actualizar se borran las versiones viejas', async (page) => {
  await page.evaluate(async () => {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    await caches.open('zing-v1');
  });
  await page.reload();
  await page.waitForFunction(async () => {
    const keys = await caches.keys();
    return keys.length === 1 && keys[0] !== 'zing-v1';
  });
});

test('los 18 niveles abren sin errores', async (page) => {
  const stars = Object.fromEntries(Array.from({ length: 18 }, (_, i) => [i + 1, 1]));
  await seed(page, { stars });
  let opened = 0;
  for (const section of [/Camino/, /Control de voz/]) {
    const names = async () => {
      await page.getByRole('button', { name: section }).click();
      return page.locator('button.node').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')));
    };
    for (const name of await names()) {
      await page.getByRole('button', { name: section }).click();
      await page.getByRole('button', { name, exact: true }).click();
      await page.locator('.dots span').first().waitFor();
      await page.locator('.status', { hasText: 'Escucha' }).waitFor();
      await page.getByRole('button', { name: '✕ Salir' }).click();
      opened++;
    }
  }
  assert.equal(opened, 18);
});

test('el progreso guardado con la primera versión sigue cargando', async (page) => {
  await page.evaluate(() => localStorage.setItem('zing-state', JSON.stringify({ version: 1, range: { low: 50, high: 67 }, anyOctave: true, xp: 110,
    stars: { 1: 3 }, notes: { 57: { count: 5, total: 500, bias: 0, first: [100, 100], recent: [100, 100] } },
    history: [{ at: 1, day: '2026-12-22', level: 1, score: 100, sung: 5 }], achievements: { first: '2026-12-22' } })));
  await page.reload();
  await page.getByText('110 XP').waitFor();
  assert.ok(await page.getByRole('button', { name: 'Nivel 2: Puntería' }).isEnabled());
  await nav(page, 'stats');
  await page.getByText('Mapa de tu voz').waitFor();
});

test('el botón atrás vuelve a Niveles sin salir de la app', async (page) => {
  await seed(page);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
    await page.locator('.dots span').first().waitFor();
    await page.goBack();
    await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).waitFor();
  }
  // Salir con el botón de la app no deja pasos de sobra en el historial.
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.getByRole('button', { name: '✕ Salir' }).click();
  await page.waitForFunction(() => !history.state?.zing);
});

test('tocar una nota del mapa la pone a practicar', async (page) => {
  await seed(page, { notes: { 57: { count: 2, bias: 0, best: 1, first: [50], recent: [50, 50] } } });
  await nav(page, 'stats');
  await page.getByRole('button', { name: /Practicar La3/ }).click();
  await page.getByRole('heading', { name: 'Practicar La3' }).waitFor();
  assert.equal(await page.locator('.dots span').count(), 3);
  await page.getByRole('button', { name: 'Continuar' }).waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'Repetir' }).click();
  await page.getByRole('heading', { name: 'Practicar La3' }).waitFor();
});

test('repasar solo las notas falladas', async (page) => {
  await seed(page, { range: { low: 60, high: 67 } }); // pide notas que el La3 simulado no alcanza
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  for (let i = 0; i < 8; i++) {
    if (await page.getByRole('button', { name: 'Continuar' }).count()) break;
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: 'Saltar ›' }).click({ timeout: 2000 }).catch(() => {});
  }
  await page.getByRole('button', { name: /Repasar solo lo que falló/ }).click();
  await page.getByRole('heading', { name: 'Repaso' }).waitFor();
});

test('pausa: no corre el tiempo y al seguir repite la nota', async (page) => {
  await seed(page, { seconds: 8 });
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.locator('.clock', { hasText: /^[1-6]\./ }).waitFor();
  await page.getByRole('button', { name: '⏸ Pausa' }).click();
  await page.locator('.status', { hasText: 'En pausa' }).waitFor();
  const frozen = await page.locator('.clock').innerText();
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.clock').innerText(), frozen);
  await page.getByRole('button', { name: '▶️ Seguir' }).click();
  await page.locator('.status', { hasText: 'Escucha' }).waitFor();
  assert.match(await page.locator('.clock').innerText(), /^0\.0 s/);
});

test('nota guía: se puede encender y la sesión cuenta como práctica', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.getByRole('button', { name: /Nota guía: no/ }).click();
  await page.getByText('Usa audífonos').waitFor();
  await page.getByRole('button', { name: 'Continuar' }).waitFor({ timeout: 60000 });
  await page.getByText('Con nota guía es práctica').waitFor();
  const s = await saved(page);
  assert.equal(s.stars[1], undefined);
  assert.deepEqual(s.notes, {});
});

test('avisa un récord de aguante', async (page) => {
  await seed(page, { notes: { 57: { count: 2, bias: 0, best: 1, first: [50], recent: [50, 50] } } });
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.getByRole('button', { name: 'Continuar' }).waitFor({ timeout: 60000 });
  await page.getByText('Récord de aguante en La3: 3.0 s').waitFor();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await nav(page, 'stats');
  await page.getByText('Tu mayor aguante').waitFor();
});

test('calentamiento de respiración completo', async (page) => {
  await page.clock.install();
  await seed(page);
  await page.getByRole('button', { name: /Calentar/ }).click();
  await page.getByText('Toma aire').waitFor();
  for (let i = 0; i < 70; i++) await page.clock.runFor(1000);
  await page.getByText('Listo. Ahora a cantar').waitFor();
});

test('reto del día abre con 4 frases', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: /Reto del día/ }).click();
  await page.getByRole('heading', { name: 'Reto del día' }).waitFor();
  assert.equal(await page.locator('.dots span').count(), 12);
  assert.equal(await page.locator('.phrase span').count(), 3);
});

test('pausa mientras suena la frase: no sigue sonando', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: /Control de voz/ }).click();
  await page.getByRole('button', { name: 'Nivel 1: Ida y vuelta' }).click();
  await page.locator('.status', { hasText: 'Escucha' }).waitFor();
  await page.getByRole('button', { name: '⏸ Pausa' }).click();
  await page.waitForTimeout(3500);
  assert.equal(await page.locator('.status').innerText(), '⏸ En pausa');
  assert.equal(await page.locator('.phrase .on').innerText(), await page.locator('.phrase span').first().innerText());
  await page.getByRole('button', { name: '▶️ Seguir' }).click();
  await page.locator('.status', { hasText: 'Tu turno' }).or(page.locator('.status', { hasText: /Sube|Baja|Ahí/ })).first().waitFor();
});

test('Niveles: seguir donde quedaste y ajustar la exigencia', async (page) => {
  await seed(page, { stars: { 1: 2 } });
  await page.getByText('⚙️ Exigencia: 3 s').click();
  await page.getByRole('combobox', { name: 'Sostener cada nota' }).selectOption('6');
  await page.getByText('⚙️ Exigencia: 6 s').waitFor();
  assert.equal((await saved(page)).seconds, 6);
  await page.screenshot({ path: path.join(OUT, 'niveles.png') });
  const seguir = await page.getByRole('button', { name: /Seguir:/ }).boundingBox();
  assert.ok(seguir.width > 340, `"Seguir" debe ocupar el ancho: ${seguir.width}`);
  await page.getByRole('button', { name: '▶️ Seguir: Puntería' }).click();
  await page.getByRole('heading', { name: 'Puntería' }).waitFor();
});

test('velocidad de las frases', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: /Control de voz/ }).click();
  await page.getByText('⚙️ Exigencia').click();
  await page.getByRole('combobox', { name: 'Velocidad de la frase' }).selectOption('rapida');
  assert.equal((await saved(page)).tempo, 'rapida');
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Nivel 1: Ida y vuelta' }).click();
  await page.locator('.status', { hasText: 'Tu turno' }).or(page.locator('.status', { hasText: /Sube|Baja|Ahí/ })).first().waitFor();
  assert.ok(Date.now() - t0 < 2600, 'la frase rápida debe durar ~1,6 s');
});

test('armar mi propio ejercicio', async (page) => {
  await seed(page);
  await page.getByRole('button', { name: /Control de voz/ }).click();
  for (const name of ['Do-Re', 'Do-Fa', 'Do-Sol']) await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('checkbox', { name: /Volver a la base/ }).check();
  await page.screenshot({ path: path.join(OUT, 'armar.png'), fullPage: true });
  await page.getByRole('button', { name: /Practicar mi ejercicio/ }).click();
  await page.getByRole('heading', { name: 'Mi ejercicio' }).waitFor();
  assert.equal(await page.locator('.dots span').count(), 3);
  assert.deepEqual((await saved(page)).custom, { steps: [4], back: true });
});

test('funciona sin conexión', async (page, context) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).waitFor();
  await context.setOffline(false);
});

test('cabe en la pantalla de un celular', async (page) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page, { notes: { 57: { count: 12, bias: -30, best: 5, first: [40], recent: [60] } } });
  for (const tab of ['levels', 'tuner', 'stats', 'profile']) {
    await nav(page, tab);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(extra <= 0, `${tab}: sobran ${extra}px`);
  }
  await nav(page, 'levels');
  await page.getByRole('button', { name: /Control de voz/ }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Control de voz se desborda');
  await page.screenshot({ path: path.join(OUT, 'angosto.png'), fullPage: true });
  await page.getByRole('button', { name: /Camino/ }).click();
  await nav(page, 'levels');
  await page.getByRole('button', { name: 'Nivel 1: Primera nota' }).click();
  await page.locator('.controls').waitFor();
  const heights = await page.locator('.controls .btn').evaluateAll((b) => b.map((x) => x.offsetHeight));
  assert.ok(Math.max(...heights) < 50, `botones partidos: ${heights}`);
});

/* ---------- Ejecución ---------- */
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const audio = path.join(OUT, 'la3.wav');
  wav(audio, 220);
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${audio}`, '--autoplay-policy=no-user-gesture-required'] });

  let failed = 0;
  const only = process.argv[2];
  const queue = scenarios.filter((s) => !only || s.name.includes(only));
  const runOne = async ({ name, fn }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('dialog', (d) => (page.acceptDialogs ? d.accept() : (errors.push(`aviso inesperado: ${d.message()}`), d.dismiss())));
    await page.addInitScript(() => { Math.random = () => 0; });
    try {
      await page.goto(url);
      await fn(page, context);
      assert.deepEqual(errors, []);
      console.log(`ok   ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]} ${errors.join(' | ')}`);
    }
    await context.close();
  };
  // Varios escenarios a la vez: cada uno en su propio contexto.
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) await runOne(queue.shift());
  }));
  await browser.close();
  server.close();
  console.log(failed ? `${failed} con error` : 'todo ok');
  process.exit(failed ? 1 : 0);
})();

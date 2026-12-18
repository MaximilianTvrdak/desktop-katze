// Härtetest: viele zufällige Ereignisse über längere Zeit. Erkennt hängende Zustände,
// verschwundene Katze, ungültige Positionen und JS-Fehler.
const { chromium } = require('playwright');
const path = require('path');
const SECONDS = +(process.argv[2] || 150);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'src', 'overlay.html'));
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });
  // Zeitraffer: Animationszeit läuft 3x schneller
  await p.evaluate(() => {
    const real = performance.now.bind(performance); const t0 = real();
    performance.now = () => t0 + (real() - t0) * 3;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf(() => cb(performance.now()));
    App.onLayout({ bounds: { x: 0, y: 0, width: 1600, height: 900 }, workArea: { x: 0, y: 0, width: 1600, height: 900 }, displayBounds: { x: 0, y: 0, width: 1600, height: 900 }, gameMode: false });
    App.applySettings(Object.assign({}, SETTINGS, { bubbles: true, activity: 'verspielt' }));
    window.__log = [];
    setInterval(() => { const c = App.cat; window.__log.push({ s: c.state, x: c.x, y: c.y, h: c.hidden, plan: c.plan.length, plat: c.plat }); }, 1000 / 3);
  });
  const rnd = (a, b) => a + Math.random() * (b - a);
  const start = Date.now();
  let k = 0, idle = 0;
  while ((Date.now() - start) / 1000 < SECONDS) {
    k++;
    const wins = [];
    const n = Math.floor(rnd(0, 4));
    for (let i = 0; i < n; i++) wins.push({ id: 'w' + ((k + i) % 5), z: i, x: Math.round(rnd(-100, 1400)), y: Math.round(rnd(40, 700)), w: Math.round(rnd(200, 900)), h: Math.round(rnd(150, 600)), max: Math.random() < 0.08, fg: i === 0 });
    const titles = ['Katzenvideos - YouTube', 'Spotify Premium', 'Dokument1 - Word', 'WhatsApp', 'Hunde Welpen', 'Explorer', 'Posteingang - Outlook'];
    idle = Math.random() < 0.15 ? 400 : Math.random() < 0.2 ? 150 : 0;
    const ev = Math.floor(rnd(0, 16));
    await p.evaluate(({ wins, ev, idle, title }) => {
      App.onWindows({ windows: wins, fg: wins[0] ? Object.assign({ title, exe: 'app.exe' }, wins[0]) : null });
      const cmds = ['feed', 'treat', 'yarn', 'laser', 'come', 'cuddle', 'sleep', 'wake'];
      if (ev < 8) App.onCommand({ cmd: cmds[ev] });
      if (ev === 8) App.gameEvent(['kill', 'death', 'victory'][Math.floor(Math.random() * 3)]);
      if (ev === 9) App.onInput({ type: 'typing', count: 40 });
      if (ev === 10) App.onInput({ type: 'click', x: App.cat.x + 50, y: App.cat.y - 30, button: 1 });
      if (ev === 11) App.onLayout({ bounds: { x: 0, y: 0, width: 1600, height: 900 }, workArea: { x: 0, y: 0, width: 1600, height: 900 }, displayBounds: { x: 0, y: 0, width: 1600, height: 900 }, gameMode: !(App.world.layout && App.world.layout.gameMode) });
      if (ev === 12) { App.onInput({ type: 'digit', n: 1 + Math.floor(Math.random() * 5) }); App.onInput({ type: 'space' }); }
      if (ev === 13) App.onCommand({ cmd: 'test', ev: 'download' });
      if (ev === 14) App.onCommand({ cmd: 'test', ev: 'screenshot' });
      // Maus: manchmal über der Katze streicheln
      const c = App.cat;
      if (Math.random() < 0.3) for (let i = 0; i < 6; i++) App.onCursor(c.x + (i % 2 ? 12 : -12), c.y - c.h * 0.5);
      else App.onCursor(Math.random() * 1600, Math.random() * 900);
      // Leerlauf simulieren
      window.dispatchEvent(new Event('x'));
    }, { wins, ev, idle, title: titles[k % titles.length] });
    // Leerlauf-Sekunden hochzählen (Pause) bzw. zurückkehren, Sperrbildschirm, Kopieren, CPU
    await p.evaluate(({ idle, ev }) => {
      for (let s = 0; s <= idle; s += 25) App.onIdle(s);
      App.onIdle(0);
      if (ev === 15) { App.onSys({ type: 'lock-screen' }); App.onSys({ type: 'unlock-screen' }); }
      if (ev === 7) { App.onClip({ kind: Math.random() < 0.5 ? 'image' : 'text' }); for (let i = 0; i < 3; i++) App.onCpu({ load: 97 }); }
    }, { idle, ev });
    await p.waitForTimeout(rnd(300, 1400));
  }
  const log = await p.evaluate(() => window.__log);
  // Auswertung
  const problems = [];
  let same = 0, hiddenRun = 0;
  const MOVING = ['walk', 'run', 'climb', 'air', 'fall', 'jumpPrep', 'land'];
  for (let i = 1; i < log.length; i++) {
    const a = log[i - 1], c = log[i];
    if (!isFinite(c.x) || !isFinite(c.y)) problems.push(`ungültige Position bei Probe ${i}: ${c.x},${c.y}`);
    if (MOVING.includes(c.s) && Math.abs(c.x - a.x) < 0.01 && Math.abs(c.y - a.y) < 0.01) same++; else same = 0;
    if (same > 30) { problems.push(`hängt in "${c.s}" bei x=${Math.round(c.x)} (Plattform ${c.plat})`); same = 0; }
    hiddenRun = c.h ? hiddenRun + 1 : 0;
    if (hiddenRun > 45) { problems.push('Katze > 15 s unsichtbar'); hiddenRun = 0; }
    if (!c.h && (c.x < -200 || c.x > 1800 || c.y < -100 || c.y > 1000) && !MOVING.includes(c.s)) problems.push(`ausserhalb: ${Math.round(c.x)},${Math.round(c.y)} (${c.s})`);
  }
  const states = {};
  log.forEach(l => states[l.s] = (states[l.s] || 0) + 1);
  console.log(`Härtetest ${SECONDS}s (Zeitraffer x3), ${log.length} Proben, ${k} Ereignis-Runden`);
  console.log('Zustände:', Object.entries(states).sort((a, b) => b[1] - a[1]).map(([s, n]) => s + ':' + n).join(' '));
  const uniq = [...new Set(problems)];
  console.log(uniq.length ? 'PROBLEME:\n  ' + uniq.slice(0, 15).join('\n  ') : 'Keine hängenden Zustände, Katze immer sichtbar.');
  console.log('JS-Fehler:', errors.length); [...new Set(errors)].slice(0, 8).forEach(e => console.log('  ', e));
  await b.close();
  process.exit(uniq.length || errors.length ? 1 : 0);
})();

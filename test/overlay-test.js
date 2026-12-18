// Automatischer Test des Overlays im Browser (ohne Electron).
// Prüft: Sprechblase überdeckt nie die Katze, Katze kommt hinter Fenstern hervor
// und klettert hoch, keine JS-Fehler, Katze bleibt sichtbar im Bildschirm.
const { chromium } = require('playwright');
const path = require('path');
const OUT = process.argv[2] || '/tmp';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: +(process.env.DPR || 1) });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.goto('file://' + path.join(__dirname, '..', 'src', 'overlay.html'));
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });
  // Hintergrund + sichtbare Fake-Fenster für Screenshots
  await p.addStyleTag({ content: 'body{background:linear-gradient(160deg,#1d5ad8,#0d2f8c)!important}.fw{position:fixed;background:#f3f3f3;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.4);z-index:0}#stage{z-index:1}.fw b{display:block;height:34px;background:#e2e5ea;border-radius:8px 8px 0 0}' });
  const setWins = async (wins) => p.evaluate((wins) => {
    document.querySelectorAll('.fw').forEach(e => e.remove());
    wins.slice().reverse().forEach(w => { const d = document.createElement('div'); d.className = 'fw'; Object.assign(d.style, { left: w.x + 'px', top: w.y + 'px', width: w.w + 'px', height: w.h + 'px', zIndex: 10 - w.z }); d.innerHTML = '<b></b>'; document.body.appendChild(d); });
    // Fenster über der Katze müssen im Test auch über dem Canvas liegen, damit das Bild realistisch ist
    App.onWindows({ windows: wins, fg: wins.find(w => w.fg) || null });
  }, wins);
  await p.evaluate(() => { App.onLayout({ bounds: { x: 0, y: 0, width: 1600, height: 900 }, workArea: { x: 0, y: 0, width: 1600, height: 900 }, displayBounds: { x: 0, y: 0, width: 1600, height: 900 }, gameMode: false }); App.applySettings(Object.assign({}, SETTINGS, { bubbles: true })); });

  const report = { bubbleChecks: 0, bubbleOverlaps: [], offscreen: 0, cut: [] };
  // Katze vollständig im Bild? (ausser beim absichtlichen Hervorlugen/Rand-Laufen)
  async function checkInScreen(label) {
    const r = await p.evaluate(() => { const c = App.cat, r = c.visibleRect(); if (!r || c.hidden || ['peek', 'walk', 'run', 'air', 'fall', 'held', 'climb', 'jumpPrep', 'offscreen'].includes(c.state)) return null; return { top: r.y, bottom: r.y + r.h, left: r.x, right: r.x + r.w, state: c.state, H: innerHeight, W: innerWidth }; });
    if (r && (r.top < 0 || r.bottom > r.H + 2 || r.left < -2 || r.right > r.W + 2)) report.cut.push(Object.assign({ label }, r));
  }
  async function checkBubble(label) {
    const r = await p.evaluate(() => {
      const c = App.cat, r = c.visibleRect(), el = document.getElementById('bubble');
      if (!r || !el.classList.contains('show') || c.hidden) return null;
      App.placeBubble();
      const b = el.getBoundingClientRect();
      const ov = !(b.right <= r.x || b.left >= r.x + r.w || b.bottom <= r.y || b.top >= r.y + r.h);
      const out = b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight;
      return { ov, out, b: [b.left, b.top, b.width, b.height].map(Math.round), r: [r.x, r.y, r.w, r.h].map(Math.round), state: c.state, pose: c.pose };
    });
    if (!r) return;
    report.bubbleChecks++;
    if (r.ov || r.out) report.bubbleOverlaps.push(Object.assign({ label }, r));
  }

  // 1) Sprechblasen in vielen Lagen (Boden, Fenster, ganz oben, Ränder)
  const spots = [[60, 'floor'], [800, 'floor'], [1560, 'floor']];
  for (const [x] of spots) {
    await p.evaluate(x => { const c = App.cat; c.plan = []; c.x = x; c.y = App.world.H; c.plat = 'floor'; c.idle('sit', 30); App.say('Das ist ein ziemlich langer Testtext!', 5000, true); }, x);
    for (let i = 0; i < 6; i++) { await p.waitForTimeout(120); await checkBubble('Boden x=' + x); }
  }
  // Fenster ganz oben (Katze nahe Bildschirmoberkante)
  // a) zu hohes Fenster darf keine Plattform sein
  await setWins([{ id: 'toohigh', z: 0, x: 300, y: 72, w: 700, h: 400, fg: true }]);
  report.tooHighIsPlatform = await p.evaluate(() => App.world.platforms.some(p => p.kind === 'window'));
  // b) Fenster knapp unter der erlaubten Höhe
  const minTop = await p.evaluate(() => Math.ceil(App.world.minTop()) + 1);
  await setWins([{ id: 'top', z: 0, x: 300, y: minTop, w: 700, h: 400, fg: true }]);
  for (const x of [320, 650, 980]) {
    await p.evaluate(x => { const c = App.cat; const pl = App.world.platforms.find(p => p.kind === 'window'); c.plan = []; c.plat = pl.id; c.x = x; c.y = pl.y; c.idle('sit', 30); App.say('Hallo von ganz oben!', 5000, true); }, x);
    for (let i = 0; i < 6; i++) { await p.waitForTimeout(120); await checkBubble('Fenster oben x=' + x); await checkInScreen('Fenster oben'); }
  }
  // während Jubeln (hüpft) und Animationen
  await p.evaluate(() => { App.react('cheer', { dur: 3 }); App.say('Juhu! Gewonnen!', 4000, true); });
  for (let i = 0; i < 15; i++) { await p.waitForTimeout(100); await checkBubble('Jubeln oben'); await checkInScreen('Jubeln oben'); }
  await p.screenshot({ path: OUT + '/t1_bubble_oben.png' });

  // 2) Fenster über die Katze schieben -> hervorlugen und hochklettern
  await setWins([]);
  await p.evaluate(() => { const c = App.cat; c.plan = []; c.plat = 'floor'; c.y = App.world.H; c.x = 700; c.idle('sit', 60); });
  await p.waitForTimeout(400);
  await setWins([{ id: 'cover', z: 0, x: 520, y: 380, w: 520, h: 520, fg: true }]);
  const seq = [];
  let climbed = false, peeked = false;
  for (let i = 0; i < 70; i++) {
    await p.waitForTimeout(150);
    const st = await p.evaluate(() => ({ state: App.cat.state, plat: App.cat.plat, x: Math.round(App.cat.x), y: Math.round(App.cat.y) }));
    seq.push(st.state);
    if (st.state === 'peek') peeked = true;
    if (st.plat && String(st.plat).startsWith('wcover')) { climbed = true; }
    if (i === 6 || i === 14 || i === 22) await p.screenshot({ path: OUT + `/t2_cover_${i}.png` });
    if (climbed && i > 25) break;
  }
  await p.screenshot({ path: OUT + '/t2_cover_end.png' });
  report.cover = { peeked, climbed, states: [...new Set(seq)] };

  // 3) Stresstest: zufällige Ereignisse, Fenster bewegen, prüfen ob sichtbar & fehlerfrei
  await p.evaluate(() => App.applySettings(Object.assign({}, SETTINGS, { bubbles: true })));
  for (let k = 0; k < 40; k++) {
    const wx = 200 + (k * 97) % 900, wy = 150 + (k * 53) % 400;
    await setWins([{ id: 'a', z: 0, x: wx, y: wy, w: 500, h: 360, fg: true }, { id: 'b', z: 1, x: 900, y: 260, w: 560, h: 420, fg: false }]);
    const ev = ['feed', 'treat', 'yarn', 'come', 'cuddle', 'sleep', 'wake'][k % 7];
    await p.evaluate((ev) => { App.onCommand({ cmd: ev }); App.onInput({ type: 'typing', count: 12 }); if (Math.random() < 0.3) App.gameEvent(['kill', 'death', 'victory'][Math.floor(Math.random() * 3)]); App.onCursor(400 + Math.random() * 800, 300 + Math.random() * 500); }, ev);
    for (let i = 0; i < 4; i++) { await p.waitForTimeout(110); await checkBubble('Stress ' + ev); await checkInScreen('Stress ' + ev); }
    const vis = await p.evaluate(() => { const c = App.cat; return { x: c.x, y: c.y, hidden: c.hidden, state: c.state }; });
    if (!vis.hidden && (vis.x < -150 || vis.x > 1750 || vis.y > 1000)) report.offscreen++;
  }
  await p.screenshot({ path: OUT + '/t3_stress.png' });

  console.log('Sprechblasen geprüft:', report.bubbleChecks, '| Überlappungen/außerhalb:', report.bubbleOverlaps.length);
  report.bubbleOverlaps.slice(0, 8).forEach(o => console.log('  ÜBERLAPPUNG', JSON.stringify(o)));
  console.log('Fenster drüber -> hervorgelugt:', report.cover.peeked, '| hochgeklettert:', report.cover.climbed, '| Zustände:', report.cover.states.join(','));
  console.log('Katze außerhalb des Bildschirms (Stichproben):', report.offscreen);
  console.log('Zu hohes Fenster als Plattform:', report.tooHighIsPlatform, '| Katze abgeschnitten:', report.cut.length);
  report.cut.slice(0, 6).forEach(o => console.log('  ABGESCHNITTEN', JSON.stringify(o)));
  console.log('JS-Fehler:', errors.length); errors.slice(0, 10).forEach(e => console.log('  ', e));
  await b.close();
  const fail = report.bubbleOverlaps.length || report.cut.length || report.tooHighIsPlatform || !report.cover.climbed || !report.cover.peeked || errors.length || report.offscreen;
  process.exit(fail ? 1 : 0);
})();

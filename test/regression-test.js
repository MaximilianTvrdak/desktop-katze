// Gezielte Tests für früher gefundene Fehler (damit sie nicht zurückkommen).
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  // Fehler 2: Layout, das sofort beim Start kommt, darf nicht verloren gehen
  await p.addInitScript(() => {
    const L = { bounds: { x: 0, y: 40, width: 1600, height: 860 }, workArea: { x: 0, y: 40, width: 1600, height: 860 }, displayBounds: { x: 0, y: 0, width: 1600, height: 900 }, gameMode: false };
    const handlers = {};
    window.katze = { on(ch, cb) { handlers[ch] = cb; if (ch === 'layout') setTimeout(() => cb(L), 0); }, send() {}, invoke(ch) { return Promise.resolve(ch === 'layout-get' ? L : ch === 'settings-get' ? null : null); } };
  });
  await p.goto('file://' + path.join(__dirname, '..', 'src', 'overlay.html'));
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });
  const res = {};
  res.layoutKept = await p.evaluate(() => !!(App.world.layout && App.world.layout.bounds.y === 40));
  // Fehler 4: nach dem Klettern nicht kurz auf den Boden zurückfallen
  res.climbNoSnap = await p.evaluate(async () => {
    App.onLayout({ bounds: { x: 0, y: 0, width: 1600, height: 900 }, workArea: { x: 0, y: 0, width: 1600, height: 900 }, displayBounds: { x: 0, y: 0, width: 1600, height: 900 }, gameMode: false });
    const c = App.cat; c.plan = []; c.plat = 'floor'; c.y = App.world.H; c.x = 700; c.idle('sit', 60);
    App.onWindows({ windows: [{ id: 'cv', z: 0, x: 520, y: 380, w: 520, h: 520, fg: true }], fg: null });
    let wasClimbing = false, snapped = false;
    for (let i = 0; i < 600; i++) { await new Promise(r => setTimeout(r, 30)); if (c.state === 'climb') wasClimbing = true; if (wasClimbing && c.state === 'jumpPrep' && Math.abs(c.y - App.world.H) < 2) snapped = true; if (String(c.plat).startsWith('wcv')) break; }
    return wasClimbing && !snapped && String(c.plat).startsWith('wcv');
  });
  // Fehler 5: Spähen am Rand unterbrochen -> darf nicht in der Luft hängen bleiben
  res.peekInterrupt = await p.evaluate(async () => {
    App.onWindows({ windows: [], fg: null });
    const c = App.cat; c.plan = []; c.hidden = false; c.plat = null; c.x = App.world.W; c.y = 450; c.dir = -1; c.set('peek', { dur: 0.3 });
    App.react('startled'); App.onCommand({ cmd: 'sleep' });
    await new Promise(r => setTimeout(r, 2500));
    return !!c.plat && Math.abs(c.y - (App.world.get(c.plat) || {}).y) < 2;
  });
  // Fehler 6: Napf verschwindet auch ohne Fressen irgendwann
  res.bowlExpires = await p.evaluate(async () => {
    App.onCommand({ cmd: 'feed' }); App.react('cheer', { dur: 0.5 });
    const bowl = App.props.find(x => x.type === 'bowl'); if (!bowl) return false;
    bowl.t = 61; await new Promise(r => setTimeout(r, 3500));
    return !App.props.includes(bowl);
  });
  console.log(JSON.stringify(res), '| JS-Fehler:', errors.length, errors.slice(0, 3).join(' ; '));
  await b.close();
  process.exit(Object.values(res).every(Boolean) && !errors.length ? 0 : 1);
})();

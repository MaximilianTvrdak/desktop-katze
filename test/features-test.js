// Test der neuen Fähigkeiten: Elemente erkennen & zwischen ihnen hüpfen, über Kanten schauen,
// Taskleiste schiebt hoch / verschwindet, Festkrallen oben beim Hochwerfen.
const { chromium } = require('playwright');
const path = require('path');
const OUT = process.argv[2] || '/tmp';
(async () => {
  const b = await chromium.launch();
  // Bildschirmfoto der nachgebauten Webseite
  const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await pg.goto('file://' + path.join(__dirname, 'fixtures', 'fake-page.html'));
  const shot = (await pg.screenshot({ type: 'png' })).toString('base64');
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'src', 'overlay.html'));
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });
  const r = {};
  r.ui = await p.evaluate(async (b64) => {
    document.body.style.background = `url(data:image/png;base64,${b64})`;
    App.onLayout({ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1080 }, displayBounds: { x: 0, y: 0, width: 1920, height: 1080 }, gameMode: false });
    const img = new Image(); await new Promise(res => { img.onload = res; img.src = 'data:image/png;base64,' + b64; });
    window.__img = img;
    App.dv.analyze(img);
    return App.world.uiPlatforms().length;
  }, shot);
  // 1) Hüpfen zwischen Elementen
  r.hop = await p.evaluate(async () => {
    const c = App.cat; c.plan = []; c.plat = 'floor'; c.y = App.world.floorY; c.x = 300; c.idle('sit', 1);
    const visited = new Set(); let jumps = 0, last = c.state;
    App.hopTour(5);
    for (let i = 0; i < 400; i++) {
      await new Promise(res => setTimeout(res, 40));
      if (i % 25 === 0) App.dv.analyze(window.__img);     // wie im echten Betrieb regelmäßig neu analysieren
      if (['sit', 'loaf', 'groom', 'decide', 'yawn', 'stretch'].includes(c.state) && !c.plan.length && i % 10 === 0) App.hopTour(3);   // wie decide(): neue Runde
      const pl = c.platform(); if (pl && pl.kind === 'ui' && c.state !== 'air') visited.add(pl.id);
      if (c.state === 'air' && last !== 'air') jumps++; last = c.state;
      if (visited.size >= 3 && i > 100) break;
    }
    return { visited: visited.size, jumps };
  });
  await p.screenshot({ path: OUT + '/f1_hop.png' });
  // 2) über die Kante schauen
  r.peek = await p.evaluate(async () => {
    const c = App.cat; const pl = App.world.uiPlatforms().sort((a, b) => a.y - b.y)[0];
    c.plan = []; c.plat = pl.id; c.y = pl.y; c.x = (pl.x1 + pl.x2) / 2; c.idle('sit', 1);
    App.peekOver();
    let crouchAtEdge = false;
    for (let i = 0; i < 150; i++) { await new Promise(res => setTimeout(res, 40)); if (c.state === 'crouch' && (Math.abs(c.x - pl.x1) < 30 || Math.abs(c.x - pl.x2) < 30)) { crouchAtEdge = true; break; } }
    return crouchAtEdge;
  });
  await p.screenshot({ path: OUT + '/f2_peek.png' });
  // 3) Taskleiste schiebt hoch und verschwindet wieder
  r.taskbar = await p.evaluate(async () => {
    const c = App.cat; App.world.setUi([]); c.plan = []; c.plat = 'floor'; c.y = App.world.floorY; c.x = 900; c.idle('sit', 30);
    await new Promise(res => setTimeout(res, 200));
    App.onTaskbar(1080 - 48);
    await new Promise(res => setTimeout(res, 60));
    const pushed = Math.abs(c.y - 1032) < 1, startled = c.state === 'startled';
    await new Promise(res => setTimeout(res, 1500));
    const sitsOnBar = c.plat === 'floor' && Math.abs(c.y - 1032) < 1;
    App.onTaskbar(null);
    await new Promise(res => setTimeout(res, 60));
    const falling = c.state === 'fall';
    await new Promise(res => setTimeout(res, 1200));
    return { pushed, startled, sitsOnBar, falling, backDown: Math.abs(c.y - 1080) < 1 };
  });
  // 4) Hochwerfen -> oben festkrallen -> loslassen
  r.grab = await p.evaluate(async () => {
    const c = App.cat; c.plan = []; c.x = 800; c.y = 400; c.pickUp(); c.holdAt(800, 400); c.drop(0, -1400);
    let hung = false;
    for (let i = 0; i < 60; i++) { await new Promise(res => setTimeout(res, 30)); if (c.state === 'hang' && c.d.top) { hung = true; break; } }
    const top = c.visibleRect();
    await new Promise(res => setTimeout(res, 3500));
    return { hung, visibleAtTop: !!top && top.y >= -1, landed: c.plat === 'floor' };
  });
  await p.screenshot({ path: OUT + '/f3_end.png' });
  r.lines = await p.evaluate(() => new Set(Array.from({ length: 30 }, () => App.chatterLine())).size);
  console.log(JSON.stringify(r), '| JS-Fehler:', errors.length, errors.slice(0, 3).join(' ; '));
  const ok = r.ui >= 5 && r.hop.visited >= 2 && r.peek && r.taskbar.pushed && r.taskbar.startled && r.taskbar.sitsOnBar && r.taskbar.falling && r.taskbar.backDown && r.grab.hung && r.grab.visibleAtTop && r.grab.landed && r.lines >= 10 && !errors.length;
  console.log(ok ? 'ALLES OK' : 'FEHLER');
  await b.close(); process.exit(ok ? 0 : 1);
})();

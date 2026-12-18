// Test der Desktop-Erkennung an einer nachgebauten Webseite
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'fixtures', process.argv[3] || 'fake-page.html'));
  const png = await p.screenshot({ type: 'png' }); require('fs').writeFileSync('/tmp/claude-0/s/806331514460/scratchpad/fake.png', png);
  const q = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await q.setContent('<html><body style="margin:0"><canvas id="o" width="1920" height="1080"></canvas></body></html>');
  await q.addScriptTag({ path: path.join(__dirname, '..', 'src', 'desktop-vision.js') });
  const res = await q.evaluate(async (b64) => {
    const img = new Image(); await new Promise(r => { img.onload = r; img.src = 'data:image/png;base64,' + b64; });
    const dv = new DesktopVision({ layout: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, displayBounds: { x: 0, y: 0, width: 1920, height: 1080 } }), limits: () => ({ minTop: 140, floor: 1080 }) });
    const t0 = performance.now(); const out = dv.analyze(img); const ms = performance.now() - t0;
    const o = document.getElementById('o').getContext('2d'); o.drawImage(img, 0, 0);
    o.lineWidth = 4; o.strokeStyle = '#ff0033';
    for (const p of out) { o.beginPath(); o.moveTo(p.x1, p.y); o.lineTo(p.x2, p.y); o.stroke(); }
    return { ms: Math.round(ms), plats: out.map(p => [Math.round(p.x1), Math.round(p.x2), Math.round(p.y)]) };
  }, png.toString('base64'));
  await q.screenshot({ path: process.argv[2] || '/tmp/dv.png' });
  console.log('Analysezeit', res.ms, 'ms | Plattformen:', res.plats.length);
  console.log(JSON.stringify(res.plats.sort((a, b) => a[2] - b[2])));
  await b.close();
})();

// Automatische Prüfung: Accessoires dürfen weder Augen/Maul verdecken noch abgeschnitten werden.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + __dirname + '/acc-check.html?poses=sit');
  await p.waitForFunction(() => document.body.dataset.ready === '1');
  const res = await p.evaluate(async () => {
    const M = CAT_MANIFEST, A = Accessories, AN = CAT_ANCHORS, problems = [];
    const looks = [];
    for (const k in A.HATS) looks.push({ hat: k });
    for (const k in A.NECKS) looks.push({ neck: k });
    for (const k in A.FACES) looks.push({ face: k });
    looks.push({ phones: 'kopfhoerer' }, { phones: 'headset' });
    let checked = 0;
    for (const skin of Object.keys(M.skins)) {
      for (const pose of Object.keys(AN)) {
        const m = M.skins[skin].poses[pose]; if (!m) { problems.push(`${skin}/${pose}: Bild fehlt`); continue; }
        const img = new Image(); await new Promise(r => { img.onload = r; img.src = m.src; });
        const base = document.createElement('canvas'); base.width = m.w + 12; base.height = m.h + 16;
        const bx = base.getContext('2d'); bx.drawImage(img, 6, 14);
        const bd = bx.getImageData(0, 0, base.width, base.height).data;
        const a = AN[pose];
        for (const l of looks) {
          const look = Object.assign({ hat: 'keins', face: 'keine', neck: 'keins' }, l);
          const f = A.compose({ img, meta: m }, pose, skin + '_t', look);
          checked++;
          if (!f) continue;
          const c = f.img, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          const W = c.width, H = c.height;
          // 1) abgeschnitten? Accessoire-Pixel am Rand
          for (let x = 0; x < W; x++) if (d[(x) * 4 + 3] || d[((H - 1) * W + x) * 4 + 3]) { problems.push(`${skin}/${pose}/${JSON.stringify(l)}: abgeschnitten (oben/unten)`); break; }
          for (let y = 0; y < H; y++) if (d[(y * W) * 4 + 3] || d[(y * W + W - 1) * 4 + 3]) { problems.push(`${skin}/${pose}/${JSON.stringify(l)}: abgeschnitten (seitlich)`); break; }
          // 2) Augen bzw. Maul verdeckt? (nur Hut/Hals/Kopfhörer – Brillen dürfen auf die Augen)
          if (!l.face && a.eyes) {
            const ex = Math.round(a.eyes[0]) + 6, ey = Math.round(a.eyes[1]) + 14;
            const half = a.w >= 19 ? 7 : 4;
            let diff = 0;
            for (let y = ey - 2; y <= ey + 5; y++) for (let x = ex - half; x <= ex + half; x++) {
              const i = (y * W + x) * 4; if (d[i] !== bd[i] || d[i + 1] !== bd[i + 1] || d[i + 2] !== bd[i + 2]) diff++;
            }
            if (diff > 2) problems.push(`${skin}/${pose}/${JSON.stringify(l)}: verdeckt Gesicht (${diff} Pixel)`);
          }
        }
      }
    }
    return { checked, problems };
  });
  console.log(`Geprüft: ${res.checked} Kombinationen`);
  const uniq = [...new Set(res.problems.map(s => s.replace(/^[a-z]+\//, '*/')))];
  console.log(uniq.length ? 'PROBLEME:\n' + uniq.join('\n') : 'Keine Probleme gefunden.');
  await b.close();
  process.exit(uniq.length ? 1 : 0);
})();

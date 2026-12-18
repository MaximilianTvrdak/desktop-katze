/* =========================================================================
   Accessoires in Pixel Art (Kopf, Gesicht, Hals)
   Gezeichnet in Sprite-Pixeln relativ zu den Ankerpunkten (assets/cats/anchors.js).
   ========================================================================= */
(function (G) {
  'use strict';
  const O = '#2a1a14';  // Kontur

  // Raster-Sprites: Zeichen -> Farbe, '.' = leer
  const HATS = {
    weihnacht: { name: 'Weihnachtsmütze', ox: 0, rows: [
      '..........oooo.',
      '.........owwwwo',
      '.......ooowwwwo',
      '......orrroooo.',
      '.....orrrrdo...',
      '....orrrrrrdo..',
      '...orrrrrrrrdo.',
      '..orrrrrrrrrrdo',
      '.owwwwwwwwwwwwwo',
      'owwwwgwwwwgwwwwwo',
      '.ooooooooooooooo.'
    ], pal: { r: '#e0323c', d: '#a8202a', w: '#ffffff', g: '#d8dce4' } },
    krone: { name: 'Krone', rows: [
      '.o...o...o.',
      'oyo.oyo.oyo',
      'oyhooyhooyo',
      'oyyyyryyyyo',
      'oyhyyyyyhyo',
      'oyyyyyyyyyo',
      '.ooooooooo.'
    ], pal: { y: '#f6c235', h: '#fff2a8', r: '#e8304a' } },
    party: { name: 'Partyhut', rows: [
      '....yy....',
      '....oo....',
      '...obbo...',
      '...opbo...',
      '..obbpbo..',
      '..oypbbo..',
      '.obbpbybo.',
      '.opbbpbbo.',
      'obybbpbbbo',
      'oooooooooo'
    ], pal: { b: '#5ab0ff', p: '#ff5a9a', y: '#ffd840' } },
    zauberer: { name: 'Zauberhut', rows: [
      '...........oo..',
      '..........opo..',
      '.........oppo..',
      '........opppo..',
      '.......oppypo..',
      '......opppppo..',
      '.....oppppppo..',
      '....oppppyppo..',
      '...opppppppppo.',
      'ooooooooooooooooo',
      'oddddddddddddddo.',
      '.ooooooooooooooo.'
    ], pal: { p: '#6a48c8', y: '#ffd848', d: '#4a2e9a' } },
    beanie: { name: 'Mütze', rows: [
      '......ooo......',
      '.....owwwo.....',
      '....ooooooo....',
      '...obbbbbbbo...',
      '..obbbbbbbbbo..',
      '.obbbbbbbbbbbo.',
      'oscscscscscscso',
      'oscscscscscscso',
      '.ooooooooooooo.'
    ], pal: { b: '#3c8ad8', s: '#2a66b0', c: '#5aa4ee', w: '#ffffff' } },
    cap: { name: 'Basecap', ox: 3, rows: [
      '...ooooooo.......',
      '..orrrwrrro......',
      '.orrrrrrrrro.....',
      'orrrrrrrrrrrooooo',
      'odddddddddddddddo',
      '.ooooooooooooooo.'
    ], pal: { r: '#e03a3a', d: '#a82424', w: '#ffffff' } },
    schleife: { name: 'Schleife', side: true, rows: [
      'oo...oo',
      'opo.opo',
      'oppoppo',
      'oppdppo',
      'oppoppo',
      'opo.opo',
      'oo...oo'
    ], pal: { p: '#ff6fa8', d: '#c83c7c' } },
    blume: { name: 'Blume', side: true, rows: [
      '..ooo..',
      '.owwwo.',
      'owwywwo',
      'owyyywo',
      'owwywwo',
      '.owwwo.',
      '..ooo..'
    ], pal: { w: '#ffffff', y: '#f8c830' } },
    kranz: { name: 'Blumenkranz', rows: [
      '.ooo..ooo..ooo..ooo.',
      'oppoggoyyoggobbogppo',
      'oppoggoyyoggobbogppo',
      '.ooo..ooo..ooo..ooo.'
    ], pal: { p: '#ff7aa8', y: '#ffd848', b: '#7ac4ff', g: '#5cc05a' } }
  };

  const NECKS = {
    rot: { name: 'Halsband rot + Glöckchen', band: '#d83a3a', bell: '#f4c83c' },
    blau: { name: 'Halsband blau + Glöckchen', band: '#3a6ad8', bell: '#f4c83c' },
    rosa: { name: 'Halsband rosa + Herz', band: '#f07aa8', heart: '#ff3a6a' },
    gruen: { name: 'Halsband grün + Glöckchen', band: '#36a860', bell: '#f4c83c' },
    schal: { name: 'Schal (Adventurer)', scarf: '#d8343a', dark: '#a01e28' },
    schal2: { name: 'Schal grün', scarf: '#2f9a5a', dark: '#1d6e3c' },
    halstuch: { name: 'Halstuch', bandana: '#e0443c', dot: '#ffffff' },
    fliege: { name: 'Fliege', bow: '#2a2a34', hi: '#5a5a6a' }
  };

  const FACES = {
    brille: { name: 'Brille', frame: '#1e1e26', lens: 'rgba(180,220,255,0.35)' },
    sonne: { name: 'Sonnenbrille', frame: '#111118', lens: '#262638', glint: '#8a8ab4' },
    herz: { name: 'Herzbrille', frame: '#c81e4a', lens: 'rgba(255,90,140,0.75)', heart: true }
  };

  const EXTRA = { kopfhoerer: { name: 'Kopfhörer' }, headset: { name: 'Gaming-Headset' } };

  function seasonalHat(d) {
    d = d || new Date();
    const m = d.getMonth() + 1, day = d.getDate();
    if ((m === 12 && day === 31) || (m === 1 && day === 1)) return 'party';
    if (m === 12 || (m === 1 && day <= 6)) return 'weihnacht';
    if (m === 10 && day >= 24) return 'zauberer';
    if (m === 2 && day === 14) return 'schleife';
    return null;
  }

  // ---------------------------------------------------------------- Zeichnen
  function grid(ctx, spr, x0, y0) {
    spr.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        ctx.fillStyle = ch === 'o' ? O : spr.pal[ch];
        if (!ctx.fillStyle) continue;
        ctx.fillRect(x0 + x, y0 + y, 1, 1);
      }
    });
  }

  function drawHat(ctx, id, a) {
    const s = HATS[id]; if (!s || !a.top) return;
    const w = Math.max(...s.rows.map(r => r.length)), h = s.rows.length;
    if (s.side) {
      // Schleife / Blume: am rechten Ohr (Blickrichtung)
      grid(ctx, s, Math.round(a.top[0] + a.w * 0.32 - w / 2), Math.round(a.top[1] - h / 2 - 1));
      return;
    }
    const x = Math.round(a.top[0] - w / 2 + (s.ox || 0) * (a.w < 18 ? 0.5 : 1));
    const y = Math.round(a.top[1] - h + 3);
    grid(ctx, s, x, y);
  }

  function drawFace(ctx, id, a) {
    const f = FACES[id]; if (!f || !a.eyes) return;
    const front = a.w >= 19;
    const half = front ? 6 : 4;          // Abstand Augenmitte -> Glas
    const cx = Math.round(a.eyes[0]), cy = Math.round(a.eyes[1]);
    const lw = front ? 5 : 4, lh = 4;
    for (const s of front ? [-1, 1] : [1, -1]) {
      const lx = cx + s * half - Math.floor(lw / 2), ly = cy - 2;
      if (!front && s === -1) { // Seitenansicht: hinteres Glas schmaler
        ctx.fillStyle = f.frame; ctx.fillRect(lx + 2, ly, 2, lh); continue;
      }
      ctx.fillStyle = f.frame;
      ctx.fillRect(lx + 1, ly - 1, lw - 2, 1); ctx.fillRect(lx + 1, ly + lh, lw - 2, 1);
      ctx.fillRect(lx, ly, 1, lh); ctx.fillRect(lx + lw - 1, ly, 1, lh);
      ctx.fillStyle = f.lens; ctx.fillRect(lx + 1, ly, lw - 2, lh);
      if (f.glint) { ctx.fillStyle = f.glint; ctx.fillRect(lx + 1, ly, 1, 1); }
      if (f.heart) { ctx.fillStyle = '#ff2a6a'; ctx.fillRect(lx + 1, ly + 1, lw - 2, 2); ctx.fillRect(lx + 2, ly + 3, 1, 1); }
    }
    // Steg
    ctx.fillStyle = f.frame;
    if (front) ctx.fillRect(cx - half + Math.ceil(lw / 2), cy - 2, 2 * half - lw + 1, 1);
    // Bügel
    ctx.fillRect(cx - half - Math.floor(lw / 2) - 2, cy - 2, 2, 1);
    if (front) ctx.fillRect(cx + half + Math.ceil(lw / 2), cy - 2, 2, 1);
  }

  // Form aus Einzelpixeln mit automatischer 1px-Kontur zeichnen
  function paintShape(ctx, pix, outline) {
    const keyOf = (x, y) => x + ',' + y;
    const map = new Map();
    for (const [x, y, c] of pix) map.set(keyOf(x, y), [x, y, c]);
    if (outline !== false) {
      ctx.fillStyle = O;
      for (const [x, y] of map.values()) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!map.has(keyOf(x + dx, y + dy))) ctx.fillRect(x + dx, y + dy, 1, 1);
      }
    }
    for (const [x, y, c] of map.values()) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); }
  }

  const FLY = /^(run_|jump_takeoff|jump_fly|jump_fall)/;

  function drawNeck(ctx, id, a, pose) {
    const n = NECKS[id]; if (!n || !a.neck) return;
    const cx = Math.round(a.neck[0]), cy = Math.round(a.neck[1]);
    const front = a.w >= 19;
    const pix = [];
    const add = (x, y, c) => pix.push([cx + x, cy + y, c]);
    const main = n.scarf || n.bandana || n.band || n.bow;
    const dark = n.dark || shade(main, 0.72), light = shade(main, 1.25);

    if (n.bow) {                     // Fliege
      for (const [x, y] of [[-4, 1], [-4, 2], [-4, 3], [-3, 1], [-3, 2], [-3, 3], [-2, 2], [4, 1], [4, 2], [4, 3], [3, 1], [3, 2], [3, 3], [2, 2], [-1, 2], [1, 2]]) add(x, y, n.bow);
      add(0, 2, n.hi); add(-3, 1, n.hi); add(3, 1, n.hi);
      paintShape(ctx, pix); return;
    }

    if (front) {
      const half = Math.max(6, Math.round(a.w * 0.36));
      const off = x => Math.round(1.2 * (1 - (x / half) * (x / half)));   // U-Bogen
      const rows = n.scarf ? 2 : 1;
      for (let x = -half; x <= half; x++) {
        const y0 = off(x);
        add(x, y0, (x + half) % 4 === 1 ? light : main);
        if (rows > 1) add(x, y0 + 1, (x % 3 === 0) ? dark : main);
      }
      if (n.scarf) {
        // Knoten rechts + zwei Enden mit Fransen
        const kx = Math.round(half * 0.45);
        for (const [x, y] of [[kx - 1, 2], [kx, 2], [kx + 1, 2], [kx - 1, 3], [kx, 3], [kx + 1, 3]]) add(x, y, dark);
        for (let k = 0; k < 6; k++) { add(kx - 1, 4 + k, k % 2 ? main : dark); add(kx, 4 + k, main); }
        add(kx - 1, 10, light); add(kx, 10, main);
        for (let k = 0; k < 5; k++) { add(kx + 1 + Math.floor(k / 2), 4 + k, main); add(kx + 2 + Math.floor(k / 2), 4 + k, k % 2 ? dark : main); }
        add(kx + 3, 9, light);
      } else if (n.bandana) {
        const h = Math.max(4, Math.round(half * 0.6));
        for (let r = 0; r < h; r++) for (let x = -h + r + 1; x <= h - r - 1; x++) add(x, 2 + r, ((x + r) % 3 === 0) ? n.dot : main);
      } else if (n.heart) {
        for (const [x, y] of [[-2, 2], [-1, 2], [1, 2], [2, 2], [-2, 3], [-1, 3], [0, 3], [1, 3], [2, 3], [-1, 4], [0, 4], [1, 4], [0, 5]]) add(x, y, n.heart);
        add(-1, 2, '#ffd0dc');
      } else {
        for (const [x, y, c] of [[-1, 2, n.bell], [0, 2, '#fff4b8'], [1, 2, n.bell], [-1, 3, n.bell], [0, 3, n.bell], [1, 3, n.bell], [0, 4, '#8a6a10']]) add(x, y, c);
      }
      paintShape(ctx, pix);
      return;
    }

    // Seitenansicht: schräges Band um den Hals, Ende weht nach hinten
    const fly = FLY.test(pose || '');
    for (let t = 0; t <= 5; t++) {
      const x = -3 + t, y = Math.round(t * 0.35);
      add(x, y, t === 4 ? light : main);
      if (n.scarf) add(x, y + 1, t % 2 ? dark : main);
    }
    if (n.scarf) {
      if (fly) { for (let k = 0; k < 7; k++) { const y = 1 + Math.round(Math.sin(k * 0.9) * 0.8); add(-4 - k, y, k % 2 ? dark : main); add(-4 - k, y + 1, main); } add(-11, 1, light); }
      else { for (let k = 0; k < 6; k++) { add(-3 - Math.floor(k / 3), 2 + k, k % 2 ? dark : main); add(-2 - Math.floor(k / 3), 2 + k, main); } add(-4, 8, light); }
    } else if (n.bandana) {
      for (const [x, y] of [[0, 2], [1, 2], [2, 2], [1, 3], [2, 3], [2, 4]]) add(x, y, main);
      add(1, 2, n.dot);
    } else if (n.heart) {
      for (const [x, y] of [[1, 2], [3, 2], [1, 3], [2, 3], [3, 3], [2, 4]]) add(x, y, n.heart);
    } else {
      for (const [x, y, c] of [[1, 2, n.bell], [2, 2, '#fff4b8'], [1, 3, n.bell], [2, 3, n.bell]]) add(x, y, c);
    }
    paintShape(ctx, pix);
  }

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = v => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))).toString(16).padStart(2, '0');
    return '#' + f((n >> 16) & 255) + f((n >> 8) & 255) + f(n & 255);
  }

  function drawPhones(ctx, kind, a) {
    if (!a.top) return;
    const cx = Math.round(a.top[0]), ty = Math.round(a.top[1]);
    const band = kind === 'headset' ? '#2a2a34' : '#3a3a48', cup = kind === 'headset' ? '#36d07a' : '#ff4a7a';
    const front = a.w >= 19;
    const pix = [];
    const add = (x, y, c) => pix.push([x, y, c]);
    if (front) {
      const half = Math.round(a.w / 2) + 1;
      for (let x = -half + 2; x <= half - 2; x++) add(cx + x, ty - 4 + Math.round(Math.pow(Math.abs(x) / half, 2) * 4), band);
      for (const s of [-1, 1]) {
        const x0 = cx + s * half - (s < 0 ? 2 : 1);
        for (let y = 0; y < 6; y++) for (let x = 0; x < 3; x++) add(x0 + x, ty + 2 + y, x === 0 && y < 2 ? '#ffffff' : cup);
      }
      if (kind === 'headset') { const mx = cx + half; for (let k = 0; k < 4; k++) add(mx, ty + 8 + k, band); add(mx - 1, ty + 12, '#777777'); add(mx - 1, ty + 11, '#777777'); }
    } else {
      // Seitenansicht: Bügel über den Kopf, nur die hintere Muschel (nicht vor dem Gesicht)
      const half = Math.round(a.w / 2);
      for (let x = -half + 1; x <= 1; x++) add(cx + x, ty - 3 + Math.round(Math.pow(Math.abs(x + half / 2) / half, 2) * 3), band);
      const x0 = cx - half + 1;
      for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) add(x0 + x, ty + 1 + y, x === 0 && y < 2 ? '#ffffff' : cup);
    }
    paintShape(ctx, pix);
  }

  // ---------------------------------------------------------------- Zusammensetzen (mit Cache)
  const PAD = { top: 14, side: 6, bottom: 2 };
  const cache = new Map();

  /**
   * Liefert ein Canvas mit Katze + Accessoires und die neuen Maße.
   * look = {hat, face, neck, phones}
   */
  function compose(frame, pose, skin, look) {
    const a = (G.CAT_ANCHORS || {})[pose];
    let hat = look.hat === 'auto' ? seasonalHat() : look.hat;
    const want = a && ((hat && hat !== 'keins' && HATS[hat]) || (look.face && FACES[look.face]) || (look.neck && NECKS[look.neck]) || look.phones);
    if (!want) return null;
    const key = skin + '|' + pose + '|' + hat + '|' + look.face + '|' + look.neck + '|' + (look.phones || '');
    let c = cache.get(key);
    if (c) return c;
    const m = frame.meta;
    const cv = document.createElement('canvas');
    cv.width = m.w + PAD.side * 2; cv.height = m.h + PAD.top + PAD.bottom;
    const x = cv.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(frame.img, PAD.side, PAD.top);
    x.save(); x.translate(PAD.side, PAD.top);
    if (look.neck && look.neck !== 'keins') drawNeck(x, look.neck, a, pose);
    if (look.face && look.face !== 'keine') drawFace(x, look.face, a);
    if (look.phones) drawPhones(x, look.phones, a);
    else if (hat && hat !== 'keins') drawHat(x, hat, a);
    x.restore();
    // Alpha-Maske für Treffer-Test
    const d = x.getImageData(0, 0, cv.width, cv.height).data;
    const alpha = new Uint8Array(cv.width * cv.height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = d[i * 4 + 3] > 20 ? 1 : 0;
    c = {
      img: cv, alpha,
      meta: Object.assign({}, m, { w: cv.width, h: cv.height, ax: m.ax + PAD.side, ay: m.ay + PAD.top, padTop: PAD.top })
    };
    if (cache.size > 400) cache.clear();
    cache.set(key, c);
    return c;
  }

  G.Accessories = { HATS, NECKS, FACES, EXTRA, compose, seasonalHat, clearCache: () => cache.clear() };
})(window);

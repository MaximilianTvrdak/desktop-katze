/* =========================================================================
   Desktop-Katze – Overlay-Logik
   Verbindet Katze, Welt, Maus, Sensoren, Reaktionen, Spielzeug und Spiel-Modus.
   ========================================================================= */
(function (G) {
  'use strict';
  const { rnd, pick, clamp } = G.CatUtil;

  // ------------------------------------------------------------------ Brücke
  const api = window.katze || { on() {}, send() {}, invoke: () => Promise.resolve(null) };
  const DEFAULTS = {
    skin: 'ginger', name: 'Mimi', size: 1.5, activity: 'normal', bubbles: true, sounds: false,
    look: { hat: 'auto', face: 'keine', neck: 'keins' },
    features: { desktopVision: true, windows: true, game: true, vision: true, input: true, downloads: true, clipboard: true, breaks: true, hideFullscreen: false }
  };
  let SET = JSON.parse(JSON.stringify(DEFAULTS));
  G.SETTINGS = SET;

  // ------------------------------------------------------------------ Grundgerüst
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const bubbleEl = document.getElementById('bubble');
  const flashEl = document.getElementById('flash');
  let dpr = window.devicePixelRatio || 1;
  const world = new G.World();
  const sprites = {};
  const fx = new G.FX.Particles();
  let cat = null;
  const props = [];
  const cursor = { x: -9999, y: -9999, t: 0, hist: [] };
  let layout = null;
  let interactive = false;
  let userIdle = 0;
  let lastFg = null;
  const cool = {};
  const cd = (k, sec) => { const n = performance.now() / 1000; if ((cool[k] || -1e9) + sec > n) return false; cool[k] = n; return true; };
  const actMul = () => SET.activity === 'ruhig' ? 0.5 : SET.activity === 'verspielt' ? 1.8 : 1;

  function resize() {
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    if (!layout) { world.W = window.innerWidth; world.H = window.innerHeight; world.rebuild(); }
  }
  window.addEventListener('resize', resize);
  resize();

  // ------------------------------------------------------------------ Sprites laden
  function loadSprites() {
    const M = G.CAT_MANIFEST, jobs = [];
    for (const sk of Object.keys(M.skins)) {
      sprites[sk] = {};
      for (const [pose, meta] of Object.entries(M.skins[sk].poses)) {
        const img = new Image();
        const entry = { img, meta, alpha: null };
        sprites[sk][pose] = entry;
        jobs.push(new Promise(res => {
          img.onload = () => {
            const c = document.createElement('canvas'); c.width = meta.w; c.height = meta.h;
            const x = c.getContext('2d'); x.drawImage(img, 0, 0);
            const d = x.getImageData(0, 0, meta.w, meta.h).data;
            const a = new Uint8Array(meta.w * meta.h);
            for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 20 ? 1 : 0;
            entry.alpha = a; res();
          };
          img.onerror = res;
          img.src = meta.src;
        }));
      }
    }
    return Promise.all(jobs);
  }

  // ------------------------------------------------------------------ Sprechblase
  const bubble = { text: '', until: 0, side: false };
  function say(text, dur, force) {
    if (!SET.bubbles && !force) return;
    bubble.text = text; bubble.until = performance.now() + (dur || 3200);
    bubbleEl.textContent = text;
    bubbleEl.classList.add('show');
  }
  // Position: nie über der Katze. Erst oberhalb, sonst seitlich, immer im Bildschirm.
  function placeBubble() {
    if (!bubble.text) return;
    if (performance.now() > bubble.until || !cat || cat.hidden) { bubbleEl.classList.remove('show'); bubble.text = ''; return; }
    const r = cat.visibleRect(); if (!r) return;
    const W = window.innerWidth, H = window.innerHeight;
    const bw = bubbleEl.offsetWidth, bh = bubbleEl.offsetHeight;
    const gap = 16, margin = 6;
    // Katzenrechteck großzügig (Hüpfen/Wackeln)
    const R = { x: r.x - 4, y: r.y - 6 - Math.abs(cat.bob || 0) * cat.S, w: r.w + 8, h: r.h + 10 };
    const head = cat.headPos();
    let left = clamp(head.x - bw / 2, margin, W - bw - margin);
    let top = R.y - bh - gap, mode = 'top';
    if (top < margin) {
      mode = 'side';
      top = clamp(R.y + R.h / 2 - bh / 2, margin, H - bh - margin);
      left = R.x + R.w + gap;
      if (left + bw > W - margin) left = R.x - bw - gap;
      if (left < margin) { left = clamp(head.x - bw / 2, margin, W - bw - margin); top = R.y + R.h + gap; mode = 'below'; }
    }
    bubbleEl.style.left = Math.round(left) + 'px';
    bubbleEl.style.top = Math.round(top) + 'px';
    bubbleEl.style.setProperty('--tail', clamp(head.x - left - 8, 10, bw - 26) + 'px');
    bubbleEl.dataset.mode = mode;
    bubbleEl.style.setProperty('--tailshow', mode === 'top' ? '1' : '0');
    bubbleEl.classList.toggle('notail', mode !== 'top');
  }

  // ------------------------------------------------------------------ Partikel-Helfer
  function emit(name, n, opts) {
    if (!cat) return;
    const h = cat.headPos();
    for (let i = 0; i < (n || 1); i++) fx.add(Object.assign({ sprite: name, x: h.x + rnd(-14, 14), y: h.y + rnd(-6, 4), vx: rnd(-20, 20), vy: rnd(-55, -35), life: rnd(1.2, 1.8), scale: 0.6 }, opts || {}));
  }
  function flash() { flashEl.classList.add('on'); setTimeout(() => flashEl.classList.remove('on'), 60); }

  // ------------------------------------------------------------------ Reaktionen
  function react(kind, opts) {
    opts = opts || {};
    if (!cat || cat.held) return;
    if (cat.state === 'peek' || cat.state === 'offscreen') return;   // am Bildschirmrand nicht unterbrechen
    const keep = cat.plat;
    if (cat.isAirborne()) return;          // nicht mitten im Sprung unterbrechen
    escaping = null;
    cat.plan = []; cat.after = null; cat.onDone = null;
    switch (kind) {
      case 'cheer': cat.set('cheer', { dur: opts.dur || 2.4 }); emit('heart', 3); emit('spark', 3, { vx: rnd(-60, 60) }); break;
      case 'grumpy': cat.set('grumpy', { dur: opts.dur || 3 }); emit('steam', 2, { vy: -30 }); break;
      case 'hiss': cat.set('hiss', { dur: opts.dur || 1.8 }); emit('anger', 1); if (G.Sound) G.Sound.play('hiss'); break;
      case 'startled': cat.set('startled', { dur: 0.7 }); emit('excl', 1); break;
      case 'purr': cat.set('sit', { dur: opts.dur || 3, purr: true }); emit('heart', 2); break;
      case 'confused': cat.set('sit', { dur: 2.5 }); emit('quest', 1); break;
      case 'yawn': cat.idle('yawn'); break;
      case 'stretch': cat.idle('stretch'); break;
    }
    cat.plat = keep;
    cat.onDone = opts.then || null;
  }

  // ------------------------------------------------------------------ Gehirn: was als Nächstes?
  function fgPlat() { return world.fgPlatform(); }
  function randomPlatform() {
    const ws = world.windowPlatforms();
    return ws.length ? pick(ws) : null;
  }
  // Sitzplätze in der Nähe (Fensterkanten, erkannte Elemente), nach Entfernung sortiert
  function perchesNear(maxDist) {
    const cur = cat.platform();
    const cx = cat.x, cy = cat.y;
    return world.perches().filter(p => !cur || p.id !== cur.id).map(p => {
      const px = clamp(cx, p.x1, p.x2);
      return { p, d: Math.hypot(px - cx, (p.y - cy) * 1.3) };
    }).filter(o => o.d < (maxDist || 1e9)).sort((a, b) => a.d - b.d).map(o => o.p);
  }
  // von Element zu Element hüpfen
  function hopTour(n) {
    // erst nahe Ziele, sonst auch weit entfernte (großer Sprung vom Boden)
    let near = perchesNear(650);
    if (!near.length) near = perchesNear(1e9).slice(0, 4);
    if (!near.length) return cat.idle('sit');
    const target = near[Math.floor(Math.random() * Math.min(4, near.length))];
    const tx = rnd(target.x1 + 18, target.x2 - 18);
    const ok = cat.goTo(target.id, tx, () => {
      if (n > 1 && Math.random() < 0.85) { cat.set('sit', { dur: rnd(0.6, 1.6) }); cat.onDone = () => hopTour(n - 1); }
      else { cat.idle(pick(['sit', 'loaf', 'groom', 'sit'])); if (Math.random() < 0.35) say(pick(['Hopp!', 'Gelandet!', 'Schöne Aussicht!', 'Ich bin oben!'])); }
    }, Math.random() < 0.3);
    if (!ok) cat.idle('sit');
  }
  // an die Kante gehen und hinunterschauen
  function peekOver() {
    const p = cat.platform();
    if (!p || p.kind === 'floor') return cat.idle('sit');
    const right = (p.x2 - cat.x) < (cat.x - p.x1);
    const ex = right ? p.x2 - 12 : p.x1 + 12;
    cat.goTo(p.id, ex, () => {
      cat.dir = right ? 1 : -1;
      cat.set('crouch', { dur: rnd(1.4, 2.4), wiggle: Math.random() < 0.5 });
      if (Math.random() < 0.5) say(pick(['Was ist da unten?', 'Ganz schön hoch …', 'Soll ich springen?']));
      cat.onDone = () => {
        if (Math.random() < 0.55) {
          const below = world.surfaceBelow(clamp(ex + cat.dir * 70, 10, world.W - 10), p.y + 2, p.y + 2);
          cat.prepareJump(below.id, clamp(ex + cat.dir * 70, below.x1 + 14, below.x2 - 14));
        } else { cat.dir = -cat.dir; cat.idle('sit', rnd(3, 6)); }
      };
    });
  }
  // kleine Spiel- und Idle-Animationen
  function spinChase() { cat.set('spin', { dur: rnd(1.2, 2), k: 0 }); cat.onDone = () => { emit(Math.random() < 0.5 ? 'quest' : 'spark', 1); cat.idle('sit', rnd(2, 4)); if (Math.random() < 0.4) say(pick(['Mir ist schwindelig …', 'Fast hätte ich ihn!', 'Mein Schwanz ist schneller als ich!'])); }; }
  function lookAround(k) {
    cat.set('sit', { dur: rnd(0.9, 1.6), tail: false });
    cat.onDone = () => { cat.dir = -cat.dir; if ((k || 0) < 3) lookAround((k || 0) + 1); else cat.idle('sit', 2); };
  }
  function rollOver() { cat.set('belly', { dur: rnd(2.5, 4) }); emit('heart', 1, { scale: 0.5 }); cat.onDone = () => cat.idle(pick(['loaf', 'groom'])); }
  function pounceNothing() {
    const p = cat.platform() || world.floor;
    cat.set('crouch', { dur: rnd(0.8, 1.4), wiggle: true });
    cat.onDone = () => cat.prepareJump(p.id, clamp(cat.x + cat.dir * rnd(40, 90), p.x1 + 12, p.x2 - 12), true);
  }
  function watchCursor() {
    cat.dir = cursor.x > cat.x ? 1 : -1;
    cat.set('sit', { dur: rnd(3, 6), tail: true });
    cat.onDone = () => { if (Math.abs(cursor.x - cat.x) < 160 && Math.abs(cursor.y - cat.y) < 160) { cat.set('swat', { dur: 1 }); } else cat.idle('sit', 2); };
  }

  function decide() {
    if (!cat) return;
    const gm = layout && layout.gameMode;
    if (gm) return gameDecide();
    const m = actMul();
    const hr = new Date().getHours();
    const night = hr >= 23 || hr < 6;
    if (userIdle > 300) return goRest('sleep');
    if (userIdle > 120) return goRest('loaf');
    const cur = cat.platform() || world.floor;
    const high = cur.kind !== 'floor';
    const perches = world.perches();
    const opts = [];
    const add = (w, f) => { if (w > 0) opts.push([w, f]); };
    add(2.2 * m, () => { // herumlaufen
      const p = cur; const lo = p.kind === 'floor' ? 40 : p.x1 + 20, hi = p.kind === 'floor' ? world.W - 40 : p.x2 - 20;
      cat.goTo(p.id, rnd(lo, hi), () => cat.idle(pick(['sit', 'sit', 'groom', 'loaf'])));
    });
    add(2.2, () => cat.idle('sit', rnd(5, 12)));
    add(1.2, () => cat.idle('groom'));
    add(night ? 3 : 1, () => cat.idle('loaf'));
    add(night ? 1.5 : 0.3, () => cat.idle('sleep', rnd(40, 90)));
    add(0.7, () => cat.idle(pick(['stretch', 'yawn'])));
    // neue Idle-Animationen
    add(0.6 * m, spinChase);
    add(1.0, () => lookAround(0));
    add(0.5, rollOver);
    add(0.7 * m, pounceNothing);
    add(1.0, watchCursor);
    // Elemente auf dem Bildschirm erkunden
    if (perches.length) {
      add(4.5 * m, () => hopTour(1 + Math.floor(rnd(0, 4 * m))));
      const fp = fgPlat();
      if (fp) add(1.2, () => cuddleTo(fp));
    }
    if (high) { add(1.8, peekOver); add(0.9, () => cat.goTo('floor', rnd(60, world.W - 60), () => cat.idle('sit'))); }
    if (!high) {
      add(0.6 * m, () => { // Zoomies: einmal quer rennen
        const tx = cat.x < world.W / 2 ? world.W - rnd(60, 200) : rnd(60, 200);
        cat.goTo('floor', tx, () => cat.idle('sit', 2), true);
      });
      add(0.4 * m, () => { // über den Rand laufen und von der anderen Seite zurückkommen
        const mm = 70 * cat.S / 2 + 40, left = cat.x < world.W / 2;
        cat.goTo('floor', left ? -mm - 10 : world.W + mm + 10, () => cat.goTo('floor', left ? world.W - rnd(150, 400) : rnd(150, 400), () => cat.idle('sit')));
      });
      add(0.3 * m, edgePeek);
    }
    add(0.25 * m, () => { if (!props.some(p => p.type === 'fly')) spawnButterfly(); cat.idle('sit', 3); });
    // gewichtete Auswahl
    const tot = opts.reduce((a, o) => a + o[0], 0);
    let r = Math.random() * tot;
    for (const [w, f] of opts) { r -= w; if (r <= 0) { f(); return; } }
    cat.idle('sit');
  }

  // ------------------------------------------------------------------ Plaudern (Sprechblasen)
  const recentLines = [];
  function chatterLine() {
    const p = cat.platform(), h = new Date().getHours();
    const pool = ['Miau.', 'Mrrrp?', 'Ich hab ein bisschen Hunger …', 'Streichelst du mich mal?', 'Langweilig …', 'Was machst du da?',
      SET.name + ' war hier.', 'Hast du was zu naschen?', 'Ich pass auf deinen Bildschirm auf.', 'Gleich mache ich ein Nickerchen.',
      'Wirf mich doch mal hoch!', 'Ich mag dich.', 'Hast du schon was getrunken?', 'Spielen wir was?', 'Prrrr …'];
    if (p && p.kind !== 'floor') pool.push('Schöne Aussicht von hier oben!', 'Hier oben ist es gemütlich.', 'Ich bin die Königin des Bildschirms!', 'Was liest du da?');
    if (p && p.kind === 'floor' && world.floor.taskbar) pool.push('Die Taskleiste ist warm.');
    if (h >= 5 && h < 10) pool.push('Hast du schon gefrühstückt?', 'Guten Morgen, Sonnenschein!');
    if (h >= 21) pool.push('Gleich ist Schlafenszeit …', 'Ich werde müde …');
    const t = lastFg ? ((lastFg.title || '') + ' ' + (lastFg.exe || '')) : '';
    if (/youtube|netflix|twitch|video/i.test(t)) pool.push('Ist das spannend?', 'Schauen wir noch eins?');
    if (/spotify|music/i.test(t)) pool.push('Gute Musik!', 'Ich tanz gleich mit!');
    if (/word|docs|excel|notion|code/i.test(t)) pool.push('Du bist aber fleißig.', 'Mach mal Pause mit mir!');
    const fresh = pool.filter(l => !recentLines.includes(l));
    const line = pick(fresh.length ? fresh : pool);
    recentLines.push(line); if (recentLines.length > 8) recentLines.shift();
    return line;
  }

  // ------------------------------------------------------------------ Taskleiste (ein- und ausblenden)
  function onTaskbar(top) {
    const old = world.floorY;
    world.setTaskbar(top);
    const nf = world.floorY;
    if (!cat || Math.abs(nf - old) < 8) return;
    const onFloor = cat.plat === 'floor' && !cat.isAirborne();
    if (nf < old && onFloor) {
      // Taskleiste schiebt die Katze hoch
      cat.y = nf;
      if (cd('pushup', 12)) { react('startled', { then: () => { if (Math.random() < 0.4) react('grumpy', { dur: 1.6 }); else cat.idle('sit', rnd(3, 6)); } }); say(pick(['Huch!', 'Hey, nicht schubsen!', 'Aufzug fahren!', 'Uiii!', 'Was war das?!'])); }
    } else if (nf > old && onFloor) {
      // Taskleiste verschwindet: herunterplumpsen
      cat.y = old; cat.fall(true);
      if (cd('pushdown', 12) && Math.random() < 0.6) say(pick(['Huch, weg ist sie!', 'Hoppla!', 'Wo ist der Boden hin?']));
    }
    for (const pr of props) if (pr.plat === 'floor' && !pr.falling) pr.y = nf;
  }

  // ------------------------------------------------------------------ Desktop-Erkennung
  let dv = null;
  function updateDesktopVision() {
    if (!cat || !G.DesktopVision) return;
    const on = SET.features.desktopVision !== false && !(layout && layout.gameMode);
    if (!dv) dv = new G.DesktopVision({
      onUi: l => world.setUi(l),
      masks: () => {
        const m = [];
        if (cat && !cat.hidden) { const r = cat.visibleRect(); if (r) m.push({ x: r.x - 6, y: r.y - 10, w: r.w + 12, h: r.h + 14 }); }
        if (bubble.text) { const b = bubbleEl.getBoundingClientRect(); m.push({ x: b.left, y: b.top, w: b.width, h: b.height }); }
        for (const pr of props) m.push({ x: pr.x - 30, y: pr.y - 40, w: 60, h: 44 });
        return m;
      },
      layout: () => layout,
      limits: () => ({ minTop: world.minTop(), floor: world.floorY }),
      catPlat: () => cat && cat.platform(),
      paused: () => !!cat && ['air', 'jumpPrep', 'fall', 'climb', 'held', 'hang', 'land'].includes(cat.state)
    });
    if (on) dv.start(); else { dv.stop(); world.setUi([]); }
  }

  function goRest(kind) {
    const fp = fgPlat();
    if (fp && Math.random() < 0.5 && cat.plat !== fp.id) cuddleTo(fp, kind);
    else cat.idle(kind, kind === 'sleep' ? rnd(60, 160) : rnd(20, 50));
  }

  // zum aktiven Fenster kuscheln (nahe der Maus)
  function cuddleTo(p, kind) {
    const tx = clamp(cursor.x > 0 ? cursor.x : (p.x1 + p.x2) / 2, p.x1 + 30, p.x2 - 30);
    const ok = cat.goTo(p.id, tx, () => cat.idle(kind || pick(['loaf', 'loaf', 'sleep']), kind === 'sleep' ? rnd(50, 120) : rnd(20, 45)));
    if (!ok) cat.idle('sit');
  }

  // am Bildschirmrand hervorlugen
  function edgePeek() {
    const right = cat.x > world.W / 2;
    const out = right ? world.W + 60 : -60;
    cat.goTo('floor', clamp(out, -80, world.W + 80), () => {
      cat.hidden = true; cat.set('offscreen', { dur: rnd(1.5, 3) });
      cat.onDone = () => {
        cat.hidden = false; cat.plat = null;
        cat.x = right ? world.W : 0; cat.y = rnd(world.floorY * 0.35, world.floorY * 0.75);
        cat.dir = right ? -1 : 1;
        cat.set('peek', { dur: rnd(3, 5) });
        cat.onDone = () => {
          cat.hidden = true; cat.set('offscreen', { dur: 1.2 });
          cat.onDone = () => { cat.hidden = false; cat.plat = 'floor'; cat.y = world.floorY; cat.x = right ? world.W + 50 : -50; cat.goTo('floor', right ? world.W - rnd(150, 400) : rnd(150, 400), () => cat.idle('sit')); };
        };
      };
    });
  }

  // ------------------------------------------------------------------ Verdeckt? -> hervorlugen & hochklettern
  let escaping = null;
  function coveringWindow() {
    if (!cat || cat.hidden || !SET.features.windows || (layout && layout.gameMode)) return null;
    const p = cat.platform(); if (!p) return null;
    const myZ = p.kind === 'window' ? (world.windows.find(w => String(w.id) === String(p.win)) || {}).z : Infinity;
    const ox = layout ? layout.bounds.x : 0, oy = layout ? layout.bounds.y : 0;
    const cy = cat.y - cat.h * 0.42;
    for (const w of world.windows) {
      if (w.max || (myZ !== undefined && w.z >= myZ)) continue;
      const x = w.x - ox, y = w.y - oy;
      if (cat.x > x + 6 && cat.x < x + w.w - 6 && cy > y + 4 && cy < y + w.h - 4) return { id: w.id, x, y, w: w.w, h: w.h, z: w.z };
    }
    return null;
  }
  function clipRects() {
    if (!cat || (layout && layout.gameMode) || !SET.features.windows) return null;
    if (!['sit', 'loaf', 'sleep', 'walk', 'run', 'peek', 'groom', 'yawn', 'stretch', 'land', 'stand0', 'decide', 'eat', 'cheer', 'grumpy'].includes(cat.state)) return null;
    const p = cat.platform();
    if (!p && cat.state !== 'peek') return null;
    const myZ = p && p.kind === 'window' ? (world.windows.find(w => String(w.id) === String(p.win)) || {}).z : Infinity;
    const ox = layout ? layout.bounds.x : 0, oy = layout ? layout.bounds.y : 0;
    const r = cat._lastRect; if (!r) return null;
    const out = [];
    for (const w of world.windows) {
      if (w.max || (myZ !== undefined && w.z >= myZ)) continue;
      const x = w.x - ox, y = w.y - oy;
      if (x < r.x + r.w && x + w.w > r.x && y < r.y + r.h && y + w.h > r.y) out.push({ x, y, w: w.w, h: w.h });
    }
    return out.length ? out : null;
  }
  function startEscape(win) {
    escaping = win.id;
    const left = Math.abs(cat.x - win.x) <= Math.abs(cat.x - (win.x + win.w));
    const edge = left ? win.x : win.x + win.w;
    const inside = edge + (left ? 16 : -16);
    if (Math.abs(cat.x - inside) > 260) cat.x = inside + (left ? 40 : -40);   // unsichtbar hinterm Fenster: abkürzen
    const done = () => { escaping = null; };
    const ok = cat.goTo(cat.plat, inside, () => {
      // seitlich hervorlugen
      cat.dir = left ? -1 : 1; cat.x = edge;
      cat.set('peek', { dur: 1.7 });
      cat.onDone = () => {
        // herauskommen und hochklettern
        const out = edge + (left ? -26 : 26);
        cat.goTo(cat.plat, out, () => {
          const tops = world.platforms.filter(p => p.kind === 'window' && String(p.win) === String(win.id));
          const top = tops.sort((a, b) => Math.min(Math.abs(a.x1 - edge), Math.abs(a.x2 - edge)) - Math.min(Math.abs(b.x1 - edge), Math.abs(b.x2 - edge)))[0];
          if (top && cat.plat) {
            cat.plan = [{ t: 'climb', wallX: edge, side: left ? 1 : -1, topY: top.y, plat: top.id }];
            cat.after = () => { done(); cat.idle(pick(['sit', 'loaf'])); say('Hab dich!'); };
            cat.nextStep();
          } else { done(); cat.idle('sit'); emit('quest', 1); }
        });
      };
    }, true);
    if (!ok) { done(); cat.idle('sit'); }
    setTimeout(() => { if (escaping === win.id) escaping = null; }, 15000);
  }

  // ------------------------------------------------------------------ Spiel-Modus
  let vision = null;
  function hotbar() { return world.hudPlatforms().find(p => p.hotbar) || null; }
  function gameDecide() {
    const hb = hotbar(), huds = world.hudPlatforms();
    const p = cat.platform();
    const onHud = p && p.kind === 'hud';
    if (!onHud && huds.length && Math.random() < 0.8) {
      const t = hb || pick(huds);
      if (cat.goTo(t.id, rnd(t.x1 + 10, t.x2 - 10), () => cat.idle(pick(['sit', 'sit', 'loaf']), rnd(15, 35)))) return;
    }
    if (!onHud && cat.plat === 'floor') {
      const spot = world.W * 0.08;
      if (Math.abs(cat.x - spot) > 40) return cat.goTo('floor', spot, () => cat.idle('sit', rnd(15, 40)));
    }
    cat.idle(pick(['sit', 'sit', 'loaf', 'groom']), rnd(12, 30));
  }
  function setGameMode(on) {
    if (!cat) return;
    if (on && dragging) { dragging = false; down = null; cat.drop(0, 0); }
    if (on && grabbedYarn) { grabbedYarn.held = false; grabbedYarn = null; }
    cat.phones = on ? 'headset' : null;
    world.setHud([]);
    if (on && SET.features.vision) {
      if (!vision) vision = new G.Vision({ onHud: l => world.setHud(l), onEvent: gameEvent, catRect: () => cat._lastRect });
      vision.start();
    } else if (vision) vision.stop();
    if (!cat.isAirborne()) { cat.plat = 'floor'; cat.y = world.floorY; cat.set('decide'); }
    updateDesktopVision();
  }
  function gameEvent(ev) {
    if (!cat) return;
    const fortnite = lastFg && /fortnite/i.test((lastFg.exe || '') + (lastFg.title || ''));
    if (ev === 'kill') { react('cheer', { dur: 2.2 }); say(pick(['Nice!', 'Erwischt!', 'Stark!', 'Weiter so!']), 1800, false); }
    else if (ev === 'death') { if (Math.random() < 0.4) react('hiss', { then: () => react('grumpy', { dur: 2.5 }) }); else react('grumpy', { dur: 3.2 }); say(pick(['Nääh …', 'Das war unfair!', 'Revanche!', 'Pfff.']), 2200); }
    else if (ev === 'victory') { react('cheer', { dur: 5 }); fx.confetti(cat.x, cat.y - cat.h, 60); say(fortnite ? 'VICTORY ROYALE!' : 'GEWONNEN!', 4000); }
  }

  // ------------------------------------------------------------------ Spielzeug & Props
  function spawnButterfly() {
    const fromLeft = Math.random() < 0.5;
    props.push({ type: 'fly', x: fromLeft ? -20 : world.W + 20, y: world.floorY - rnd(140, 320), dir: fromLeft ? 1 : -1, t: 0, base: 0 });
  }
  function feed() {
    const p = cat.platform() || world.floor;
    const bx = clamp(cat.x + cat.dir * 90, (p.kind === 'floor' ? 60 : p.x1 + 40), (p.kind === 'floor' ? world.W - 60 : p.x2 - 20));
    const bowl = { type: 'bowl', x: bx, y: p.y, plat: p.id, full: true, t: 0 };
    props.push(bowl);
    cat.goTo(p.id, bx - 26 * cat.S, () => {
      cat.dir = 1; cat.set('eat', { dur: 4.5 });
      const iv = setInterval(() => { if (cat.state === 'eat') emit('heart', 1, { scale: 0.45 }); else clearInterval(iv); }, 900);
      cat.onDone = () => { clearInterval(iv); bowl.full = false; bowl.fade = 4; cat.idle('groom', 3); say('Lecker!'); };
    }, true);
  }
  function treat(x) {
    props.push({ type: 'fish', x: x != null ? x : rnd(100, world.W - 100), y: -20, vy: 0, vx: 0, t: 0, landed: false, falling: true });
  }
  function yarn() {
    const old = props.findIndex(p => p.type === 'yarn'); if (old >= 0) props.splice(old, 1);
    const p = cat.platform() || world.floor;
    props.push({ type: 'yarn', x: clamp(cat.x + cat.dir * 120, 40, world.W - 40), y: p.y, vx: 0, vy: 0, rot: 0, t: 0, bats: 0, idle: 0 });
  }
  let laserUntil = 0;
  function laser(sec) { laserUntil = performance.now() + (sec || 20) * 1000; say('Ein roter Punkt!!', 1800); }
  function parcel(info) {
    const x = clamp(cat.x + (cat.x > world.W / 2 ? -160 : 160), 80, world.W - 80);
    props.push({ type: 'parcel', x, y: -30, vy: 0, falling: true, t: 0, path: info.path, name: info.name, life: 70 });
    say('Ein Paket für dich: ' + shortName(info.name), 4000);
  }
  const shortName = n => (n || '').length > 24 ? n.slice(0, 21) + '…' : n;

  function updateProps(dt) {
    const S = cat ? cat.S : 1.5;
    for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i]; p.t += dt;
      if (p.type === 'fly') {
        p.x += p.dir * 55 * dt; p.y += Math.sin(p.t * 3) * 40 * dt + Math.sin(p.t * 1.3) * 18 * dt;
        if (p.escape) { p.y -= 220 * dt; p.x += p.dir * 60 * dt; }
        if (p.x < -40 || p.x > world.W + 40 || p.y < -40) props.splice(i, 1);
        else if (cat && !cat.isBusy() && !p.escape) {
          const dx = p.x - cat.x, dy = (cat.y - cat.h * 0.5) - p.y;
          if (Math.abs(dx) < 220 && dy < 260 && cat.state !== 'crouch' && cat.state !== 'jumpPrep' && cd('flyhunt', 4)) {
            cat.plan = []; cat.dir = dx > 0 ? 1 : -1; cat.set('crouch', { dur: 1.1, wiggle: true });
            cat.onDone = () => {
              const s = world.surfaceBelow(p.x, cat.y - 1, cat.y - 1);
              cat.prepareJump((cat.platform() || world.floor).id, clamp(p.x, 20, world.W - 20), true);
              p.escape = true;
              setTimeout(() => { if (Math.random() < 0.5) emit('quest', 1); else emit('spark', 2); }, 700);
            };
          }
        }
      } else if (p.type === 'bowl') {
        if (p.fade == null && p.t > 60) { p.full = false; p.fade = 3; }
        if (p.fade != null) { p.fade -= dt; if (p.fade <= 0) props.splice(i, 1); }
        const pl = world.get(p.plat); if (pl) p.y = pl.y; else props.splice(i, 1);
      } else if (p.type === 'fish' || p.type === 'parcel') {
        if (p.falling) {
          const y0 = p.y; p.vy += 1600 * dt; p.y += p.vy * dt;
          const s = world.crossed(p.x, y0, p.y) || (p.y >= world.floorY ? world.floor : null);
          if (s) { p.y = s.y; p.falling = false; p.plat = s.id; if (G.Sound) G.Sound.play('land'); onPropLanded(p); }
        } else {
          const pl = world.get(p.plat); if (pl) p.y = pl.y; else { p.falling = true; p.vy = 0; }
        }
        if (p.type === 'parcel') { p.life -= dt; if (p.life <= 0) { props.splice(i, 1); world.extra = (world.extra || []).filter(e => e.id !== 'parcel'); world.rebuild(); } }
        if (p.type === 'fish' && (p.eaten || p.t > 45)) props.splice(i, 1);
      } else if (p.type === 'yarn') {
        if (p.held) continue;
        const y0 = p.y;
        p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.55, dt);
        p.rot += p.vx * dt * 0.08;
        if (p.x < 10) { p.x = 10; p.vx = Math.abs(p.vx) * 0.6; } if (p.x > world.W - 10) { p.x = world.W - 10; p.vx = -Math.abs(p.vx) * 0.6; }
        const s = p.vy >= 0 ? (world.crossed(p.x, y0 - 1, p.y) || (p.y >= world.floorY ? world.floor : null)) : null;
        if (s) { p.y = s.y; p.vy = Math.abs(p.vy) > 160 ? -p.vy * 0.35 : 0; p.plat = s.id; }
        p.idle += dt;
        if (p.idle > 90) props.splice(i, 1);
        else if (cat && p.vy === 0 && !cat.isBusy() && !['swat', 'jumpPrep'].includes(cat.state) && cd('yarnchase', 0.35) && p.bats < 7) {
          const pl = world.get(p.plat) || world.floor;
          const side = cat.x < p.x ? -1 : 1;
          if (Math.abs(cat.x - (p.x + side * 18 * S)) > 10 || cat.plat !== pl.id) {
            cat.goTo(pl.id, p.x + side * 18 * S, () => {
              cat.dir = -side; cat.set('swat', { dur: 0.5 });
              cat.onDone = () => { p.vx = -side * rnd(220, 380); p.vy = -rnd(120, 260); p.bats++; p.idle = 0; if (p.bats >= 7) cat.idle('loaf', 15); else cat.set('decide'); };
            }, true);
          }
        }
      }
    }
  }
  function onPropLanded(p) {
    if (!cat) return;
    if (p.type === 'fish') {
      cat.goTo(p.plat, p.x - 24 * cat.S, () => { cat.dir = 1; cat.set('eat', { dur: 1.6 }); cat.onDone = () => { p.eaten = true; emit('heart', 2); cat.idle('groom', 2.5); }; }, true);
    }
    if (p.type === 'parcel') {
      // Paket wird zur Plattform: die Katze setzt sich drauf
      const S = cat.S, w = 14 * S * 1.3, h = 9 * S * 1.3;
      world.extra = (world.extra || []).filter(e => e.id !== 'parcel');
      world.extra.push({ id: 'parcel', x1: p.x - w / 2, x2: p.x + w / 2, y: p.y - h, kind: 'hud' });
      world.rebuild();
      setTimeout(() => cat.goTo('parcel', p.x, () => { cat.idle('sit', 8); emit('heart', 1); }), 400);
    }
  }

  // ------------------------------------------------------------------ Maus & Interaktion
  let down = null, dragging = false, petLevel = 0, lastPetMove = 0, grabbedYarn = null;
  function propAt(x, y) {
    const S = cat ? cat.S : 1.5;
    for (const p of props) {
      if (p.type === 'yarn' && Math.hypot(x - p.x, y - (p.y - 5 * S)) < 9 * S) return p;
      if (p.type === 'parcel' && !p.falling && Math.abs(x - p.x) < 9 * S * 1.3 && y < p.y && y > p.y - 12 * S * 1.3) return p;
    }
    return null;
  }
  function onCursor(x, y) {
    const now = performance.now();
    const dx = x - cursor.x, dy = y - cursor.y;
    cursor.x = x; cursor.y = y; cursor.t = now;
    cursor.hist.push({ x, y, t: now }); if (cursor.hist.length > 8) cursor.hist.shift();
    if (!cat) return;
    if (dragging) { cat.holdAt(x, y - 6); return; }
    if (grabbedYarn) { grabbedYarn.x = x; grabbedYarn.y = y + 6; return; }
    const overCat = cat.hit(x, y);
    const over = overCat || !!propAt(x, y);
    setInteractive(over || !!down);
    // Streicheln: Maus über der Katze bewegen
    if (overCat && !down && Math.abs(dx) + Math.abs(dy) < 80) {
      petLevel += (Math.abs(dx) + Math.abs(dy)) * 0.012;
      lastPetMove = now;
    }
  }
  function setInteractive(on) {
    if (layout && layout.gameMode) on = false;
    if (on !== interactive) { interactive = on; api.send('interactive', on); }
  }
  function velocity() {
    const h = cursor.hist; if (h.length < 2) return { vx: 0, vy: 0 };
    const a = h[0], b = h[h.length - 1], dt = Math.max(0.016, (b.t - a.t) / 1000);
    return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt };
  }
  window.addEventListener('mousemove', e => onCursor(e.clientX, e.clientY));
  window.addEventListener('mousedown', e => {
    if (!cat) return;
    if (e.button !== 0) return;
    const pr = propAt(e.clientX, e.clientY);
    if (pr && pr.type === 'parcel') { api.send('show-item', pr.path); pr.life = 0.3; return; }
    if (pr && pr.type === 'yarn') { grabbedYarn = pr; pr.held = true; setInteractive(true); return; }
    if (cat.hit(e.clientX, e.clientY)) { down = { x: e.clientX, y: e.clientY, t: performance.now() }; setInteractive(true); }
  });
  window.addEventListener('mousemove', e => {
    if (down && !dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
      dragging = true; cat.pickUp(); escaping = null; cat.holdAt(e.clientX, e.clientY - 6);
      if (G.Sound) G.Sound.play('mrrp');
    }
  });
  window.addEventListener('mouseup', e => {
    if (grabbedYarn) { const v = velocity(); grabbedYarn.held = false; grabbedYarn.vx = clamp(v.vx, -1200, 1200); grabbedYarn.vy = clamp(v.vy, -1200, 800); grabbedYarn.idle = 0; grabbedYarn.bats = 0; grabbedYarn = null; }
    if (dragging) { const v = velocity(); cat.drop(v.vx, v.vy); dragging = false; }
    else if (down && performance.now() - down.t < 400) poke();
    down = null;
    setInteractive(cat && cat.hit(e.clientX, e.clientY));
  });
  window.addEventListener('dblclick', e => { if (cat && cat.hit(e.clientX, e.clientY)) { react('cheer', { dur: 1.6 }); } });
  window.addEventListener('contextmenu', e => { e.preventDefault(); if (cat && cat.hit(e.clientX, e.clientY)) api.send('menu'); });

  function poke() {
    if (!cat) return;
    if (G.Sound) G.Sound.play('meow');
    if (cat.state === 'sleep' || cat.state === 'loaf') { react('yawn'); say('Hm? Ich war gerade so gemütlich …'); return; }
    const r = Math.random();
    if (r < 0.4) { react('purr', { dur: 2.2 }); say(pick(['Miau!', 'Mrrp?', 'Hallo du!', SET.name + ' ist da!'])); }
    else if (r < 0.7) { cat.plan = []; cat.dir = cursor.x > cat.x ? 1 : -1; cat.set('swat', { dur: 1.2 }); say('Hab dich!'); }
    else { react('cheer', { dur: 1.4 }); }
  }

  // ------------------------------------------------------------------ Sensoren aus dem Hauptprozess
  let typing = [], backspaces = [], activeMinutes = 0;
  function onInput(e) {
    if (!cat || !SET.features.input) return;
    const gm = layout && layout.gameMode;
    const now = performance.now();
    switch (e.type) {
      case 'typing':
        typing.push({ t: now, n: e.count }); typing = typing.filter(k => now - k.t < 10000);
        if (!gm && typing.reduce((a, k) => a + k.n, 0) > 30 && cd('typecuddle', 200) && !cat.isBusy()) {
          const fp = fgPlat(); if (fp && cat.plat !== fp.id) { cuddleTo(fp, 'loaf'); say('Ich leiste dir Gesellschaft.'); }
        }
        break;
      case 'backspace':
        backspaces.push(now); backspaces = backspaces.filter(t => now - t < 3000);
        if (backspaces.length >= 8 && cd('backsp', 90)) { emit('quest', 1); say('Vertippt? Passiert den Besten.'); }
        break;
      case 'save': if (cd('save', 120)) { emit('floppy', 1, { scale: 0.7 }); say('Gespeichert!'); } break;
      case 'copy': if (cd('copyk', 60)) emit('paper', 1, { scale: 0.6 }); break;
      case 'printscreen': screenshotReaction(); break;
      case 'digit':
        if (gm) { const hb = hotbar(); if (hb && e.n >= 1 && e.n <= 5 && !cat.isBusy()) { const sx = hb.x1 + (hb.x2 - hb.x1) * (e.n - 0.5) / 5; cat.goTo(hb.id, sx, () => cat.idle('sit', 20)); } }
        break;
      case 'space':
        if (gm && !cat.isBusy() && cd('hop', 0.8)) { const p = cat.platform() || world.floor; cat.prepareJump(p.id, clamp(cat.x + cat.dir * 6, p.x1 + 5, p.x2 - 5), true); }
        break;
      case 'click':
        if (!gm && !interactive && Math.hypot(e.x - cat.x, e.y - (cat.y - cat.h / 2)) < 110 && !cat.hit(e.x, e.y) && !cat.isBusy() && cd('clickstartle', 12)) {
          cat.dir = e.x > cat.x ? 1 : -1; react('startled');
        }
        break;
    }
  }
  function screenshotReaction() {
    if (!cd('shot', 8)) return;
    flash(); emit('cam', 1, { scale: 0.7, vy: -40 });
    if (!cat.isAirborne()) react('cheer', { dur: 1.4 });
    say('Cheese!', 1800);
  }

  function onIdle(sec) {
    const prev = userIdle; userIdle = sec;
    if (!cat || (layout && layout.gameMode)) return;
    if (prev > 300 && sec < 2) {   // zurück!
      react('stretch', { then: () => { react('purr', { dur: 2 }); say(pick(['Da bist du ja wieder!', 'Endlich! Ich hab dich vermisst.', 'Ausgeschlafen!'])); } });
      emit('heart', 2);
    } else if (sec > 300 && prev <= 300 && !cat.isBusy()) goRest('sleep');
    else if (sec > 120 && prev <= 120 && !cat.isBusy() && cat.state !== 'sleep') goRest('loaf');
    // Pausen-Erinnerung
    if (sec < 60) activeMinutes += 1 / 60; else if (sec > 300) activeMinutes = 0;
    if (SET.features.breaks && activeMinutes > 55 && cd('break', 1800)) {
      activeMinutes = 0; react('stretch'); emit('cup', 1, { scale: 0.7 }); say('Zeit für eine kleine Pause?', 4500, true);
    }
  }

  function onSys(e) {
    if (!cat) return;
    if (e.type === 'lock-screen' || e.type === 'suspend') { if (!cat.isBusy()) cat.idle('sleep', 9999); }
    if (e.type === 'unlock-screen' || e.type === 'resume') { react('stretch', { then: () => { react('purr', { dur: 2 }); say('Da bist du ja!'); } }); emit('heart', 2); }
    if (e.type === 'on-ac' && cd('ac', 300)) { emit('bolt', 2, { scale: 0.7 }); say('Mmh, Strom!'); }
  }

  let hot = 0;
  function onCpu(e) {
    hot = e.load > 90 ? hot + 1 : 0;
    if (hot >= 3 && cd('hot', 1200) && cat && !(layout && layout.gameMode)) { emit('sweat', 2, { scale: 0.7 }); say('Puh, ganz schön heiß hier!'); }
  }

  function onClip(e) {
    if (!cat || !SET.features.clipboard) return;
    if (e.kind === 'image') screenshotReaction();
    else if (cd('copy', 45)) emit('paper', 1, { scale: 0.6 });
  }

  // App-Kategorien des aktiven Fensters
  const CATS = [
    ['video', /youtube|netflix|twitch|prime video|disney\+|vlc|joyn|zdf|ard mediathek|crunchyroll|vimeo|movies|filme/i],
    ['music', /spotify|apple music|soundcloud|deezer|music|tidal/i],
    ['cats', /katze|kitten|kätzchen|\bcats?\b|miau/i],
    ['dogs', /\bhund|\bdogs?\b|welpe|puppy/i],
    ['chat', /whatsapp|discord|telegram|signal|teams|instagram|messenger|slack/i],
    ['mail', /outlook|gmail|thunderbird|posteingang|inbox|e-mail/i],
    ['shop', /amazon|zalando|ebay|otto|shein|temu|ikea/i],
    ['work', /word|excel|powerpoint|onenote|notion|google docs|sheets|\.pdf|acrobat|visual studio|code|intellij|pycharm|figma/i]
  ];
  function onWindows(d) {
    world.setWindows(d);
    const fg = d.fg;
    const key = fg ? fg.id + '|' + fg.title : '';
    if (key === (lastFg && lastFg.key)) return;
    const prevId = lastFg && lastFg.id;
    lastFg = fg ? Object.assign({ key }, fg) : null;
    if (!fg || !cat || (layout && layout.gameMode)) return;
    const txt = (fg.title || '') + ' ' + (fg.exe || '');
    const c = (CATS.find(([, re]) => re.test(txt)) || [])[0];
    cat.phones = c === 'music' ? 'kopfhoerer' : null;
    if (!c || cat.isBusy() || !cd('cat_' + c, c === 'video' ? 240 : 480)) return;
    const fp = fgPlat();
    switch (c) {
      case 'video':
        if (fp) { cat.goTo(fp.id, (fp.x1 + fp.x2) / 2 + rnd(-40, 40), () => { cat.idle('loaf', rnd(40, 90)); emit('popcorn', 1, { scale: 0.7 }); }); say('Ooh, was schauen wir?'); }
        break;
      case 'music': emit('note', 3, { scale: 0.6 }); say('Musik!'); break;
      case 'cats': react('startled', { then: () => react('cheer', { dur: 1.6 }) }); emit('heart', 3); say('Eine Katze?! Wo?!'); break;
      case 'dogs': react('hiss'); say('Pfff … Hunde.'); break;
      case 'chat': say('Grüß schön von mir!'); break;
      case 'mail': say('Post für dich!'); break;
      case 'shop': say('Kaufst du mir Leckerlis?'); break;
      case 'work': if (fp && Math.random() < 0.5) { cuddleTo(fp, 'loaf'); say('Fleißig, fleißig!'); } break;
    }
  }

  function onLayout(l) {
    const wasGame = layout && layout.gameMode;
    layout = l;
    resize();
    world.setLayout(l);
    if (cat) {
      cat.x = clamp(cat.x, 20, world.W - 20);
      if (cat.plat === 'floor') cat.y = world.floorY;
      if (!!l.gameMode !== !!wasGame) setGameMode(!!l.gameMode);
    }
  }

  function applySettings(s) {
    SET = Object.assign({}, DEFAULTS, s, { features: Object.assign({}, DEFAULTS.features, s.features || {}), look: Object.assign({}, DEFAULTS.look, s.look || {}) });
    G.SETTINGS = SET;
    if (G.Sound) G.Sound.enabled = !!SET.sounds;
    if (cat) {
      cat.skin = SET.skin; cat.look = SET.look; cat.S = +SET.size || 1.5;
    }
    world.rebuild();   // Mindesthöhe der Fenster hängt von der Katzengröße ab
    updateDesktopVision();
    if (vision && !SET.features.vision) vision.stop();
  }

  function onCommand(c) {
    if (!cat) return;
    const cmd = c.cmd;
    if (cmd === 'come') {
      const s = world.surfaceBelow(clamp(cursor.x, 20, world.W - 20), cursor.y > 0 ? cursor.y : world.floorY - 10);
      cat.hidden = false; escaping = null;
      if (cat.isAirborne() && cat.state !== 'climb') return;
      if (!cat.goTo(s.id, clamp(cursor.x, s.x1 + 20, s.x2 - 20), () => react('purr', { dur: 2.5 }), true)) cat.goTo('floor', clamp(cursor.x, 30, world.W - 30), () => react('purr'), true);
    }
    if (cmd === 'say' && c.text) say(String(c.text).slice(0, 80), 4000, true);
    if (cmd === 'feed') feed();
    if (cmd === 'treat') treat(cursor.x > 0 ? clamp(cursor.x, 30, world.W - 30) : null);
    if (cmd === 'yarn') yarn();
    if (cmd === 'laser') laser(20);
    if (cmd === 'cuddle') { react('purr', { dur: 3, then: () => { cat.set('belly', { dur: 3 }); emit('heart', 4); } }); emit('heart', 3); }
    if (cmd === 'sleep') { cat.plan = []; cat.idle('sleep', 9999); }
    if (cmd === 'wake') react('stretch');
    if (cmd === 'test') {
      if (c.ev === 'download') parcel({ name: 'Urlaubsfotos.zip', path: '' });
      else if (c.ev === 'screenshot') screenshotReaction();
      else gameEvent(c.ev);
    }
  }

  // ------------------------------------------------------------------ Hauptschleife
  let last = performance.now(), coverT = 0, hiddenT = 0, laserT = 0, lastKey = '', hoverT = 0, chatT = 25;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    if (!cat) return;

    // Laserpointer
    const laserOn = now < laserUntil;
    if (laserOn && !cat.held) {
      laserT -= dt;
      if (laserT <= 0 && !cat.isAirborne()) {
        laserT = 0.35;
        const s = world.surfaceBelow(cursor.x, cursor.y - 2, cursor.y - 2);
        const dist = Math.abs(cursor.x - cat.x);
        if (s && s.y - cursor.y < 140) {
          if (dist < 30 * cat.S && s.id === cat.plat) { cat.plan = []; cat.dir = cursor.x > cat.x ? 1 : -1; cat.set('swat', { dur: 0.4 }); }
          else cat.goTo(s.id, cursor.x, () => cat.set('crouch', { dur: 0.3, wiggle: true }), true);
        } else if (cat.state !== 'sit') { cat.plan = []; cat.set('sit', { dur: 0.5 }); }
      }
    }

    cat.update(dt);
    if (cat.state === 'decide') decide();
    // Streicheln
    if (petLevel > 0) {
      petLevel = Math.max(0, petLevel - dt * 0.35);
      if (now - lastPetMove < 300 && !cat.isBusy() && petLevel > 0.6) {
        if (petLevel > 4 && cat.state !== 'belly') { cat.plan = []; cat.set('belly', { dur: 3 }); emit('heart', 3); }
        else if (cat.state !== 'belly' && !(cat.state === 'sit' && cat.d.purr)) { cat.plan = []; cat.set('sit', { dur: 2.5, purr: true }); }
        if (cd('pethearts', 0.7)) emit('heart', 1, { scale: 0.5 });
        if (G.Sound) G.Sound.purr(true);
      }
    }
    if (G.Sound && now - lastPetMove > 900) G.Sound.purr(false);

    // verdeckt? -> hervorlugen & klettern
    coverT -= dt;
    if (coverT <= 0) {
      coverT = 0.25;
      if (!escaping && !cat.isBusy() && !cat.held) { const w = coveringWindow(); if (w) startEscape(w); }
    }
    // immer sichtbar: Wachhund
    if (cat.hidden) { hiddenT += dt; if (hiddenT > 12) { cat.hidden = false; cat.plat = 'floor'; cat.y = world.floorY; cat.x = clamp(cat.x, 60, world.W - 60); cat.set('decide'); } } else hiddenT = 0;
    if (!cat.hidden && !cat.isMoving() && (cat.x < -40 || cat.x > world.W + 40)) { cat.x = clamp(cat.x, 60, world.W - 60); }
    if (cat.y > world.floorY + 80) { cat.y = world.floorY; cat.plat = 'floor'; cat.set('decide'); }

    // ab und zu etwas sagen
    chatT -= dt;
    if (chatT <= 0) {
      chatT = rnd(40, 110) / Math.max(0.6, actMul());
      if (SET.bubbles && !bubble.text && !(layout && layout.gameMode) && !cat.isBusy() && !cat.hidden && userIdle < 120) say(chatterLine(), 3800);
    }
    hoverT -= dt;
    if (hoverT <= 0) { hoverT = 0.1; if (!dragging && !grabbedYarn) setInteractive(!!down || cat.hit(cursor.x, cursor.y) || !!propAt(cursor.x, cursor.y)); }

    updateProps(dt);
    fx.update(dt);
    // Zzz beim Schlafen
    if (cat.state === 'sleep' && cd('zz', 1.8)) emit('zz', 1, { vx: 12, vy: -24, life: 2.2, scale: 0.6 });

    // Zeichnen
    const key = [cat.pose, Math.round(cat.x), Math.round(cat.y), cat.state, cat.st > 0 ? Math.floor(cat.st * 12) : 0, fx.list.length, props.length, laserOn, bubble.text, cat.hidden].join('|');
    if (key !== lastKey || fx.active || props.length || laserOn) { lastKey = key; render(now, laserOn); }
    placeBubble();
  }

  function render(now, laserOn) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    const P = cat.S * dpr;
    // Props hinter der Katze
    for (const p of props) drawProp(p, P, now);
    cat.draw(ctx, dpr, clipRects());
    fx.draw(ctx, dpr, P);
    if (laserOn && cursor.x > -100) {
      const x = cursor.x * dpr, y = cursor.y * dpr;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 14 * dpr);
      g.addColorStop(0, 'rgba(255,40,40,0.9)'); g.addColorStop(0.35, 'rgba(255,40,40,0.35)'); g.addColorStop(1, 'rgba(255,40,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 14 * dpr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff2020'; ctx.fillRect(Math.round(x - 2 * dpr), Math.round(y - 2 * dpr), Math.round(4 * dpr), Math.round(4 * dpr));
    }
  }

  function drawProp(p, P, now) {
    let name = null, ox = 0;
    if (p.type === 'bowl') name = p.full ? 'bowl_full' : 'bowl_empty';
    if (p.type === 'fish') name = 'fish';
    if (p.type === 'yarn') name = 'yarn';
    if (p.type === 'parcel') name = 'parcel';
    if (p.type === 'fly') name = Math.floor(p.t * 10) % 2 ? 'fly1' : 'fly2';
    const s = G.FX.sprite(name); if (!s) return;
    const sc = p.type === 'parcel' ? P * 1.3 : P;
    const w = Math.round(s.width * sc), h = Math.round(s.height * sc);
    const x = Math.round(p.x * dpr - w / 2), y = Math.round(p.y * dpr - (p.type === 'fly' ? h / 2 : h));
    ctx.globalAlpha = p.fade != null ? clamp(p.fade / 1.5, 0, 1) : p.type === 'parcel' ? clamp(p.life / 2, 0, 1) : 1;
    ctx.drawImage(s, x, y, w, h);
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ Start
  async function start() {
    // Listener sofort anmelden, damit keine Nachricht verloren geht
    api.on('cursor', p => onCursor(p.x, p.y));
    api.on('idle', d => onIdle(d.seconds));
    api.on('sys', onSys);
    api.on('cpu', onCpu);
    api.on('clip', onClip);
    api.on('download', d => { if (SET.features.downloads && cat) parcel(d); });
    api.on('windows', onWindows);
    api.on('input', onInput);
    api.on('layout', onLayout);
    api.on('settings', applySettings);
    api.on('command', onCommand);
    api.on('taskbar', d => onTaskbar(d ? d.top : null));
    try { const l = await api.invoke('layout-get'); if (l && !layout) onLayout(l); } catch (_) {}
    await loadSprites();
    try { const s = await api.invoke('settings-get'); if (s) applySettings(s); } catch (_) {}
    cat = new G.Cat(world, sprites);
    G.CAT = cat;
    applySettings(SET);
    if (layout && layout.gameMode) setGameMode(true);
    try { const tb = await api.invoke('taskbar-get'); if (tb != null) onTaskbar(tb); } catch (_) {}
    cat.onGrabTop = () => { emit('excl', 1); say(pick(['Hilfe, so hoch!', 'Ich halt mich fest!', 'Huiii!', 'Nicht loslassen!'])); };
    updateDesktopVision();
    cat.x = world.W * rnd(0.25, 0.75); cat.y = world.floorY; cat.plat = 'floor';
    // Begrüßung: kommt vom Rand hereinspaziert
    cat.x = -60; cat.goTo('floor', rnd(180, Math.min(600, world.W - 100)), () => { react('purr', { dur: 2 }); say(greeting(), 3500); });
    window.addEventListener('online', () => { if (cat) { emit('spark', 2); say('Wieder online!'); } });
    window.addEventListener('offline', () => { if (cat) { emit('quest', 1); say('Kein Internet?'); } });
    if (navigator.getBattery) navigator.getBattery().then(b => {
      const chk = () => {
        if (!b.charging && b.level <= 0.15 && cd('lowbat', 1800)) { emit('battery', 1, { scale: 0.7 }); if (!cat.isBusy()) react('grumpy', { dur: 2.5 }); say('Mein Akku … äh, deiner ist fast leer!', 4000, true); }
      };
      b.addEventListener('levelchange', chk); b.addEventListener('chargingchange', () => { if (b.charging && cd('charge', 300)) { emit('bolt', 2, { scale: 0.7 }); say('Mmh, Strom!'); } }); chk();
    }).catch(() => {});
    // Tageszeit-Momente
    setInterval(() => {
      const d = new Date(), h = d.getHours(), day = d.toDateString();
      if (h >= 23 || h < 4) { if (localStorage.getItem('night') !== day && userIdle < 60) { localStorage.setItem('night', day); emit('moon', 1, { scale: 0.7 }); react('yawn'); say('Schon spät … ab ins Bett?', 4500); } }
    }, 60000);
    G.__ready = true;
    requestAnimationFrame(loop);
  }
  function greeting() {
    const h = new Date().getHours(), d = new Date();
    if (d.getMonth() === 11 && d.getDate() >= 24 && d.getDate() <= 26) return 'Frohe Weihnachten!';
    if (d.getMonth() === 0 && d.getDate() === 1) return 'Frohes neues Jahr!';
    if (h < 11) return 'Guten Morgen!';
    if (h < 17) return 'Hallo! Da bin ich.';
    return 'Guten Abend!';
  }

  // für Tests
  G.App = { world, props, fx, react, say, onTaskbar, chatterLine, hopTour, peekOver, spinChase, get dv() { return dv; }, onWindows, onLayout, onCommand, onInput, onCursor, gameEvent, onIdle, onSys, onClip, onCpu, startEscape, bubble, placeBubble, applySettings, get cat() { return cat; } };
  start();
})(window);

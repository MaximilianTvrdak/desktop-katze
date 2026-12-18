/* Einstellungsfenster */
(function () {
  'use strict';
  const M = window.CAT_MANIFEST, A = window.Accessories;
  const api = window.katze || {   // Vorschau ohne Electron
    _s: null,
    invoke(ch, d) {
      if (ch === 'settings-get') return Promise.resolve(this._s || (this._s = { skin: 'ginger', name: 'Mimi', size: 1.5, activity: 'normal', look: { hat: 'auto', face: 'keine', neck: 'keins' }, bubbles: true, sounds: false, autostart: true, features: { desktopVision: true, windows: true, game: true, vision: true, input: true, downloads: true, clipboard: true, breaks: true, hideFullscreen: false } }));
      if (ch === 'settings-set') { this._s = deepMerge(this._s, d); return Promise.resolve(this._s); }
      if (ch === 'displays') return Promise.resolve([{ id: 1, label: 'Bildschirm 1 (1920×1080)', primary: true }]);
      return Promise.resolve(null);
    },
    send() {}, on() {}
  };
  function deepMerge(a, b) { const o = Object.assign({}, a); for (const k in b) o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) ? deepMerge(a[k] || {}, b[k]) : b[k]; return o; }

  const ORDER = M.order.filter(k => M.skins[k]);
  const imgs = {};
  function img(skin, pose) {
    const k = skin + '/' + pose;
    if (!imgs[k]) { const i = new Image(); i.src = M.skins[skin].poses[pose].src; imgs[k] = i; }
    return imgs[k];
  }
  function frame(skin, pose) { return { img: img(skin, pose), meta: M.skins[skin].poses[pose] }; }
  const ready = () => Promise.all(Object.values(imgs).map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })));

  let S = null;
  const $ = s => document.querySelector(s);
  const save = patch => api.invoke('settings-set', patch).then(s => { S = s; render(); });

  // ------------------------------------------------------------ Tabs
  document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === t));
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === 'p-' + t.dataset.p));
  });
  document.querySelectorAll('[data-cmd]').forEach(b => b.onclick = () => api.send('command', { cmd: b.dataset.cmd }));
  document.querySelectorAll('[data-test]').forEach(b => b.onclick = () => api.send('test-event', b.dataset.test));

  // ------------------------------------------------------------ Kacheln
  function drawTile(cv, skin, pose, look, sc) {
    const f = frame(skin, pose);
    const comp = A.compose(f, pose, skin, look) || f;
    const m = comp.meta;
    cv.width = 64 * sc; cv.height = 62 * sc;
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, cv.width, cv.height);
    x.drawImage(comp.img, Math.round(cv.width / 2 - m.ax * sc), cv.height - m.ay * sc - 2, m.w * sc, m.h * sc);
  }

  function buildSkins() {
    const g = $('#skins'); g.innerHTML = '';
    ORDER.forEach(k => {
      const d = document.createElement('div'); d.className = 'tile'; d.dataset.k = k;
      const cv = document.createElement('canvas'); cv.style.width = '96px'; cv.style.height = '93px';
      d.appendChild(cv);
      const s = document.createElement('span'); s.textContent = M.skins[k].name; d.appendChild(s);
      d.onclick = () => save({ skin: k });
      g.appendChild(d);
    });
  }

  function chipRow(el, items, key) {
    el.innerHTML = '';
    for (const [v, name] of items) {
      const c = document.createElement('div'); c.className = 'chip'; c.dataset.v = v;
      const cv = document.createElement('canvas'); cv.style.width = '46px'; cv.style.height = '44px';
      c.appendChild(cv); c.appendChild(document.createTextNode(name));
      c.onclick = () => save({ look: { [key]: v } });
      el.appendChild(c);
    }
  }

  const HAT_ITEMS = [['keins', 'Nichts'], ['auto', 'Saison (automatisch)'], ...Object.entries(A.HATS).map(([k, v]) => [k, v.name])];
  const FACE_ITEMS = [['keine', 'Nichts'], ...Object.entries(A.FACES).map(([k, v]) => [k, v.name])];
  const NECK_ITEMS = [['keins', 'Nichts'], ...Object.entries(A.NECKS).map(([k, v]) => [k, v.name])];

  const OPTS = [
    ['desktopVision', 'Bildschirm erkunden', 'Erkennt Kästen, Bilder und Leisten auf dem Bildschirm und springt zwischen ihnen herum (nur lokal).'],
    ['windows', 'Fenster erkunden', 'Springt auf Fenster, klettert an Kanten hoch, lugt hinter Fenstern hervor.'],
    ['input', 'Tastatur & Maus', 'Merkt, wenn du tippst oder klickst. Es werden nie Texte gespeichert.'],
    ['downloads', 'Downloads bringen', 'Neue Downloads kommen als Paket, Klick öffnet den Ordner.'],
    ['clipboard', 'Kopieren & Screenshots', 'Reagiert, wenn du etwas kopierst oder einen Screenshot machst.'],
    ['breaks', 'Pausen-Erinnerung', 'Nach ca. einer Stunde am Stück streckt sie sich und erinnert dich.'],
    ['hideFullscreen', 'Bei Vollbild ausblenden', 'Bei Filmen im Vollbild verschwindet sie, statt zuzuschauen.']
  ];
  const TOP_OPTS = [['bubbles', 'Sprechblasen', 'Kleine Kommentare über der Katze.'], ['sounds', 'Geräusche', 'Miauen und Schnurren beim Anklicken und Streicheln.'], ['autostart', 'Mit Windows starten', 'Die Katze ist nach dem Hochfahren direkt da.']];
  const GAME_OPTS = [['game', 'Spiel-Modus', 'Im Spiel zuschauen statt herumzulaufen.'], ['vision', 'Kills, Tode & Siege erkennen', 'Liest Spielmeldungen per Texterkennung (nur lokal).']];

  function optRow(el, list, top) {
    el.innerHTML = '';
    for (const [k, t, d] of list) {
      const o = document.createElement('div'); o.className = 'opt'; o.dataset.k = k; o.dataset.top = top ? 1 : '';
      o.innerHTML = `<div class="sw"></div><div><b>${t}</b><small>${d}</small></div>`;
      o.onclick = () => {
        const cur = top ? S[k] : S.features[k];
        save(top ? { [k]: !cur } : { features: { [k]: !cur } });
      };
      el.appendChild(o);
    }
  }

  function render() {
    if (!S) return;
    $('#name').value !== S.name && document.activeElement !== $('#name') && ($('#name').value = S.name || '');
    const look = S.look || {};
    document.querySelectorAll('#skins .tile').forEach(t => {
      t.classList.toggle('on', t.dataset.k === S.skin);
      drawTile(t.querySelector('canvas'), t.dataset.k, 'sit', { hat: look.hat, face: look.face, neck: look.neck }, 2);
    });
    const chipDraw = (sel, key) => document.querySelectorAll(sel + ' .chip').forEach(c => {
      c.classList.toggle('on', c.dataset.v === look[key]);
      const l = { hat: 'keins', face: 'keine', neck: 'keins' }; l[key] = c.dataset.v;
      const cv = c.querySelector('canvas');
      const f = frame(S.skin, 'sit'); const comp = A.compose(f, 'sit', S.skin, l) || f; const m = comp.meta;
      // Ausschnitt um den Kopf
      cv.width = 23; cv.height = 22; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 23, 22);
      const a = window.CAT_ANCHORS.sit; const pad = (comp.meta.padTop || 0);
      const cx = a.top[0] + (comp === f ? 0 : 6), cy = (key === 'neck' ? a.neck[1] - 8 : a.top[1] + 4) + pad;
      x.drawImage(comp.img, Math.round(cx - 11.5), Math.round(cy - 11), 23, 22, 0, 0, 23, 22);
    });
    chipDraw('#hats', 'hat'); chipDraw('#faces', 'face'); chipDraw('#necks', 'neck');
    document.querySelectorAll('#size button').forEach(b => b.classList.toggle('on', +b.dataset.v === +S.size));
    document.querySelectorAll('#activity button').forEach(b => b.classList.toggle('on', b.dataset.v === S.activity));
    document.querySelectorAll('.opt').forEach(o => o.classList.toggle('on', !!(o.dataset.top ? S[o.dataset.k] : S.features[o.dataset.k])));
  }

  // ------------------------------------------------------------ Live-Vorschau
  const stage = $('#stage');
  let t0 = performance.now();
  const SEQ = [['sit', 2.2], ['sit_blink', 0.18], ['sit', 1.4], ['sit_purr', 1.2], ['walkR', 3.2], ['loaf', 2], ['loaf_blink', 0.2], ['loaf', 1], ['walkL', 3.2], ['cheer', 1.4], ['sit_lick', 0.6], ['sit', 0.3], ['sit_lick', 0.6], ['sleep', 3]];
  const total = SEQ.reduce((a, b) => a + b[1], 0);
  function tick(now) {
    requestAnimationFrame(tick);
    if (!S) return;
    const dpr = window.devicePixelRatio || 1;
    const W = stage.clientWidth, H = stage.clientHeight;
    if (stage.width !== Math.round(W * dpr)) { stage.width = Math.round(W * dpr); stage.height = Math.round(H * dpr); }
    const x = stage.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, stage.width, stage.height);
    let t = ((now - t0) / 1000) % total, i = 0;
    while (t > SEQ[i][1]) { t -= SEQ[i][1]; i++; }
    const [step, dur] = SEQ[i];
    let pose = step, px = W * 0.5, dir = 1;
    const walkW = W * 0.5;
    // Position: läuft hin und her
    let base = 0; for (let k = 0; k < i; k++) { if (SEQ[k][0] === 'walkR') base += 1; if (SEQ[k][0] === 'walkL') base -= 1; }
    const xPos = f => W * 0.25 + walkW * f;
    if (step === 'walkR') { pose = 'walk_' + (Math.floor(t * 9) % 6); px = xPos(t / dur); }
    else if (step === 'walkL') { pose = 'walk_' + (Math.floor(t * 9) % 6); px = xPos(1 - t / dur); dir = -1; }
    else { px = xPos(base > 0 ? 1 : 0); dir = base > 0 ? -1 : 1; }
    if (step === 'cheer') pose = Math.floor(t * 6) % 2 ? 'cheer_1' : 'cheer_0';
    if (step === 'sleep') pose = (t % 2) < 1 ? 'sleep_0' : 'sleep_1';
    const f = frame(S.skin, pose);
    const comp = A.compose(f, pose, S.skin, S.look || {}) || f;
    const m = comp.meta, P = 2 * dpr;
    const flip = (m.facing || 1) !== dir;
    const gy = (H - 30) * dpr;
    const bob = step === 'cheer' ? -Math.abs(Math.sin(t * 7)) * 10 * dpr : 0;
    const ax = flip ? m.w - m.ax : m.ax;
    const dx = Math.round(px * dpr - ax * P), dy = Math.round(gy - m.ay * P + bob);
    if (flip) { x.save(); x.translate(dx + m.w * P, dy); x.scale(-1, 1); x.drawImage(comp.img, 0, 0, m.w * P, m.h * P); x.restore(); }
    else x.drawImage(comp.img, dx, dy, m.w * P, m.h * P);
  }

  // ------------------------------------------------------------ Start
  (async () => {
    ORDER.forEach(k => { img(k, 'sit'); });
    for (const p of ['sit_blink', 'sit_purr', 'loaf', 'loaf_blink', 'cheer_0', 'cheer_1', 'sit_lick', 'sleep_0', 'sleep_1', 'walk_0', 'walk_1', 'walk_2', 'walk_3', 'walk_4', 'walk_5']) ORDER.forEach(k => img(k, p));
    await ready();
    S = await api.invoke('settings-get');
    buildSkins();
    chipRow($('#hats'), HAT_ITEMS, 'hat'); chipRow($('#faces'), FACE_ITEMS, 'face'); chipRow($('#necks'), NECK_ITEMS, 'neck');
    const opts = $('#opts'); optRow(opts, TOP_OPTS, true);
    const extra = document.createElement('div'); extra.className = 'opts'; extra.style.marginTop = '10px';
    opts.after(extra); optRow(extra, OPTS, false);
    optRow($('#gameopts'), GAME_OPTS, false);
    document.querySelectorAll('#size button').forEach(b => b.onclick = () => save({ size: +b.dataset.v }));
    document.querySelectorAll('#activity button').forEach(b => b.onclick = () => save({ activity: b.dataset.v }));
    $('#name').oninput = e => { clearTimeout(window._nt); window._nt = setTimeout(() => save({ name: e.target.value.trim() || 'Mimi' }), 400); };
    const ds = await api.invoke('displays');
    $('#display').innerHTML = ds.map(d => `<option value="${d.id}">${d.label}${d.primary ? ' – Hauptbildschirm' : ''}</option>`).join('');
    if (S.displayId) $('#display').value = S.displayId;
    $('#display').onchange = e => save({ displayId: +e.target.value });
    // Logo (Katzenkopf aus dem Sitz-Bild)
    const lg = $('#logo').getContext('2d'); lg.imageSmoothingEnabled = false;
    const a = window.CAT_ANCHORS.sit; lg.drawImage(img('ginger', 'sit'), a.top[0] - 11, a.top[1] - 4, 22, 20, 0, 0, 20, 18);
    render();
    api.on('settings', s => { S = s; render(); });
    try { const v = await api.invoke('app-version'); if (v) $('#ver').textContent = 'Version ' + v; } catch (_) {}
    $('#upd').onclick = async () => { $('#updmsg').textContent = 'Suche …'; try { $('#updmsg').textContent = await api.invoke('check-update'); } catch (e) { $('#updmsg').textContent = 'Nicht möglich.'; } };
    requestAnimationFrame(tick);
    document.body.dataset.ready = '1';
  })();
})();

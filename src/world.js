/* Welt: Plattformen (Boden/Taskleiste, Fensteroberkanten, Spiel-HUD) */
(function (G) {
  'use strict';

  class World {
    constructor() {
      this.W = window.innerWidth; this.H = window.innerHeight;
      this.layout = null;
      this.windows = [];       // aus dem Hauptprozess
      this.fg = null;
      this.hud = [];           // aus der Bildschirm-Erkennung (Spiel)
      this.ui = [];            // erkannte Bildschirm-Elemente (Desktop)
      this.taskbarTop = null;  // Oberkante einer eingeblendeten Taskleiste
      this.platforms = [];
      this.byId = new Map();
      this.floor = { id: 'floor', x1: -1e6, x2: 1e6, y: this.H, kind: 'floor' };
    }

    setLayout(l) {
      this.layout = l;
      this.W = l.bounds.width; this.H = l.bounds.height;
      this.rebuild();
    }
    setWindows(data) {
      this.windows = data.windows || [];
      this.fg = data.fg || null;
      this.rebuild();
    }
    setHud(list) { this.hud = list || []; this.rebuild(); }
    setUi(list) { this.ui = list || []; this.rebuild(); }
    setTaskbar(top) { this.taskbarTop = (top == null ? null : top); this.rebuild(); }
    get floorY() { return this.taskbarTop != null ? Math.min(this.H, this.taskbarTop) : this.H; }

    rebuild() {
      const L = this.layout, W = this.W, H = this.H;
      const ox = L ? L.bounds.x : 0, oy = L ? L.bounds.y : 0;
      const plats = [];
      this.floor = { id: 'floor', x1: -1e6, x2: 1e6, y: this.floorY, kind: 'floor', taskbar: this.taskbarTop != null };
      plats.push(this.floor);
      const gm = L && L.gameMode;
      if (!gm && G.SETTINGS && G.SETTINGS.features.windows) {
        // Fenster in Overlay-Koordinaten, z: 0 = ganz oben
        const wins = this.windows.map(w => ({ id: w.id, z: w.z, x: w.x - ox, y: w.y - oy, w: w.w, h: w.h, max: w.max, fg: w.fg }))
          
          .filter(w => !w.max && w.y > this.minTop() && w.y < this.floorY - 60 && w.w >= 160 && w.x < W && w.x + w.w > 0);
        const all = this.windows.map(w => ({ z: w.z, x: w.x - ox, y: w.y - oy, w: w.w, h: w.h }));
        for (const w of wins) {
          // sichtbare Abschnitte der Oberkante (verdeckt durch Fenster darüber?)
          let segs = [[Math.max(0, w.x + 6), Math.min(W, w.x + w.w - 6)]];
          for (const o of all) {
            if (o.z >= w.z) continue;
            if (o.y < w.y + 4 && o.y + o.h > w.y - 46) segs = subtract(segs, o.x - 4, o.x + o.w + 4);
          }
          segs.forEach((s, i) => {
            if (s[1] - s[0] >= 90) plats.push({ id: 'w' + w.id + (i ? '_' + i : ''), win: w.id, x1: s[0], x2: s[1], y: w.y, kind: 'window', fg: w.fg, wx: w.x, ww: w.w, wh: w.h });
          });
        }
      }
      for (const h of this.hud) plats.push(Object.assign({ kind: 'hud' }, h));
      // Desktop-Elemente: nur wenn kein Spiel läuft und sie nicht unter der Taskleiste liegen
      if (!gm) for (const u of this.ui) if (u.y < this.floorY - 30 && u.y > this.minTop()) plats.push(Object.assign({ kind: 'ui' }, u));
      for (const e of this.extra || []) plats.push(e);
      this.platforms = plats;
      this.byId = new Map(plats.map(p => [p.id, p]));
    }

    // Fenster müssen so tief liegen, dass die Katze (auch beim Hüpfen) ganz zu sehen ist
    minTop() {
      const c = G.CAT; if (!c) return 150;
      // höchste Pose (Jubeln, 66px) + Platz für Mütze (14px) + Hüpfer (8px) + Rand
      return (66 + 14 + 8) * c.S + 14;
    }

    get(id) { return this.byId.get(id) || null; }

    // höchste Plattform unter Punkt (x, y) (für Landen)
    surfaceBelow(x, y, minY) {
      let best = null;
      for (const p of this.platforms) {
        if (x < p.x1 || x > p.x2) continue;
        if (p.y < (minY != null ? minY : y) - 0.5) continue;
        if (!best || p.y < best.y) best = p;
      }
      return best || this.floor;
    }

    // Plattform, deren Oberfläche zwischen y0 und y1 gekreuzt wird
    crossed(x, y0, y1) {
      let best = null;
      for (const p of this.platforms) {
        if (x < p.x1 || x > p.x2) continue;
        if (p.y >= y0 - 0.5 && p.y <= y1 + 0.5) { if (!best || p.y < best.y) best = p; }
      }
      return best;
    }

    windowPlatforms() { return this.platforms.filter(p => p.kind === 'window'); }
    uiPlatforms() { return this.platforms.filter(p => p.kind === 'ui'); }
    // alles, worauf man springen kann (ausser Boden)
    perches() { return this.platforms.filter(p => p.kind === 'window' || p.kind === 'ui' || p.kind === 'hud'); }
    hudPlatforms() { return this.platforms.filter(p => p.kind === 'hud'); }
    fgPlatform() { return this.platforms.find(p => p.kind === 'window' && p.fg) || null; }
  }

  function subtract(segs, a, b) {
    const out = [];
    for (const [s, e] of segs) {
      if (b <= s || a >= e) { out.push([s, e]); continue; }
      if (a > s) out.push([s, a]);
      if (b < e) out.push([b, e]);
    }
    return out;
  }

  G.World = World;
})(window);

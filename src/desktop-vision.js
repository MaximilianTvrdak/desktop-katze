/* =========================================================================
   Desktop-Erkennung: findet Oberkanten von Elementen auf dem Bildschirm
   (Kästen, Bilder, Leisten, Buttons, Bereiche einer Webseite), auf die sich
   die Katze setzen und zwischen denen sie springen kann.
   Alles bleibt lokal – es wird nichts gespeichert oder verschickt.
   ========================================================================= */
(function (G) {
  'use strict';

  class DesktopVision {
    constructor(opts) {
      this.onUi = opts.onUi || (() => {});
      this.masks = opts.masks || (() => []);          // Bereiche, die ignoriert werden (Katze, Sprechblase)
      this.layout = opts.layout || (() => null);       // { bounds, displayBounds }
      this.limits = opts.limits || (() => ({ minTop: 120, floor: window.innerHeight }));
      this.catPlat = opts.catPlat || (() => null);     // Plattform, auf der die Katze gerade steht
      this.paused = opts.paused || (() => false);      // z. B. während die Katze springt
      this.running = false;
      this.prev = [];
      this.nextId = 1;
      this.lastHash = 0;
    }

    async start() {
      if (this.running) return;
      this.running = true;
      const gen = this.gen = (this.gen || 0) + 1;
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 2, max: 4 } }, audio: false });
        if (!this.running || gen !== this.gen) { stream.getTracks().forEach(t => t.stop()); return; }
        this.attach(stream);
        await this.video.play();
        if (!this.running || gen !== this.gen) { stream.getTracks().forEach(t => t.stop()); return; }
        clearInterval(this.t);
        this.t = setInterval(() => { try { this.analyze(); } catch (e) { /* nächstes Mal */ } }, 1100);
      } catch (e) {
        console.warn('Desktop-Erkennung nicht möglich:', e && e.message);
        this.running = false;
      }
    }
    attach(stream) {
      this.stream = stream;
      this.video = document.createElement('video');
      this.video.muted = true; this.video.srcObject = stream;
      this.canvas = document.createElement('canvas');
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    }
    stop() {
      this.running = false;
      this.gen = (this.gen || 0) + 1;
      clearInterval(this.t);
      if (this.stream) this.stream.getTracks().forEach(t => t.stop());
      this.stream = null; this.video = null;
      this.prev = []; this.onUi([]);
    }

    // Analyse eines Bildes. source: Video, Canvas oder Bild (für Tests direkt aufrufbar)
    analyze(source) {
      const src = source || this.video;
      if (!src) return;
      if (this.paused()) return this.prev;   // nicht mitten im Sprung die Ziele verändern
      const vw = src.videoWidth || src.width, vh = src.videoHeight || src.height;
      if (!vw || !vh || (src.readyState !== undefined && src.readyState < 2)) return;
      const DW = 480, DH = Math.max(1, Math.round(DW * vh / vw));
      const c = this.canvas || (this.canvas = document.createElement('canvas'));
      const x = this.ctx || (this.ctx = c.getContext('2d', { willReadFrequently: true }));
      c.width = DW; c.height = DH;
      x.drawImage(src, 0, 0, DW, DH);
      const d = x.getImageData(0, 0, DW, DH).data;

      // Koordinaten: Bildschirm-Zelle -> Overlay-CSS-Pixel
      const L = this.layout();
      const db = (L && L.displayBounds) || { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
      const ob = (L && L.bounds) || db;
      const sx = db.width / DW, sy = db.height / DH, offx = ob.x - db.x, offy = ob.y - db.y;
      const toCellX = px => (px + offx) / sx, toCellY = py => (py + offy) / sy;

      // unverändertes Bild? dann nichts tun
      let hash = 0;
      for (let i = 0; i < d.length; i += 97) hash = (hash * 31 + d[i]) | 0;
      const masks = this.masks().filter(Boolean);
      const maskKey = masks.map(m => Math.round(m.x / 20) + ',' + Math.round(m.y / 20)).join('|');
      if (hash === this.lastHash && maskKey === this.lastMaskKey) return;
      this.lastHash = hash; this.lastMaskKey = maskKey;

      const mcells = masks.map(m => ({ x0: Math.floor(toCellX(m.x)) - 2, x1: Math.ceil(toCellX(m.x + m.w)) + 2, y0: Math.floor(toCellY(m.y)) - 3, y1: Math.ceil(toCellY(m.y + m.h)) + 2 }));
      const masked = (cx, cy) => mcells.some(m => cx >= m.x0 && cx <= m.x1 && cy >= m.y0 && cy <= m.y1);
      const diff = (i, j) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);

      // Kantenpunkte: deutlicher Wechsel (über 1–2 Reihen, wegen Schatten/Verkleinerung),
      // darüber ruhig (Platz für die Katze), darunter geschlossene Fläche
      const edge = new Uint8Array(DW * DH);
      const R = DW * 4;
      // häufigste Farbe = Hintergrund (für die Unterscheidung Ober- vs. Unterkante)
      const hist = new Map();
      for (let i = 0; i < d.length; i += 4 * 7) { const k = (d[i] >> 2) << 12 | (d[i + 1] >> 2) << 6 | (d[i + 2] >> 2); hist.set(k, (hist.get(k) || 0) + 1); }
      let bgKey = 0, bgN = 0; for (const [k, n] of hist) if (n > bgN) { bgN = n; bgKey = k; }
      const bg = [((bgKey >> 12) & 63) * 4 + 2, ((bgKey >> 6) & 63) * 4 + 2, (bgKey & 63) * 4 + 2];
      const isBg = i => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) <= 10;
      for (let cy = 5; cy < DH - 2; cy++) {
        for (let cx = 0; cx < DW; cx++) {
          const i = (cy * DW + cx) * 4;
          const jump1 = diff(i, i - R), jump2 = diff(i, i - 2 * R);
          if (jump1 < 22 && jump2 < 28) continue;
          const a = jump1 >= 22 ? i - R : i - 2 * R;          // erste Reihe oberhalb der Kante
          if (diff(a, a - R) > 18) continue;                                  // darüber ruhig
          if (cy + 2 >= DH || diff(i + 2 * R, i + R) > 30) continue;           // darunter Fläche
          if ((isBg(i + 2 * R) || (cy + 3 < DH && isBg(i + 3 * R))) && (!isBg(a) || !isBg(a - R))) continue;   // Unterkante eines Elements (auch mit Schatten)
          if (masked(cx, cy)) continue;
          // nur die oberste Reihe eines Übergangs markieren
          if (jump1 < 22 && edge[(cy - 1) * DW + cx]) continue;
          edge[cy * DW + cx] = 1;
        }
      }
      // waagerechte Läufe (±1 Zeile Toleranz, kleine Lücken erlaubt)
      const minLen = Math.max(12, Math.ceil(70 / sx));
      const segs = [];
      for (let cy = 3; cy < DH - 2; cy++) {
        const on = cx => edge[cy * DW + cx] || edge[(cy - 1) * DW + cx] || edge[(cy + 1) * DW + cx];
        let cx = 0;
        while (cx < DW) {
          if (!edge[cy * DW + cx]) { cx++; continue; }
          const x0 = cx; let gap = 0, last = cx;
          while (cx < DW && gap <= 1) { if (on(cx)) { gap = 0; last = cx; } else gap++; cx++; }
          if (last - x0 + 1 >= minLen) segs.push({ x0, x1: last, cy });
        }
      }
      // in Overlay-Koordinaten umrechnen und filtern
      const lim = this.limits();
      let plats = segs.map(s => ({ x1: s.x0 * sx - offx + 4, x2: (s.x1 + 1) * sx - offx - 4, y: s.cy * sy - offy }))
        .filter(p => p.x2 - p.x1 >= 70 && p.y > lim.minTop && p.y < lim.floor - 30 && p.x2 > 0 && p.x1 < ob.width);
      // Doppelte (fast gleiche Höhe, überlappend) zusammenfassen – längere gewinnen
      plats.sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1));
      const out = [];
      for (const p of plats) {
        if (out.some(o => Math.abs(o.y - p.y) < 10 && overlap(o, p) > 0.5 * Math.min(o.x2 - o.x1, p.x2 - p.x1))) continue;
        out.push(p);
        if (out.length >= 40) break;
      }
      // stabile IDs (damit die Katze nicht bei jeder Analyse herunterfällt).
      // Teile, die nur von der Katze/Sprechblase verdeckt sind, gehören weiter zum Element.
      const coveredSpan = (xa, xb, y) => xb - xa < 2 || masks.some(m => m.x <= xa + 30 && m.x + m.w >= xb - 30 && m.y - 24 <= y && m.y + m.h + 24 >= y);
      const merged = [];
      for (const p of out) {
        const m = this.prev.find(o => Math.abs(o.y - p.y) <= 6 && overlap(o, p) >= 0.6 * Math.min(o.x2 - o.x1, p.x2 - p.x1));
        if (m) {
          p.id = m.id; p.y = m.y;   // ruhig halten
          if (p.x1 > m.x1 && coveredSpan(m.x1, p.x1, p.y)) p.x1 = m.x1;
          if (p.x2 < m.x2 && coveredSpan(p.x2, m.x2, p.y)) p.x2 = m.x2;
          const dup = merged.find(q => q.id === p.id);
          if (dup) { dup.x1 = Math.min(dup.x1, p.x1); dup.x2 = Math.max(dup.x2, p.x2); continue; }
        } else p.id = 'ui' + (this.nextId++);
        merged.push(p);
      }
      out.length = 0; out.push(...merged);
      // Plattform der Katze behalten, wenn sie die Kante nur verdeckt
      const cp = this.catPlat();
      if (cp && cp.kind === 'ui' && !out.some(p => p.id === cp.id)) {
        const cy = Math.round(toCellY(cp.y));
        let support = 0;
        for (let cx = Math.max(0, Math.floor(toCellX(cp.x1))); cx <= Math.min(DW - 1, Math.ceil(toCellX(cp.x2))); cx++) {
          for (let dy = -2; dy <= 2; dy++) if (cy + dy > 0 && cy + dy < DH && edge[(cy + dy) * DW + cx]) { support++; break; }
        }
        const masksCat = mcells.length > 0;
        if (support >= 4 || (masksCat && support >= 1)) out.push({ id: cp.id, x1: cp.x1, x2: cp.x2, y: cp.y });
      }
      this.prev = out;
      this.onUi(out.map(p => ({ id: p.id, x1: p.x1, x2: p.x2, y: p.y, kind: 'ui' })));
      return out;
    }
  }
  function overlap(a, b) { return Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)); }

  G.DesktopVision = DesktopVision;
})(window);

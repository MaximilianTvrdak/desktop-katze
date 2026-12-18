/* =========================================================================
   Bildschirm-Erkennung (nur im Spiel-Modus aktiv, alles bleibt lokal)
   1) HUD-Erkennung: Bereiche, die sich nicht bewegen, während das Spielbild
      sich bewegt (Waffenleiste, Anzeigen) -> Oberkanten werden zu Plattformen.
   2) Texterkennung (Tesseract, offline): Kill / Tod / Sieg.
   ========================================================================= */
(function (G) {
  'use strict';
  const GW = 192, GH = 108;  // Analyse-Raster

  class Vision {
    constructor(opts) {
      this.onHud = opts.onHud || (() => {});
      this.onEvent = opts.onEvent || (() => {});
      this.catRect = opts.catRect || (() => null);
      this.running = false;
      this.worker = null; this.workerLoading = false;
      this.lastEvent = {};
      this.reset();
    }
    reset() {
      this.prev = null;
      this.motion = new Float32Array(GW * GH);
      this.frames = 0;
      this.hud = [];
    }

    async start() {
      if (this.running) return;
      this.running = true;
      const gen = this.gen = (this.gen || 0) + 1;
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5, max: 8 } }, audio: false });
        if (!this.running || gen !== this.gen) { stream.getTracks().forEach(t => t.stop()); return; }
        this.stream = stream;
        this.video = document.createElement('video');
        this.video.muted = true; this.video.srcObject = this.stream;
        await this.video.play();
        if (!this.running || gen !== this.gen) { stream.getTracks().forEach(t => t.stop()); return; }
        clearInterval(this.t1); clearInterval(this.t2);
        this.small = document.createElement('canvas'); this.small.width = GW; this.small.height = GH;
        this.sctx = this.small.getContext('2d', { willReadFrequently: true });
        this.big = document.createElement('canvas');
        this.bctx = this.big.getContext('2d', { willReadFrequently: true });
        this.reset();
        this.t1 = setInterval(() => this.tick(), 260);
        this.t2 = setInterval(() => this.ocr(), 1200);
      } catch (e) {
        console.warn('Bildschirmaufnahme nicht möglich:', e && e.message);
        this.running = false;
      }
    }

    stop() {
      this.running = false;
      this.gen = (this.gen || 0) + 1;
      clearInterval(this.t1); clearInterval(this.t2);
      if (this.stream) this.stream.getTracks().forEach(t => t.stop());
      this.stream = null; this.video = null;
      this.hud = []; this.onHud([]);
      if (this.worker) { this.worker.terminate().catch(() => {}); this.worker = null; }
    }

    // ---------------------------------------------------------------- HUD
    tick() {
      if (!this.video || this.video.readyState < 2) return;
      const c = this.sctx;
      c.drawImage(this.video, 0, 0, GW, GH);
      const img = c.getImageData(0, 0, GW, GH).data;
      const lum = new Float32Array(GW * GH);
      for (let i = 0; i < GW * GH; i++) lum[i] = img[i * 4] * 0.3 + img[i * 4 + 1] * 0.59 + img[i * 4 + 2] * 0.11;
      // Katze selbst ausblenden (sie bewegt sich und gehört nicht zum Spiel)
      const vw = this.video.videoWidth || 1920, vh = this.video.videoHeight || 1080;
      const cr = this.catRect();
      let mask = null;
      if (cr) {
        const sx = GW / window.innerWidth, sy = GH / window.innerHeight;
        mask = { x0: Math.floor((cr.x - 10) * sx), y0: Math.floor((cr.y - 30) * sy), x1: Math.ceil((cr.x + cr.w + 10) * sx), y1: Math.ceil((cr.y + cr.h + 4) * sy) };
      }
      if (this.prev) {
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
          if (mask && x >= mask.x0 && x <= mask.x1 && y >= mask.y0 && y <= mask.y1) continue;
          const i = y * GW + x;
          const d = Math.abs(lum[i] - this.prev[i]);
          this.motion[i] = this.motion[i] * 0.93 + d * 0.07;
        }
        this.frames++;
      }
      this.prev = lum;
      if (this.frames % 8 === 0 && this.frames >= 30) this.findPlatforms(lum, mask);
    }

    findPlatforms(lum, mask) {
      const m = this.motion;
      const sorted = Array.from(m).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length * 0.5)];
      const p75 = sorted[Math.floor(sorted.length * 0.75)];
      if (p75 < 2.0) return;                       // Szene steht – nichts Neues lernen
      const thr = Math.max(0.6, median * 0.22);
      const dyn = Math.max(thr * 3, median * 0.6);
      const mark = new Uint8Array(GW * GH);
      for (let y = Math.floor(GH * 0.12); y < GH - 2; y++) for (let x = 1; x < GW - 1; x++) {
        const i = y * GW + x;
        if (m[i] > thr || m[i + GW] > thr) continue;           // selbst statisch (2 Zeilen)
        if (m[i - GW] < dyn && m[i - 2 * GW] < dyn) continue;  // darüber muss Bewegung sein
        if (Math.abs(lum[i] - lum[i - GW]) < 10 && Math.abs(lum[i + GW] - lum[i - GW]) < 10) continue; // sichtbare Kante
        if (mask && x >= mask.x0 && x <= mask.x1 && y >= mask.y0 && y <= mask.y1) continue;
        mark[i] = 1;
      }
      // horizontale Läufe sammeln (±1 Zeile Toleranz)
      const segs = [];
      for (let y = Math.floor(GH * 0.12); y < GH - 2; y++) {
        let x = 0;
        while (x < GW) {
          const on = xx => mark[y * GW + xx] || mark[(y - 1) * GW + xx] || mark[(y + 1) * GW + xx];
          if (!on(x)) { x++; continue; }
          let x0 = x, gaps = 0;
          while (x < GW && (on(x) || (gaps < 3 && [1, 2, 3].some(k => x + k < GW && on(x + k))))) { if (!on(x)) gaps++; else gaps = 0; x++; }
          if (x - x0 >= 6) segs.push({ x0, x1: x - 1, y });
        }
      }
      // ähnliche Segmente zusammenführen, längste behalten
      segs.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
      const out = [];
      for (const s of segs) {
        if (out.some(o => Math.abs(o.y - s.y) <= 2 && s.x0 <= o.x1 + 2 && s.x1 >= o.x0 - 2)) continue;
        out.push(s);
        if (out.length >= 8) break;
      }
      const W = window.innerWidth, H = window.innerHeight;
      const plats = out.map(s => {
        const x1 = s.x0 * W / GW, x2 = (s.x1 + 1) * W / GW, y = (s.y + 1) * H / GH + 2;
        return { id: 'hud_' + Math.round(x1 / 40) + '_' + Math.round(y / 16), x1, x2, y, kind: 'hud' };
      }).filter(p => p.x2 - p.x1 >= 60 && p.y > 80);
      // Waffenleiste: lange Kante unten rechts
      const hb = plats.filter(p => p.y > H * 0.7 && p.x1 > W * 0.4 && (p.x2 - p.x1) > W * 0.1).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0];
      if (hb) hb.hotbar = true;
      const key = plats.map(p => p.id).join(',');
      if (key !== this.hudKey) { this.hudKey = key; this.hud = plats; this.onHud(plats); }
    }

    // ---------------------------------------------------------------- Texterkennung
    async ensureWorker() {
      if (this.worker || this.workerLoading || !G.Tesseract) return this.worker;
      this.workerLoading = true;
      try {
        const base = new URL('../', location.href).href;
        this.worker = await G.Tesseract.createWorker(['eng', 'deu'], 1, {
          workerPath: base + 'node_modules/tesseract.js/dist/worker.min.js',
          corePath: base + 'node_modules/tesseract.js-core',
          langPath: base + 'assets/tessdata',
          gzip: false, workerBlobURL: false, cacheMethod: 'none', logger: () => {}
        });
        await this.worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜabcdefghijklmnopqrstuvwxyzäöüß0123456789#!. ' });
      } catch (e) {
        console.warn('Texterkennung nicht verfügbar:', e && e.message);
        this.worker = null;
      }
      this.workerLoading = false;
      return this.worker;
    }

    regionCanvas(rx, ry, rw, rh) {
      const v = this.video, vw = v.videoWidth, vh = v.videoHeight;
      const sx = rx * vw, sy = ry * vh, sw = rw * vw, sh = rh * vh;
      const tw = Math.min(900, sw), th = Math.round(sh * tw / sw);
      const c = this.big; c.width = tw; c.height = th;
      const x = this.bctx;
      x.drawImage(v, sx, sy, sw, sh, 0, 0, tw, th);
      const d = x.getImageData(0, 0, tw, th), p = d.data;
      let bright = 0;
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
        // heller, eher farbarmer Text (weiß / gelb) -> schwarz auf weiß
        const on = mn > 185 || (r > 210 && g > 190 && b < 120) || (mx > 230 && mn > 150);
        const v2 = on ? 0 : 255;
        if (on) bright++;
        p[i] = p[i + 1] = p[i + 2] = v2; p[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      return { canvas: c, fill: bright / (tw * th) };
    }

    async ocr() {
      if (!this.video || this.video.readyState < 2 || this.busy) return;
      if (!G.SETTINGS || !G.SETTINGS.features.vision) return;
      this.busy = true;
      try {
        const w = await this.ensureWorker();
        if (!w) return;
        // abwechselnd: Mitte (Sieg/Platzierung/Tod) und unteres Mittelfeld (Eliminierungen)
        this.flip = !this.flip;
        const reg = this.flip ? [0.22, 0.12, 0.56, 0.42] : [0.28, 0.52, 0.44, 0.3];
        const { canvas, fill } = this.regionCanvas(...reg);
        if (fill < 0.002 || fill > 0.35) return;   // kein Text oder zu viel Weiß
        const res = await w.recognize(canvas);
        const text = (res && res.data && res.data.text || '').toUpperCase().replace(/[^A-Z0-9ÄÖÜ#! ]+/g, ' ').replace(/\s+/g, ' ');
        if (text.trim().length < 4) return;
        this.classify(text);
      } catch (e) { /* ignorieren */ }
      finally { this.busy = false; }
    }

    classify(t) {
      // Satzzeichen/Rauschen der Texterkennung entfernen ("ELIMINATED!BY" -> "ELIMINATED BY")
      t = ' ' + String(t).toUpperCase().replace(/[^A-Z0-9#ÄÖÜ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
      let ev = null;
      if (/VICTORY ROYALE|VICTORY|SIEGESKÖNIG|GEWONNEN|WINNER|#1\b/.test(t)) ev = 'victory';
      else if (/ELIMINATED BY|ELIMINIERT VON|VON \S+( \S+)? ELIMINIERT|YOU WERE ELIMINATED|DU WURDEST|YOU DIED|WASTED|GAME OVER|DEFEAT|NIEDERLAGE|SPECTATING|ZUSCHAUEN|YOU PLACED|DU HAST PLATZ|PLATZIERUNG/.test(t)) ev = 'death';
      else if (/ELIMINATED|ELIMINIERT|ELIMINATION|KNOCKED|NIEDERGESTRECKT|HEADSHOT|DOUBLE KILL|TRIPLE KILL|KILL/.test(t)) ev = 'kill';
      if (!ev) return;
      const now = Date.now();
      if (now - (this.lastEvent[ev] || 0) < (ev === 'kill' ? 4000 : 12000)) return;
      this.lastEvent[ev] = now;
      this.onEvent(ev);
    }
  }

  G.Vision = Vision;
})(window);

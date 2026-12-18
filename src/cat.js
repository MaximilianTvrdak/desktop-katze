/* =========================================================================
   Die Katze: Zustände, Bewegung (Laufen, Springen, Klettern, Fallen),
   Posen-Auswahl und Zeichnen.
   ========================================================================= */
(function (G) {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GRAV = 2300;

  class Cat {
    constructor(world, sprites) {
      this.world = world;
      this.sprites = sprites;         // {skin -> {pose -> {img, alpha, meta}}}
      this.skin = 'ginger';
      this.S = 2;                     // CSS-Pixel pro Sprite-Pixel
      this.x = world.W * 0.3; this.y = world.floorY; this.dir = 1;
      this.plat = 'floor';
      this.vx = 0; this.vy = 0;
      this.state = 'sit'; this.st = 0; this.d = {};
      this.plan = []; this.after = null;
      this.pose = 'sit'; this.bob = 0; this.shake = 0;
      this.nextBlink = rnd(2, 5); this.blinkT = 0;
      this.mood = { energy: 1, happy: 0.6 };
      this.hidden = false;            // z.B. ausserhalb des Bildschirms
      this.lastPlatPos = null;
      this.onLand = null;
      this.held = false;
      this.petLevel = 0;
      this.lookAt = null;
    }

    // ------------------------------------------------------------ Hilfen
    get h() { return 58 * this.S; }                 // ungefähre Höhe
    get speedWalk() { return 34 * this.S; }
    get speedRun() { return 120 * this.S; }
    platform() { return this.world.get(this.plat) || null; }
    isBusy() { return ['air', 'jumpPrep', 'fall', 'held', 'climb', 'land', 'hang'].includes(this.state); }
    isMoving() { return ['walk', 'run', 'air', 'jumpPrep', 'fall', 'climb', 'land'].includes(this.state) || this.plan.length > 0; }

    set(state, d) {
      this.state = state; this.st = 0; this.d = d || {};
    }

    // Tätigkeit, die nach dem Ankommen ausgeführt wird
    idle(kind, dur) {
      this.plan = []; this.after = null; this.onDone = null;
      const D = dur || 0;
      switch (kind) {
        case 'loaf': this.set('loaf', { dur: D || rnd(14, 40) }); break;
        case 'sleep': this.set('sleep', { dur: D || rnd(60, 180) }); break;
        case 'groom': this.set('groom', { dur: D || rnd(3, 6) }); break;
        case 'yawn': this.set('yawn', { dur: 1.3 }); break;
        case 'stretch': this.set('stretch', { dur: 1.6 }); break;
        case 'belly': this.set('belly', { dur: D || 4 }); break;
        case 'watch': this.set('sit', { dur: D || rnd(10, 30), watch: true }); break;
        default: this.set('sit', { dur: D || rnd(4, 12) });
      }
    }

    // ------------------------------------------------------------ Navigation
    // Ziel: Plattform-ID + x. then = Callback beim Ankommen
    goTo(platId, tx, then, run) {
      const W = this.world;
      const target = W.get(platId) || W.floor;
      tx = clamp(tx, target.x1 + 14, target.x2 - 14);
      const cur = this.platform() || W.floor;
      const steps = [];
      const mode = run ? 'run' : 'walk';
      if (target.id === cur.id) {
        steps.push({ t: mode, x: tx });
      } else {
        const rise = cur.y - target.y;   // >0: Ziel liegt höher
        // Absprungpunkt auf aktueller Plattform, möglichst nah am Ziel
        const nearX = clamp(clamp(tx, target.x1, target.x2), cur.x1 + 10, cur.x2 - 10);
        const landX = clamp(nearX, target.x1 + 18, target.x2 - 18);
        const gap = Math.abs(landX - nearX);
        // große Sprünge erlaubt (bis 3/4 der Bildschirmhöhe), damit sie auch hohe Elemente erreicht
        const maxRise = Math.max(330 * this.S / 2 + 120, this.world.H * 0.75);
        if (rise <= maxRise && gap <= 420) {
          let takeoff = nearX;
          if (rise > 20 && gap < 40) {
            // senkrecht nach oben springen sieht komisch aus: etwas Anlauf
            const side = (nearX - target.x1 > target.x2 - nearX) ? 1 : -1;
            const cand = clamp(nearX + side * 50, cur.x1 + 10, cur.x2 - 10);
            if (cand < target.x1 || cand > target.x2 || rise < 0) takeoff = cand;
          }
          steps.push({ t: mode, x: takeoff });
          steps.push({ t: 'jump', plat: target.id, x: landX });
          if (Math.abs(tx - landX) > 4) steps.push({ t: mode, x: tx });
        } else if (rise > maxRise && target.kind === 'window' && target.wx != null) {
          // zu hoch: an der Fensterkante hochklettern
          const left = Math.abs(this.x - target.wx) < Math.abs(this.x - (target.wx + target.ww));
          const wallX = left ? target.wx : target.wx + target.ww;
          const standX = wallX + (left ? -1 : 1) * 2;
          if (standX > cur.x1 && standX < cur.x2) {
            steps.push({ t: mode, x: standX });
            steps.push({ t: 'climb', wallX, side: left ? 1 : -1, topY: target.y, plat: target.id });
            steps.push({ t: mode, x: tx });
          } else return false;
        } else if (rise < 0) {
          // nach unten: zur Kante laufen und herunterspringen
          const edgeX = tx < cur.x1 ? cur.x1 + 4 : tx > cur.x2 ? cur.x2 - 4 : (tx - cur.x1 < cur.x2 - tx ? cur.x1 + 4 : cur.x2 - 4);
          steps.push({ t: mode, x: edgeX });
          const lx = clamp(edgeX + (edgeX <= cur.x1 + 5 ? -40 : 40), target.x1 + 14, target.x2 - 14);
          steps.push({ t: 'jump', plat: target.id, x: lx });
          steps.push({ t: mode, x: tx });
        } else return false;
      }
      this.plan = steps; this.after = then || null;
      this.nextStep();
      return true;
    }

    nextStep() {
      const s = this.plan.shift();
      if (!s) {
        const cb = this.after; this.after = null;
        if (cb) cb(); else this.idle('sit');
        return;
      }
      if (s.t === 'walk' || s.t === 'run') {
        if (Math.abs(s.x - this.x) < 3) return this.nextStep();
        if (s.t === 'walk' && Math.abs(s.x - this.x) > 450) s.t = 'run';   // weite Strecken rennen
        this.dir = s.x > this.x ? 1 : -1;
        this.set(s.t, { tx: s.x });
      } else if (s.t === 'jump') {
        this.prepareJump(s.plat, s.x);
      } else if (s.t === 'climb') {
        this.dir = s.side;
        this.x = s.wallX;
        this.plat = null;   // hängt jetzt an der Wand, nicht mehr auf dem Boden
        this.set('climb', s);
      }
    }

    prepareJump(platId, lx, quick) {
      const target = this.world.get(platId) || this.world.floor;
      this.dir = lx >= this.x ? 1 : -1;
      this.set('jumpPrep', { plat: target.id, lx, dur: quick ? 0.08 : 0.24 });
    }

    launch(platId, lx) {
      const target = this.world.get(platId) || this.world.floor;
      const x0 = this.x, y0 = this.y, x1 = lx, y1 = target.y;
      const dx = x1 - x0;
      const apex = Math.min(y0, y1) - (28 + Math.abs(dx) * 0.18) * Math.max(1, this.S / 2);
      const vy0 = -Math.sqrt(2 * GRAV * Math.max(4, y0 - apex));
      const tUp = -vy0 / GRAV;
      const tDown = Math.sqrt(2 * Math.max(0, y1 - apex) / GRAV);
      const T = Math.max(0.15, tUp + tDown);
      this.vx = dx / T; this.vy = vy0;
      this.plat = null;
      this.set('air', { target: target.id, T, lx: x1, x0, y0, vx: this.vx, vy0 });
      if (G.Sound) G.Sound.play('jump');
    }

    fall(startled) {
      this.plan = []; this.after = null;
      this.plat = null;
      if (this.state !== 'air') { this.vx = this.vx || 0; this.vy = Math.min(this.vy || 0, 0); }
      this.set('fall', { startled: !!startled });
    }

    // ------------------------------------------------------------ Update
    update(dt) {
      this.st += dt;
      const W = this.world;
      const p = this.platform();

      // ohne Plattform, aber nicht in der Luft (z. B. unterbrochenes Hervorlugen) -> fallen
      if (!this.plat && !this.isAirborne() && !['peek', 'offscreen', 'jumpPrep'].includes(this.state)) this.fall(false);

      // auf einer Plattform: mitfahren / herunterfallen
      if (this.plat && !this.isAirborne()) {
        if (!p) { this.fall(true); }
        else {
          if (p.kind === 'window' && this.lastPlatPos && this.lastPlatPos.id === p.win) {
            const dxw = p.wx - this.lastPlatPos.x, dyw = p.y - this.lastPlatPos.y;
            if (Math.abs(dxw) > 140 || Math.abs(dyw) > 90) { this.fall(true); this.vx = dxw * 2; }
            else { this.x += dxw; }
          }
          if (this.plat) {
            this.y = p.y;
            if (p.kind !== 'floor' && (this.x < p.x1 - 6 || this.x > p.x2 + 6) && !['walk', 'run'].includes(this.state)) this.fall(false);
          }
        }
      }
      const pp = this.platform();
      this.lastPlatPos = pp && pp.kind === 'window' ? { id: pp.win, x: pp.wx, y: pp.y } : null;

      switch (this.state) {
        case 'walk': case 'run': this.updMove(dt); break;
        case 'jumpPrep': if (this.st >= this.d.dur) this.launch(this.d.plat, this.d.lx); break;
        case 'air': this.updAir(dt); break;
        case 'fall': this.updFall(dt); break;
        case 'land': if (this.st > 0.32) { this.set('stand0'); this.nextStep(); } break;
        case 'climb': this.updClimb(dt); break;
        case 'held': break;
        case 'hang':
          if (this.st > (this.d.dur || 0.8)) {
            // Anker wechselt von "oben" (Pfoten) zu "Füße", dann loslassen
            const sk = this.sprites[this.skin] || this.sprites.ginger;
            const hm = sk && sk.hang ? sk.hang.meta.h : 80;
            if (this.d.top) this.y = this.y + hm * this.S * 0.9;
            this.vx = 0; this.vy = 60;
            this.fall(true);
          } else if (this.d.top) this.x += Math.sin(this.st * 5) * 0.3;   // leicht baumeln
          break;
        case 'spin':                       // Schwanzjagd: im Kreis drehen
          if (Math.floor(this.st / 0.14) % 2 !== this.d.k) { this.d.k = Math.floor(this.st / 0.14) % 2; this.dir = -this.dir; }
          if (this.st >= this.d.dur) this.finishActivity();
          break;
        default:
          if (this.d.dur && this.st >= this.d.dur) this.finishActivity();
      }
      // Blinzeln
      this.blinkT -= dt;
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) { this.blinkT = 0.16; this.nextBlink = rnd(2.2, 6); }
    }
    grabTop() {
      this.plan = []; this.after = null; this.onDone = null;
      this.plat = null; this.vx = 0; this.vy = 0;
      this.y = 2;                          // Pfoten an der Oberkante (Anker "oben")
      this.set('hang', { dur: 1.4 + Math.random() * 1.2, top: true });
      if (this.onGrabTop) this.onGrabTop();
    }

    isAirborne() { return this.state === 'air' || this.state === 'fall' || this.state === 'held' || this.state === 'climb' || this.state === 'hang'; }

    finishActivity() {
      const s = this.state;
      if (this.onDone) { const f = this.onDone; this.onDone = null; f(); return; }
      if (s === 'stretch' || s === 'yawn') return this.idle('sit', rnd(3, 6));
      this.set('decide');
    }

    updMove(dt) {
      const sp = this.state === 'run' ? this.speedRun : this.speedWalk;
      const tx = this.d.tx;
      const step = sp * dt * (this.state === 'walk' ? (this.d.slow ? 0.6 : 1) : 1);
      const p = this.platform() || this.world.floor;
      if (Math.abs(tx - this.x) <= step) { this.x = tx; this.nextStep(); return; }
      this.dir = tx > this.x ? 1 : -1;
      this.x += this.dir * step;
      // Plattform-Kante (nur Fenster/HUD)
      if (p.kind !== 'floor' && (this.x < p.x1 || this.x > p.x2)) { this.x = clamp(this.x, p.x1, p.x2); this.nextStep(); }
      // Bildschirmrand: Boden "umwickeln" – Katze läuft hinaus und kommt auf der anderen Seite wieder
      if (p.kind === 'floor') {
        const m = 70 * this.S / 2 + 40, Wd = this.world.W;
        if (this.x < -m) { this.x = Wd + m - 2; this.plan = this.plan.map(s => s.x != null && s.t !== 'jump' ? Object.assign({}, s, { x: s.x + Wd + 2 * m }) : s); this.d.tx += Wd + 2 * m; }
        else if (this.x > Wd + m) { this.x = -m + 2; this.plan = this.plan.map(s => s.x != null && s.t !== 'jump' ? Object.assign({}, s, { x: s.x - Wd - 2 * m }) : s); this.d.tx -= Wd + 2 * m; }
      }
    }

    updAir(dt) {
      const y0 = this.y;
      // exakte Flugbahn (unabhängig von der Bildrate): Position aus der Flugzeit berechnen
      const t = this.st, d = this.d;
      if (d.y0 != null) { this.vy = d.vy0 + GRAV * t; this.x = d.x0 + d.vx * t; this.y = d.y0 + d.vy0 * t + 0.5 * GRAV * t * t; }
      else { this.vy += GRAV * dt; this.x += this.vx * dt; this.y += this.vy * dt; }
      if (this.vy > 0) {
        const tgt = this.world.get(this.d.target);
        // Zielplattform erreicht?
        if (tgt && this.y >= tgt.y && y0 <= tgt.y + 2 && this.x >= tgt.x1 - 10 && this.x <= tgt.x2 + 10) return this.land(tgt);
        const c = this.world.crossed(this.x, y0, this.y);
        if (c && (this.st > 0.12)) return this.land(c);
      }
      if (this.y > this.world.floorY + 200) { this.y = this.world.floorY; this.land(this.world.floor); }
    }

    updFall(dt) {
      const y0 = this.y;
      this.vy += GRAV * dt;
      this.vx *= Math.pow(0.4, dt);
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.x = clamp(this.x, 10, this.world.W - 10);
      // nach oben geworfen: an der oberen Bildschirmkante festkrallen
      if (this.vy < 0 && this.y - this.h * 0.9 < 2) { this.grabTop(); return; }
      const c = this.world.crossed(this.x, y0, this.y);
      if (c && this.vy > 0) return this.land(c, true);
      if (this.y >= this.world.floorY) { this.y = this.world.floorY; this.land(this.world.floor, true); }
    }

    land(p, fromFall) {
      this.y = p.y; this.plat = p.id; this.vx = 0; this.vy = 0;
      if (p.kind === 'floor') this.x = this.x; else this.x = clamp(this.x, p.x1 + 4, p.x2 - 4);
      const startled = this.d && this.d.startled;
      this.set('land', {});
      if (G.Sound) G.Sound.play('land');
      if (this.onLand) { const f = this.onLand; this.onLand = null; f(p); }
      if (fromFall && this.plan.length === 0 && !this.after) {
        this.after = () => { if (startled) this.idle('groom', rnd(2, 4)); else this.idle('sit', rnd(2, 5)); };
      }
    }

    updClimb(dt) {
      const sp = 90 * this.S / 2 + 60;   // zügig, aber gut sichtbar
      this.y -= sp * dt;
      const top = this.d.topY;
      if (this.y <= top + 4) {
        // oben: auf die Fensterkante hüpfen
        const p = this.world.get(this.d.plat);
        if (!p) { this.fall(true); return; }
        this.y = top + 4;
        this.dir = this.d.side;
        const lx = clamp(this.d.wallX + this.d.side * 26, p.x1 + 14, p.x2 - 14);
        this.prepareJump(p.id, lx, true);
      }
      // Fenster weg? -> fallen
      if (!this.world.get(this.d.plat)) this.fall(true);
    }

    // ------------------------------------------------------------ Aufheben / Fallenlassen
    pickUp() {
      this.plan = []; this.after = null; this.onDone = null;
      this.plat = null; this.set('held'); this.held = true;
    }
    holdAt(x, y) { this.x = x; this.y = y; }
    drop(vx, vy) {
      this.held = false;
      this.vx = clamp(vx, -1600, 1600); this.vy = clamp(vy, -2400, 900);
      // Anker wechselt von "oben" (Nacken) auf "Füße"
      const sk = this.sprites[this.skin] || this.sprites.ginger;
      const dm = sk && sk.dangle ? sk.dangle.meta.h : 60;
      this.y += dm * this.S * 0.9;
      this.set('fall', { startled: true });
    }

    // ------------------------------------------------------------ Pose wählen
    choosePose() {
      const t = this.st, s = this.state;
      let pose = 'sit', bob = 0, shake = 0;
      const blink = this.blinkT > 0;
      switch (s) {
        case 'walk': pose = 'walk_' + (Math.floor(t * (this.d.slow ? 7 : 9)) % 6); break;
        case 'run': pose = 'run_' + (Math.floor(t * 13) % 6); break;
        case 'jumpPrep': pose = 'jump_crouch'; break;
        case 'air': pose = this.vy < -380 ? 'jump_takeoff' : this.vy < 260 ? 'jump_fly' : 'jump_fall'; break;
        case 'fall': pose = this.d.startled && this.st < 0.5 ? 'startled' : 'jump_fall'; break;
        case 'land': pose = t < 0.14 ? 'jump_land' : 'jump_recover'; break;
        case 'climb': pose = 'climb_' + (Math.floor(t * 5) % 2); break;
        case 'held': pose = 'dangle'; break;
        case 'hang': pose = 'hang'; break;
        case 'spin': pose = 'run_' + (Math.floor(t * 14) % 6); break;
        case 'sit': {
          const c = (t % 9);
          pose = this.d.purr ? 'sit_purr' : blink ? 'sit_blink' : (this.d.tail !== false && c > 6.2 && c < 7.0) ? 'sit_tail' : 'sit';
          break;
        }
        case 'stand0': pose = 'jump_recover'; break;
        case 'groom': pose = (t % 1.1) < 0.75 ? 'sit_lick' : 'sit'; bob = (t % 1.1) < 0.75 ? Math.round(Math.sin(t * 12)) * 0.5 : 0; break;
        case 'yawn': pose = t < 1.1 ? 'sit_yawn' : 'sit_blink'; break;
        case 'purr': pose = 'sit_purr'; break;
        case 'loaf': pose = blink || this.d.sleepy ? 'loaf_blink' : 'loaf'; break;
        case 'sleep': pose = (t % 3.2) < 1.6 ? 'sleep_0' : 'sleep_1'; break;
        case 'belly': pose = 'belly'; bob = Math.round(Math.sin(t * 5)) * 0.5; break;
        case 'stretch': pose = 'stretch'; break;
        case 'eat': pose = 'eat'; bob = (Math.floor(t * 6) % 2) * 0.5; break;
        case 'cheer': pose = Math.floor(t * 6) % 2 ? 'cheer_1' : 'cheer_0'; bob = -Math.abs(Math.sin(t * 7)) * 8; break;
        case 'hiss': pose = 'hiss'; shake = 1; break;
        case 'grumpy': pose = 'grumpy'; break;
        case 'startled': pose = 'startled'; bob = -Math.max(0, Math.sin(Math.min(1, t / 0.45) * Math.PI)) * 16; break;
        case 'swat': pose = (t % 0.6) < 0.35 ? 'swat' : 'sit'; break;
        case 'crouch': pose = 'jump_crouch'; shake = this.d.wiggle ? 0.5 : 0; break;
        case 'peek': pose = 'peek'; break;
        case 'decide': pose = 'sit'; break;
        default: pose = 'sit';
      }
      this.pose = pose; this.bob = bob; this.shake = shake;
      return pose;
    }

    // ------------------------------------------------------------ Zeichnen
    frame() {
      const skin = this.sprites[this.skin] ? this.skin : 'ginger';
      const set = this.sprites[skin];
      const pose = set && set[this.pose] ? this.pose : 'sit';
      const base = set && set[pose];
      if (!base) return null;
      const look = Object.assign({}, this.look || {});
      if (this.phones) look.phones = this.phones;
      return (G.Accessories && G.Accessories.compose(base, pose, skin, look)) || base;
    }

    // Rechteck (CSS-Pixel) des aktuellen Bildes
    rect() {
      const f = this.frame(); if (!f) return null;
      const m = f.meta, S = this.S;
      const flip = (m.facing || 1) !== this.dir;
      let left, top;
      const ax = flip ? (m.w - m.ax) : m.ax;
      if (m.anchor === 'top') { left = this.x - ax * S; top = this.y - (m.padTop || 0) * S; }
      else if (m.anchor === 'right') { left = flip ? this.x - (m.w - 1 - m.ax) * S : this.x - (m.ax + 1) * S; top = this.y - m.ay * S; }
      else { left = this.x - ax * S; top = this.y - m.ay * S; }
      top += this.bob * S;
      if (this.shake) left += (Math.random() < 0.5 ? -1 : 1) * this.shake * S;
      return { x: left, y: top, w: m.w * S, h: m.h * S, flip, f };
    }

    draw(ctx, dpr, clips) {
      if (this.hidden) return null;
      this.choosePose();
      const r = this.rect(); if (!r) return null;
      const P = this.S * dpr;
      const w = Math.round(r.f.meta.w * P), h = Math.round(r.f.meta.h * P);
      const x = Math.round(r.x * dpr), y = Math.round(r.y * dpr);
      ctx.imageSmoothingEnabled = false;
      let clipped = false;
      if (clips && clips.length) {
        // hinter Fenstern verstecken: alles ausser den Fensterflächen zeichnen
        ctx.save(); clipped = true;
        ctx.beginPath();
        ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
        for (const c of clips) ctx.rect(Math.round(c.x * dpr), Math.round(c.y * dpr), Math.round(c.w * dpr), Math.round(c.h * dpr));
        ctx.clip('evenodd');
      }
      if (r.flip) {
        ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1);
        ctx.drawImage(r.f.img, 0, 0, w, h);
        ctx.restore();
      } else ctx.drawImage(r.f.img, x, y, w, h);
      if (clipped) ctx.restore();
      this._lastRect = r;
      this._clips = clips || null;
      return r;
    }

    // pixelgenauer Treffer-Test (CSS-Pixel)
    hit(px, py) {
      const r = this._lastRect; if (!r || this.hidden) return false;
      if (px < r.x || py < r.y || px >= r.x + r.w || py >= r.y + r.h) return false;
      if (this._clips) for (const c of this._clips) if (px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h) return false;
      const m = r.f.meta;
      let ix = Math.floor((px - r.x) / this.S), iy = Math.floor((py - r.y) / this.S);
      if (r.flip) ix = m.w - 1 - ix;
      // großzügig: 1 Pixel Umgebung zählt mit
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = ix + dx, Y = iy + dy;
        if (X >= 0 && Y >= 0 && X < m.w && Y < m.h && r.f.alpha[Y * m.w + X]) return true;
      }
      return false;
    }

    // Rechteck nur der wirklich sichtbaren Pixel (CSS-Pixel)
    visibleRect() {
      const r = this._lastRect; if (!r) return null;
      const f = r.f, m = f.meta;
      if (!f._bb && f.alpha) {
        let x0 = m.w, y0 = m.h, x1 = -1, y1 = -1;
        for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (f.alpha[y * m.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        f._bb = { x0, y0, x1, y1 };
      }
      const b = f._bb || { x0: 0, y0: 0, x1: m.w - 1, y1: m.h - 1 };
      const S = this.S;
      const bx0 = r.flip ? m.w - 1 - b.x1 : b.x0, bx1 = r.flip ? m.w - 1 - b.x0 : b.x1;
      return { x: r.x + bx0 * S, y: r.y + b.y0 * S, w: (bx1 - bx0 + 1) * S, h: (b.y1 - b.y0 + 1) * S };
    }

    headPos() {
      const r = this._lastRect;
      if (!r) return { x: this.x, y: this.y - this.h };
      const hx = r.flip ? r.x + r.w * 0.3 : r.x + r.w * 0.7;
      return { x: this.state === 'sit' || this.state === 'groom' ? r.x + r.w / 2 : hx, y: r.y };
    }
  }

  G.Cat = Cat;
  G.CatUtil = { rnd, pick, clamp };
})(window);

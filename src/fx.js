/* Pixel-Effekte und Spielzeug (Herzen, Zzz, Noten, Napf, Wolle, Paket …) */
(function (G) {
  'use strict';
  const SPR = {
    heart: { rows: [
      '.oo.oo.',
      'orrorro',
      'orrrrwo',
      'orrrrro',
      '.orrro.',
      '..oro..',
      '...o...'], pal: { o: '#5a1020', r: '#ff4f7a', w: '#ffd0dc' } },
    zz: { rows: [
      'ooooo',
      '...o.',
      '..o..',
      '.o...',
      'ooooo'], pal: { o: '#e8f0ff' } },
    note: { rows: [
      '..oooo',
      '..o..o',
      '..o..o',
      '..o..o',
      'ooo.oo',
      'ooo.oo'], pal: { o: '#ffffff' } },
    spark: { rows: [
      '...y...',
      '...y...',
      '..yyy..',
      'yyywyyy',
      '..yyy..',
      '...y...',
      '...y...'], pal: { y: '#ffd84a', w: '#ffffff' } },
    steam: { rows: [
      '..ggg...',
      '.gwwwg..',
      'gwwwwwgg',
      'gwwwwwwg',
      '.gwwwwg.',
      '..gggg..'], pal: { g: '#8a94a8', w: '#e4e8f0' } },
    anger: { rows: [
      'r.r.r',
      '.rrr.',
      'rr.rr',
      '.rrr.',
      'r.r.r'], pal: { r: '#ff3b3b' } },
    excl: { rows: ['oyyo', 'oyyo', 'oyyo', 'oyyo', '.oo.', 'oyyo', '.oo.'], pal: { o: '#4a3000', y: '#ffd84a' } },
    quest: { rows: ['.ooo.', 'o...o', '....o', '..oo.', '..o..', '.....', '..o..'], pal: { o: '#ffffff' } },
    sweat: { rows: ['..b.', '.bb.', 'bbwb', 'bbbb', '.bb.'], pal: { b: '#5ab0ff', w: '#ffffff' } },
    fish: { rows: [
      '.....ooo....o.',
      '...oossso..oo.',
      '.oosssssso.os.',
      'osksssssssoss.',
      '.ossssssssoso.',
      '..oossssoo.oo.',
      '....oooo....o.'], pal: { o: '#2a3a5a', s: '#8ac4f0', k: '#101010' } },
    bowl_full: { rows: [
      '....bbbbbbbbbb....',
      '..bbbrbbrbbbrbbb..',
      '.oooooooooooooooo.',
      'oppppppppppppppppo',
      'opwwppppppppppppp o'.replace(' ', ''),
      '.oppppppppppppppo.',
      '..oooooooooooooo..'], pal: { b: '#a0642a', r: '#d08a44', o: '#4a1a28', p: '#e05a78', w: '#ff9ab0' } },
    bowl_empty: { rows: [
      '..................',
      '..................',
      '.oooooooooooooooo.',
      'oppppppppppppppppo',
      'opwwppppppppppppo.',
      '.oppppppppppppppo.',
      '..oooooooooooooo..'], pal: { o: '#4a1a28', p: '#e05a78', w: '#ff9ab0' } },
    yarn: { rows: [
      '...oooo...',
      '.oorrwro..',
      'orrwrrrwo.',
      'orrrwrrro.',
      'owrrrwrro.',
      'orwrrrwro.',
      '.orrwrro..',
      '..oooo.o..',
      '.......o..',
      '........o.'], pal: { o: '#5a1030', r: '#e8507a', w: '#ff9abb' } },
    parcel: { rows: [
      '.oooooooooooo.',
      'obbbbbbrrbbbbo',
      'obbbbbbrrbbbbo',
      'ooooooorroooo.',
      'occcccccrrcccco',
      'occcccccrrcccco',
      'occcccccrrcccco',
      'occcccccrrcccco',
      'oooooooooooooo'], pal: { o: '#4a2c10', b: '#d8a464', c: '#c08a4a', r: '#e83a4a' } },
    fly1: { rows: [
      'yy...yy',
      'yyy.yyy',
      'yyyoyyy',
      '.yyoyy.',
      '..yoy..'], pal: { y: '#ffcf3a', o: '#3a2a10' } },
    fly2: { rows: [
      '.......',
      '.y...y.',
      'yyyoyyy',
      '.yyoyy.',
      '..yoy..'], pal: { y: '#ffcf3a', o: '#3a2a10' } },
    cam: { rows: [
      '..ooo.....',
      'oooooooooo',
      'owwwoooowo',
      'owwobbowwo',
      'owwobbowwo',
      'owwwoowwwo',
      'oooooooooo'], pal: { o: '#20242c', w: '#9aa4b4', b: '#5ab0ff' } },
    battery: { rows: [
      'oooooooooo.',
      'orrwwwwwwoo',
      'orrwwwwwwoo',
      'oooooooooo.'], pal: { o: '#20242c', r: '#ff4a4a', w: '#e4e8f0' } },
    bolt: { rows: ['..yy', '.yy.', 'yyyy', '.yy.', 'yy..'], pal: { y: '#ffe04a' } },
    cup: { rows: [
      '.s.s...',
      '..s.s..',
      'owwwwo.',
      'owccwoo',
      'owccwo.o',
      'owwwwoo',
      '.oooo..'], pal: { o: '#3a2a20', w: '#f4f0ea', c: '#8a5a3a', s: '#c8d0dc' } },
    moon: { rows: ['..yyy.', '.yy...', 'yy....', 'yy....', '.yy...', '..yyy.'], pal: { y: '#ffe9a0' } },
    floppy: { rows: [
      'oooooooo.',
      'obwwwwbbo',
      'obwwwwbbo',
      'obbbbbbbo',
      'obsssssbo',
      'obsssssbo',
      'ooooooooo'], pal: { o: '#1a2a4a', b: '#3a6ad8', w: '#d8e0f0', s: '#eef2fa' } },
    paper: { rows: ['oooooo.', 'owwwwoo', 'owkkwwo', 'owwwwwo', 'owkkkwo', 'owwwwwo', 'ooooooo'], pal: { o: '#4a4a5a', w: '#ffffff', k: '#9aa4b4' } },
    popcorn: { rows: [
      '.wwyww..',
      'wywwwyw.',
      'rwrwrwrw',
      'rwrwrwr.',
      '.wrwrwr.',
      '.rwrwrw.',
      '..wrwr..'], pal: { w: '#fff6dc', y: '#ffd84a', r: '#e83a3a' } }
  };

  const cache = {};
  function sprite(name) {
    if (cache[name]) return cache[name];
    const s = SPR[name]; if (!s) return null;
    const h = s.rows.length, w = Math.max(...s.rows.map(r => r.length));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    s.rows.forEach((row, y) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '.' || ch === ' ' || !s.pal[ch]) continue; x.fillStyle = s.pal[ch]; x.fillRect(i, y, 1, 1); } });
    cache[name] = c;
    return c;
  }

  // ------------------------------------------------------------ Partikel
  class Particles {
    constructor() { this.list = []; }
    add(p) {
      this.list.push(Object.assign({ x: 0, y: 0, vx: 0, vy: -30, ax: 0, ay: 0, life: 1.6, t: 0, sprite: 'heart', scale: 0.5, wobble: 0, fade: true, rot: 0 }, p));
      if (this.list.length > 140) this.list.shift();
    }
    burst(name, x, y, n, opts) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const sp = 60 + Math.random() * 90;
        this.add(Object.assign({ sprite: name, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: 60, life: 1 + Math.random() * 0.8 }, opts || {}));
      }
    }
    confetti(x, y, n) {
      const cols = ['#ff4f7a', '#ffd84a', '#5ab0ff', '#6ee07a', '#c47aff', '#ffffff'];
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = 160 + Math.random() * 260;
        this.add({ rect: cols[i % cols.length], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: 420, life: 2 + Math.random(), size: 2 + (Math.random() * 2 | 0), wobble: 6, scale: 0.5 });
      }
    }
    update(dt) {
      for (const p of this.list) {
        p.t += dt; p.vx += p.ax * dt; p.vy += p.ay * dt;
        p.x += (p.vx + (p.wobble ? Math.sin(p.t * 6 + p.y * 0.05) * p.wobble * 6 : 0)) * dt;
        p.y += p.vy * dt;
        if (p.rect) p.vx *= 0.99;
      }
      this.list = this.list.filter(p => p.t < p.life);
    }
    // Zeichnen in Geräte-Pixeln: dpr = devicePixelRatio, P = Geräte-Pixel pro Sprite-Pixel
    draw(ctx, dpr, P) {
      for (const p of this.list) {
        const a = p.fade ? Math.max(0, Math.min(1, (p.life - p.t) / 0.5)) : 1;
        ctx.globalAlpha = a;
        const ps = Math.max(1, Math.round(P * p.scale));
        if (p.rect) {
          ctx.fillStyle = p.rect;
          const s = p.size * ps;
          ctx.fillRect(Math.round(p.x * dpr), Math.round(p.y * dpr), s, s);
        } else {
          const s = sprite(p.sprite); if (!s) continue;
          const w = s.width * ps, h = s.height * ps;
          ctx.drawImage(s, Math.round(p.x * dpr - w / 2), Math.round(p.y * dpr - h / 2), w, h);
        }
      }
      ctx.globalAlpha = 1;
    }
    get active() { return this.list.length > 0; }
  }

  G.FX = { sprite, Particles, SPR };
})(window);

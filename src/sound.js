/* Kleine, synthetische Geräusche (standardmäßig aus) */
(function (G) {
  'use strict';
  let ctx = null, enabled = false, purrNode = null;
  function ac() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); return ctx; }
  function env(g, t0, a, peak, d) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); }
  const Sound = {
    set enabled(v) { enabled = !!v; if (!v) this.purr(false); }, get enabled() { return enabled; },
    play(kind) {
      if (!enabled) return;
      try {
        const c = ac(), t = c.currentTime;
        if (kind === 'meow' || kind === 'mrrp') {
          const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain();
          o.type = 'sawtooth'; o2.type = 'triangle';
          const base = 520 + Math.random() * 140, dur = kind === 'mrrp' ? 0.28 : 0.62;
          o.frequency.setValueAtTime(base * 0.85, t); o.frequency.linearRampToValueAtTime(base * 1.35, t + dur * 0.35); o.frequency.linearRampToValueAtTime(base * 0.8, t + dur);
          o2.frequency.setValueAtTime(base * 1.7, t); o2.frequency.linearRampToValueAtTime(base * 2.6, t + dur * 0.35); o2.frequency.linearRampToValueAtTime(base * 1.6, t + dur);
          f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1700, t + dur * 0.4); f.frequency.linearRampToValueAtTime(800, t + dur);
          f2.type = 'lowpass'; f2.frequency.value = 3200;
          o.connect(f); o2.connect(f); f.connect(f2); f2.connect(g); g.connect(c.destination);
          env(g, t, 0.05, 0.16, dur);
          o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
        } else if (kind === 'jump' || kind === 'land' || kind === 'pop') {
          const o = c.createOscillator(), g = c.createGain();
          o.type = 'sine';
          const f0 = kind === 'jump' ? 300 : kind === 'pop' ? 700 : 140;
          o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(kind === 'jump' ? 620 : f0 * 0.6, t + 0.12);
          o.connect(g); g.connect(c.destination); env(g, t, 0.01, kind === 'land' ? 0.05 : 0.035, 0.12);
          o.start(t); o.stop(t + 0.2);
        } else if (kind === 'hiss') {
          const n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 0.7, c.sampleRate), d = b.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1);
          n.buffer = b; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500; const g = c.createGain();
          n.connect(f); f.connect(g); g.connect(c.destination); env(g, t, 0.05, 0.08, 0.6); n.start(t);
        }
      } catch (_) {}
    },
    purr(on) {
      try {
        if (on && enabled && !purrNode) {
          const c = ac();
          const n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
          let last = 0;
          for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
          n.buffer = b; n.loop = true;
          const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
          const g = c.createGain(); g.gain.value = 0;
          const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 24; lg.gain.value = 0.25;
          lfo.connect(lg); lg.connect(g.gain);
          n.connect(f); f.connect(g); g.connect(c.destination);
          g.gain.setTargetAtTime(0.3, c.currentTime, 0.3);
          n.start(); lfo.start();
          purrNode = { n, lfo, g };
        } else if (!on && purrNode) {
          const p = purrNode; purrNode = null;
          p.g.gain.setTargetAtTime(0, ac().currentTime, 0.2);
          setTimeout(() => { try { p.n.stop(); p.lfo.stop(); } catch (_) {} }, 800);
        }
      } catch (_) {}
    }
  };
  G.Sound = Sound;
})(window);

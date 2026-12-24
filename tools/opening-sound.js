// How audio/opening.mp3 was made: original thunder and drums, drawn in a browser with Web Audio, then saved as an MP3. The app doesn't load this file.
// Needs RATE, SYNTH_CUES and wav() from song.js.
  /* The original opening: filtered-noise thunder, then low toms in a rolling 12/8 with claps. No melody, no voices. */
  async function synth() {
    const c = new OfflineAudioContext(2, 31 * RATE, RATE), out = c.createDynamicsCompressor(), Q = SYNTH_CUES; out.threshold.value = -24; out.ratio.value = 8; out.attack.value = .001; const m = c.createGain(); m.gain.value = .88; out.connect(m).connect(c.destination);
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1, nz = c.createBuffer(2, 4 * RATE, RATE); for (let k = 0; k < 2; k++) { const d = nz.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = rnd(); }
    const env = (g, pts) => { g.gain.setValueAtTime(.0001, 0); pts.forEach(([t, v], i) => i ? g.gain.exponentialRampToValueAtTime(Math.max(v, .0001), t) : g.gain.setValueAtTime(Math.max(v, .0001), t)); };
    const noise = (t, d, type, f0, f1, q, pts, pan = 0) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = nz; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); p.pan.value = pan; env(g, pts); s.connect(f).connect(g).connect(p).connect(out); s.start(t, (t * 1.7) % 3); s.stop(t + d); };
    const drum = (t, f, v, len = .5, pan = 0) => { const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.frequency.setValueAtTime(f * 2.1, t); o.frequency.exponentialRampToValueAtTime(f, t + .07); p.pan.value = pan; env(g, [[t, v], [t + len, .0001]]); o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + len); noise(t, .05, 'bandpass', 900, 500, 1, [[t, v * .5], [t + .05, .0001]], pan); };
    const clap = (t, v) => [0, .011, .024].forEach((o, i) => noise(t + o, .22, 'bandpass', 1500, 1100, 1.1, [[t + o, v], [t + o + (i === 2 ? .2 : .02), .0001]], (i - 1) * .5));
    const strike = (t, v, len) => { noise(t, .5, 'highpass', 1800, 500, .5, [[t, v * .6], [t + .5, .0001]]); noise(t, len, 'lowpass', 1600, 160, .7, [[t, .02], [t + .05, v * 1.6], [t + .5, v * .6], [t + .9, v], [t + len, .0001]]); drum(t, 74, v, 1.8); };
    noise(0, 5, 'lowpass', 130, 420, .8, [[0, .5], [1.1, 1], [3, .5], [5, .0001]]); drum(0, 80, .9, 1.1); strike(Q.strike, 1, 4);
    const e = .2; // one eighth of 12/8
    for (let bar = 0; bar < 10; bar++) { const t0 = Q.drums + bar * 12 * e, v = Math.min(.95, .55 + bar * .1); [[0, 92, 1], [2, 124, .5], [5, 106, .7], [6, 92, .95], [8, 138, .55], [10, 124, .6], [11, 106, .7]].forEach(([k, f, a], i) => { drum(t0 + k * e, f, a * v, .5, i % 2 ? .35 : -.35); }); if (bar) [3, 9].forEach(k => clap(t0 + k * e, .35 + bar * .08)); if (bar > 2) for (let k = 0; k < 12; k++) drum(t0 + k * e, 170, .16 * v, .16, k % 2 ? .6 : -.6); }
    noise(Q.build, 4.8, 'bandpass', 350, 1300, .6, [[Q.build, .01], [Q.final - .1, .4], [Q.final, .0001]]); for (let i = 0; i < 5; i++) strike(Q.final + i * Q.gap, i % 4 ? .75 : 1.1, i === 4 ? 6 : 3);
    const b = await c.startRendering(); return wav([b.getChannelData(0), b.getChannelData(1)], RATE, 0, b.length, 2);
  }


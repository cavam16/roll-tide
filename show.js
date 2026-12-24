// The opening: the stadium tunnel, the lights, Dad walking out, then the letter. Every picture is worked out from the music's clock,
// so a dropped frame, a late start or an interruption can't put them out of step.
// T is the first "Thunder!" in the song and gap is the seconds between shouts, as tapped along in Settings.
window.Show = (() => {
  const STUDIO = { T: 28.7, gap: 3.58 }; // worked out from the published tempo, used only until someone taps along
  const PICS = ['tunnel', 'night', 'walkout', 'lights', 'saban', 'stands'];
  // Least squares through the taps evens out slow fingers.
  function fit(taps) {
    const n = taps.length; if (n < 4) return null; const mx = (n - 1) / 2, my = taps.reduce((a, b) => a + b) / n;
    const gap = taps.reduce((s, y, i) => s + (i - mx) * (y - my), 0) / taps.reduce((s, _, i) => s + (i - mx) ** 2, 0), first = my - gap * mx;
    if (gap < 1.2 || gap > 6 || first < 6 || Math.max(...taps.map((y, i) => Math.abs(y - first - gap * i))) > .35) return null;
    return { T: first, gap };
  }
  // Album version only: the shouts are known to within a moment, so look close by for five evenly spaced steps up in the range of voices. Unsure: null, and STUDIO stands.
  function hear(chs, rate) {
    const hop = Math.round(rate / 100), n = Math.floor(Math.min(chs[0].length / rate, 50) * 100), e = new Float32Array(n + 1), w = 2 * Math.PI * 1100 / rate, al = Math.sin(w) / 1.4, a0 = 1 + al; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let h = 0; h < n; h++) { let s = 0; for (let i = h * hop, z = i + hop; i < z; i++) { const x = (chs[0][i] + (chs[1] || chs[0])[i]) / 2, y = (al * (x - x2) + 2 * Math.cos(w) * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; s += y * y; } e[h + 1] = e[h] + s; }
    const db = (a, b) => 10 * Math.log10((e[b] - e[a]) / (b - a) + 1e-9), rise = t => { const h = Math.round(t * 100); return db(h, h + 30) - db(h - 30, h); };
    let best = null; for (let T = STUDIO.T - .6; T <= STUDIO.T + .6; T += .01) for (let gap = STUDIO.gap - .06; gap <= STUDIO.gap + .06; gap += .005) { const r = [0, 1, 2, 3, 4].map(i => rise(T + i * gap)).sort((a, b) => a - b), score = (r[1] + r[2] + r[3]) / 3; if (!best || score > best.score) best = { T, gap, score, low: r[1] }; }
    return best.score > 3.2 && best.low > 2 && Math.abs(best.T - STUDIO.T) < .59 ? { T: best.T, gap: best.gap } : null;
  }
  const plan = b => { const { T, gap } = b || STUDIO; return { from: 0, T, gap }; }; // always from the song's first note, however long it takes to get to "Thunder!"
  const cues = ({ T, gap }) => ({ open: 1.1, opened: 3.4, chant: T / 2, dark: T - gap * .75, hits: [0, 1, 2, 3].map(i => T + i * gap), letter: T + 4 * gap, silent: T + 4 * gap + 6 });
  const k = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a))), out = x => 1 - (1 - x) ** 3, io = x => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2, mix = (a, b, x) => a + (b - a) * x;
  const HTML = `<div class="gstage" aria-hidden="true">${PICS.map(p => `<img data-k="${p}" alt="">`).join('')}<div class="gvig"></div><div class="gveil"></div><svg class="gbolt"></svg><div class="gflash"></div></div>`;

  // root holds the stage and, underneath it, the finished letter page. draw(t) paints one moment.
  function mount(root, calm) {
    const $ = s => root.querySelector(s), stage = $('.gstage'), print = $('.gprint'), ltr = $('.ltr'), nav = $('.gn'), veil = $('.gveil'), flash = $('.gflash'), boltEl = $('.gbolt'), im = {}; let C, R, strike = -1;
    stage.querySelectorAll('img').forEach(i => im[i.dataset.k] = i);
    const measure = () => { const o = print.style.cssText; print.style.cssText = 'transform:none;rotate:0deg'; const b = print.firstChild.getBoundingClientRect(), p = print.getBoundingClientRect(); print.style.cssText = o; R = { x: p.left, y: p.top, ix: b.left - p.left, iy: b.top - p.top, iw: b.width, ih: b.height }; strike = -1; };
    // Cover the screen. fx, fy is the point of the photo that stays put; z is zoom.
    const place = (i, o, fx, fy, z) => { i.style.opacity = o; if (!o || !i.naturalWidth) return; const s = Math.max(innerWidth / i.naturalWidth, innerHeight / i.naturalHeight) * z; i.style.transform = `translate(${(innerWidth - i.naturalWidth * s) * fx}px,${(innerHeight - i.naturalHeight * s) * fy}px) scale(${s})`; };
    function bolt(x0, r) { // one bolt, two short branches
      const rnd = () => (r = r * 16807 % 2147483647) / 2147483647 - .5, W = innerWidth, H = innerHeight;
      const line = (x, y, x2, y2, n) => { let p = [[x, y], [x2, y2]], d = (y2 - y) * .2; while (n--) { p = p.flatMap((a, i) => i ? [[(a[0] + p[i - 1][0]) / 2 + rnd() * d, (a[1] + p[i - 1][1]) / 2 + rnd() * d * .22], a] : [a]); d *= .56; } return p; }, d = p => 'M' + p.map(q => q.map(n => n.toFixed(1)).join()).join('L');
      const main = line(W * x0, -10, W * (x0 + rnd() * .08), H * (W > H ? .3 : .2), 5), br = [[9, .05, .08], [17, .035, .06]].map(([i, dx, dy]) => d(line(...main[i], main[i][0] - W * dx, main[i][1] + H * dy, 4)));
      boltEl.innerHTML = `<path class="g" d="${d(main)}"/>${br.map(b => `<path class="b" d="${b}"/>`).join('')}<path class="m" d="${d(main)}"/>`;
    }
    function draw(t) {
      const H = C.hits, L = C.letter, wide = innerWidth > innerHeight, c = C.chant, move = calm ? 0 : 1;
      // Riff: one long walk down the tunnel. Chant: up from the field to the lights. Then dark.
      const n = k(t, c - .15, c + 1.1), dip = calm ? 0 : k(t, c - 1.3, c - .15) * (1 - n);
      place(im.tunnel, t < c + (calm ? 1.1 : -.15) ? 1 : 0, .52, wide ? .36 : .6, 1 + move * .42 * k(t, 0, c + 1) ** 1.5);
      place(im.night, t < H[0] + .8 ? (calm ? n : +(t >= c - .15)) : 0, .5, calm ? .3 : mix(wide ? .8 : 1, wide ? .06 : 0, io(k(t, c + .3, C.dark + .4))), 1.03 + (wide ? 0 : move * .16 * k(t, c, C.dark + .5)));
      let hit = -1; H.forEach((h, i) => { if (t >= h) hit = i; }); const since = hit < 0 ? 0 : t - H[hit];
      // Three shouts, and Dad each time
      [['walkout', .5, .4], ['lights', .5, .56], ['saban', .62, .55]].forEach(([id, fx, fy], i) => { const f = calm ? k(t, H[i] - .4, H[i] + .4) : i ? +(hit >= i) : io(k(t, H[0] + .32, H[0] + .52)); place(im[id], t < H[i + 1] + (calm ? .4 : 0) ? f : 0, fx, fy, calm ? 1 : mix(1.1, 1, out(k(t, H[i], H[i] + .55))) + .035 * k(t, H[i] + .4, H[i + 1])); });
      veil.style.opacity = hit >= 0 ? (hit || calm ? 0 : .3 * (1 - k(since, .3, .6))) : Math.max(t < c ? mix(calm ? .3 : .8, .04, k(t, C.open, c * .7)) : .04, dip, io(k(t, C.dark, H[0] - .25)));
      // One soft burst of light per shout, and one bolt in the whole show, over the stadium at the first shout
      if (calm || hit < 0) flash.style.opacity = boltEl.style.opacity = 0;
      else { if (strike !== hit) { strike = hit; flash.style.setProperty('--fx', [70, 60, 40, 50][hit] + '%'); if (!hit) bolt(.7, 1234); } flash.style.opacity = [.6, .5, .5, .5][hit] * (1 - k(since, 0, .55)) ** 2; boltEl.style.opacity = hit ? 0 : 1 - k(since, .2, .45); }
      // Fourth shout: the two of them, full screen. Fifth: that same picture settles beside the letter.
      const g = io(k(t, L, L + 1.25)), z = Math.max(innerWidth / R.iw, wide ? innerHeight / R.ih : 0) * (calm ? 1 : 1 + .03 * (1 - k(t, H[3], L)));
      const X = (innerWidth - R.iw * z) / 2 - R.ix * z, Y = (innerHeight - R.ih * z) / 2 - R.iy * z;
      print.style.transform = calm ? 'none' : `translate(${mix(X - R.x, 0, g)}px,${mix(Y - R.y, 0, g)}px) scale(${mix(z, 1, g)})`; print.style.rotate = `${calm ? 3 : 3 * g}deg`; print.style.opacity = calm ? k(t, L, L + .8) : +(hit >= 3);
      const i = im.stands; if (calm && i.naturalWidth) place(i, k(t, H[3] - .4, H[3] + .4), .5, .5, wide ? 1 : innerWidth / i.naturalWidth / Math.max(innerWidth / i.naturalWidth, innerHeight / i.naturalHeight));
      print.style.zIndex = t >= H[3] - .5 && t < L + 1.3 ? 4 : 0; print.style.visibility = t >= H[3] - .5 ? 'visible' : 'hidden';
      stage.style.opacity = 1 - k(t, L, L + .9); stage.style.visibility = t > L + .9 ? 'hidden' : 'visible';
      const l = out(k(t, L + .55, L + 1.35)); ltr.style.opacity = l; ltr.style.transform = `translateY(${calm ? 0 : 46 * (1 - l)}px)`; nav.style.opacity = k(t, L + 2, L + 2.6);
    }
    const clear = () => { stage.remove(); [print, ltr, nav].forEach(e => e.removeAttribute('style')); };
    return { draw, measure, clear, im, use: beat => C = cues(beat) };
  }
  return { PICS, HTML, STUDIO, fit, hear, plan, cues, mount };
})();
if (typeof module !== 'undefined') module.exports = window.Show;

// Deep Ball, the daily game. Deep.open(o) takes over the screen; the rest of the app stays underneath.
// o: { no, today, name, other, them(): {pts, opp, d} or null, done(result), photo: Promise<url>, win(), quiet(), close() }
(() => {
const root = document.createElement('div'); root.id = 'deep'; root.hidden = true;
root.innerHTML = '<canvas id="cv" tabindex="0" role="slider" aria-label="Where to throw" aria-valuemin="0" aria-valuemax="100"></canvas><div id="scrim"></div><header><button class="out" data-d="leave" aria-label="Leave the game"></button><div id="bug" role="img"></div><nav><button data-d="sound" aria-label="Sound"></button><button data-d="how" aria-label="How to play"></button></nav></header><section id="ask" aria-live="polite"></section><footer id="act"></footer><dialog id="ddlg"></dialog>';
document.body.append(root);
let open = false, O = {};
const $ = s => root.querySelector(s), cv = $('#cv'), g = cv.getContext('2d'), ask = $('#ask'), act = $('#act'), bug = $('#bug'), dlg = $('#ddlg');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches, DARK = matchMedia('(prefers-color-scheme:dark)');
const TD = 4, GO = 2, FG = 7, BASE = 1926;           // catch windows, in yards
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('wr.deep.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('wr.deep.' + k, JSON.stringify(v)); } catch {} } };
const wait = ms => new Promise(r => setTimeout(r, RM ? Math.min(ms, 250) : ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const outQ = t => 1 - Math.pow(1 - t, 4), inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
let D, S;
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], wday = no => (no + 2) % 7;   // No. 1 is a Wednesday
const dayOf = no => DAYS[((no - 1) % DAYS.length + DAYS.length) % DAYS.length];

/* ---------- sound: made on the spot, no files ---------- */
let ac, crowd, mute = store.get('mute', false);
function audio() {
  if (ac || mute) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  ac = new A(); const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0;
  for (let i = 0; i < d.length; i++) { l = l * .93 + (Math.random() * 2 - 1) * .07; d[i] = l * 5; }
  const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = .5;
  crowd = ac.createGain(); crowd.gain.value = 0; s.connect(f).connect(crowd).connect(ac.destination); s.start(); hum(.018);
}
const hum = (v, t = .5) => crowd && crowd.gain.setTargetAtTime(mute ? 0 : v, ac.currentTime, t / 3);
function beep(f, d, v = .05, type = 'sine', to) { if (!ac || mute) return; const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); to && o.frequency.exponentialRampToValueAtTime(to, t + d); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); }
const roar = () => { hum(.24, .25); setTimeout(() => hum(.018, 2.5), 2100); [392, 494, 587, 784].forEach((f, i) => setTimeout(() => beep(f, .34, .045, 'triangle'), i * 110)); };
const groan = () => { hum(.07, .2); beep(190, .7, .04, 'triangle', 105); setTimeout(() => hum(.018, 1.5), 700); };

/* ---------- scene geometry ---------- */
let W, H, low, dpr, yN, yF, yH, yS, k, wide, R = .78, base = {}, stands = [], cache = '';
const sOf = z => 1 / (1 + z * (1 / R - 1)), P = (x, z) => { const s = sOf(z); return [W / 2 + (x - 50) * k * s, yH + (yN - yH) * s, s]; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647);
function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); wide = W > 700; cv.width = W * dpr; cv.height = H * dpr;
  low = H < 500 || (!wide && H < 700); yN = H - (H < 500 ? 92 : wide ? 124 : low ? 146 : 172); const fh = clamp(H * .29, 118, wide ? 262 : 205); yF = yN - fh; yH = (yF - R * yN) / (1 - R);
  k = wide ? W / 112 : (W - 40) / 100; yS = yF - clamp(H * .19, 90, 165);
  const key = [W, H, dpr, DARK.matches].join(); if (key === cache) return; cache = key; base = { n: scene('n'), y: scene('y') }; stands = crowds(); 
}
function turf(kind) {                                  // the field seen from straight above, then laid down in perspective
  const u = wide ? 20 : 12, th = u * 48, c = canvas(120 * u, th), x = c.getContext('2d'), X = v => (v + 10) * u, night = DARK.matches;
  for (let i = -10; i < 110; i += 5) { x.fillStyle = (i / 5) % 2 ? (night ? '#1d5a33' : '#3b8a47') : (night ? '#226539' : '#44974f'); x.fillRect(X(i), 0, 5 * u + 1, th); }
  const r = rnd(7); for (let i = 0; i < 5200; i++) { x.fillStyle = r() > .5 ? '#ffffff09' : '#00000012'; x.fillRect(r() * c.width, r() * th, 2, 5); }
  for (const [a, t, rot] of [[-10, 'ROLL', -1], [100, 'TIDE', 1]]) {
    x.fillStyle = '#8c1329'; x.fillRect(X(a), 0, 10 * u, th); x.save(); x.beginPath(); x.rect(X(a), 0, 10 * u, th); x.clip();
    const q = u * 1.1; x.fillStyle = '#00000024'; for (let i = -1; i < 11; i++) for (let j = -1; j < 46; j++) if ((i + j) % 2) { x.save(); x.translate(X(a) + i * q, j * q); x.fillRect(0, 0, q, q); x.beginPath(); x.moveTo(q, 0); x.lineTo(q * 1.5, -q * .5); x.lineTo(q * 1.5, 0); x.lineTo(q, q * .5); x.fill(); x.restore(); }
    x.translate(X(a + 5), th / 2); x.rotate(rot * Math.PI / 2); x.fillStyle = '#fff'; x.font = `900 ${7.4 * u}px Inter,system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; try { x.letterSpacing = u * 1.6 + 'px'; } catch {} x.fillText(t, 0, u * .3); x.restore();
  }
  x.fillStyle = '#ffffffe8'; const line = (v, w) => x.fillRect(X(v) - w / 2, 0, w, th);
  line(0, u * .4); line(100, u * .4);
  const major = kind === 'y' ? [4, 14, 24, 34, 44, 54, 64, 74, 84, 94] : [10, 20, 30, 40, 50, 60, 70, 80, 90];
  major.forEach(v => line(v, u * .24)); x.globalAlpha = .5; major.concat(kind === 'y' ? [99] : [100]).forEach(v => { if (v - 5 > 0) line(v - 5, u * .13); }); x.globalAlpha = 1;
  for (let v = 1; v < 100; v++) for (const z of [.012, .36, .64, .965]) x.fillRect(X(v) - u * .07, z * th, u * .14, u * 1.1);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  major.forEach(v => { const s = kind === 'y' ? wide ? String(BASE + v) : '’' + String(BASE + v).slice(2) : String(v), size = wide ? kind === 'y' ? 3.05 : 5 : 4.6;
    for (const z of [.17, .84]) { const fs = size * (z < .5 ? 1.12 : 1) * u; x.save(); x.translate(X(v), z * th); x.scale(1, 1.5); x.font = `800 ${fs}px Inter,system-ui`; const w = x.measureText(s).width; x.fillStyle = (Math.round(v / 5) % 2 ? night ? '#1f5f36' : '#3f9049' : night ? '#1f5f36' : '#3f9049'); x.fillRect(-w / 2 - u * .3, -fs * .5, w + u * .6, fs); x.fillStyle = '#fff'; x.fillText(s, 0, fs * .04); x.restore(); } });
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, u * .7); x.fillRect(0, th - u * .5, c.width, u * .5); return c;
}
function scene(kind) {
  const c = canvas(W * dpr, H * dpr), x = c.getContext('2d'), night = DARK.matches; x.scale(dpr, dpr);
  const sky = x.createLinearGradient(0, 0, 0, yS + 60); (night ? [[0, '#0b0709'], [.45, '#1c0a11'], [.8, '#3f0f1e'], [1, '#6b1a2c']] : [[0, '#5c0d20'], [.4, '#8c1a30'], [.72, '#c04a3f'], [1, '#f2a765']]).forEach(([a, b]) => sky.addColorStop(a, b));
  x.fillStyle = sky; x.fillRect(0, 0, W, H);
  if (!night) { const s = x.createRadialGradient(W * .74, yS + 10, 0, W * .74, yS + 10, W * .42); s.addColorStop(0, '#ffe2a8d0'); s.addColorStop(.25, '#ffc27a60'); s.addColorStop(1, '#ffb06000'); x.fillStyle = s; x.fillRect(0, 0, W, yF); }
  else { const r = rnd(3); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${r() * .5})`; x.fillRect(r() * W, r() * yS * .8, 1.4, 1.4); } }
  // near sideline and apron
  const ap = x.createLinearGradient(0, yN, 0, H); ap.addColorStop(0, night ? '#174829' : '#2f7439'); ap.addColorStop(1, night ? '#081a0f' : '#173f20'); x.fillStyle = ap; x.fillRect(0, yN - 1, W, H - yN + 1);
  const t = turf(kind), y0 = Math.round(yF * dpr), y1 = Math.round(yN * dpr); x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingQuality = 'high'; x.fillStyle = night ? '#174829' : '#327a3d'; x.fillRect(0, y0, c.width, y1 - y0);
  for (let Y = y0; Y < y1; Y++) { const s = (Y / dpr - yH) / (yN - yH), z = clamp((1 / s - 1) / (1 / R - 1), 0, 1), dw = 120 * k * s * dpr; x.drawImage(t, 0, (1 - z) * (t.height - 2), t.width, 1.6, c.width / 2 - dw / 2, Y, dw, 1.5); }
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const l = x.createLinearGradient(0, yF, 0, yN); l.addColorStop(0, night ? '#0006' : '#0003'); l.addColorStop(.3, '#0000'); l.addColorStop(1, night ? '#0000' : '#ffe9b012'); x.fillStyle = l; x.fillRect(0, yF, W, yN - yF);
  if (night) for (const lx of [.2, .5, .8]) { const e = x.createRadialGradient(W * lx, (yF + yN) / 2, 0, W * lx, (yF + yN) / 2, W * .26); e.addColorStop(0, '#d9ffe21c'); e.addColorStop(1, '#0000'); x.fillStyle = e; x.fillRect(0, yF, W, yN - yF); }
  const v = x.createRadialGradient(W / 2, H * .55, W * .3, W / 2, H * .55, W * .8); v.addColorStop(0, '#0000'); v.addColorStop(1, '#0005'); x.fillStyle = v; x.fillRect(0, 0, W, H);
  // stadium shell
  const top = yS, mid = yS + (yF - yS) * .43; x.fillStyle = night ? '#1a0a10' : '#4d1220'; bowl(x, top - 8, yF); x.fill();
  // lights
  for (const lx of wide ? [.09, .34, .66, .91] : [.12, .88]) { const X = W * lx, y = top - (wide ? 44 : 34), w = wide ? 74 : 44; x.fillStyle = night ? '#2a1219' : '#3c0f1b'; x.fillRect(X - 2, y, 4, 60); x.fillRect(X - w / 2, y - 12, w, 22);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { x.fillStyle = night ? '#fffbe9' : '#ffe9c4'; x.beginPath(); x.arc(X - w / 2 + w * (i + .5) / 6, y - 6 + j * 10, wide ? 3.6 : 2.2, 0, 7); x.fill(); }
    const e = x.createRadialGradient(X, y, 0, X, y, night ? 190 : 90); e.addColorStop(0, night ? '#fff4d070' : '#fff0d050'); e.addColorStop(1, '#fff0'); x.fillStyle = e; x.fillRect(X - 190, y - 190, 380, 380); }
  // ribbon board and wall
  x.save(); x.beginPath(); x.rect(0, mid - (wide ? 9 : 7), W, wide ? 19 : 14); x.clip(); x.fillStyle = '#12060a'; x.fillRect(0, 0, W, H); x.font = `800 ${wide ? 14 : 10}px Inter,system-ui`; x.textBaseline = 'middle'; x.fillStyle = '#ff7d92'; try { x.letterSpacing = '3px'; } catch {} for (let i = 0; i < W; i += wide ? 142 : 100) x.fillText('ROLL TIDE', i + 14, mid + 1); x.restore();
  x.fillStyle = '#7d1226'; x.fillRect(0, yF - 13, W, 14); x.fillStyle = '#ffffffd0'; x.fillRect(0, yF - 14, W, 1.6); return c;
}
function bowl(x, a, b) { const d = wide ? 16 : 8; x.beginPath(); x.moveTo(0, a - d); x.quadraticCurveTo(W / 2, a + d, W, a - d); x.lineTo(W, b); x.lineTo(0, b); x.closePath(); }
function crowds() {
  const r = rnd(11), night = DARK.matches, L = [0, 1, 2].map(() => { const c = canvas(W * dpr, (yF - yS + 40) * dpr), x = c.getContext('2d'); x.scale(dpr, dpr); x.translate(0, 28 - yS); return [c, x]; });
  const pal = ['#a51c33', '#8c1329', '#b8243d', '#a51c33', '#7a0f22', '#c23349', '#f4efe9', '#f4efe9', '#fff', '#c9c2bd', '#e6c0a3', '#8f1a2e'], mid = yS + (yF - yS) * .43, d = wide ? 16 : 8, gap = wide ? 7.6 : 5;
  for (const [a, b, m] of [[yS + 3, mid - (wide ? 13 : 9), 1], [mid + (wide ? 16 : 11), yF - 17, 0]]) for (let y = a, row = 0; y < b; y += gap * .86, row++) for (let i = (row % 2) * gap / 2; i < W + gap; i += gap) {
    if (r() < .05 || (Math.abs((i / W * 9) % 1 - .5) < .035)) continue; const bend = m ? d * ((1 - Math.pow(2 * i / W - 1, 2)) * .5 - .5) * (1 - (y - a) / (b - a)) : 0, x = L[(r() * 3) | 0][1];
    x.globalAlpha = (night ? .5 : .74) + .26 * (y - yS) / (yF - yS); x.fillStyle = pal[(r() * pal.length) | 0]; x.beginPath(); x.arc(i + r() * 1.6, y + bend + r() * 1.4, gap * .4, 0, 7); x.fill(); }
  return L.map(l => l[0]);
}

/* ---------- drawing ---------- */
const v = { pick: 50, show: 0, band: 0, kind: 'n', prev: 'n', fade: 1, cam: 1, cx: 0, cy: 0, exc: 0, ball: null, helm: null, posts: 0, dead: null, first: null, rule: 0, conf: [], trail: [] };
let S0 = 0, dirty = true;
const yd = q => q.k === 'y' ? q.a - BASE : q.a, label = n => S && qNow().k === 'y' ? BASE + n : n;
function poly(a, b, fill) { const A = P(a, 0), B = P(b, 0), C = P(b, 1), E = P(a, 1); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.lineTo(E[0], E[1]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } }
function football(x, y, r, a) {
  g.save(); g.translate(x, y); g.rotate(a); const f = g.createLinearGradient(0, -r * .6, 0, r * .6); f.addColorStop(0, '#b5673a'); f.addColorStop(.5, '#8a4320'); f.addColorStop(1, '#54240f');
  g.beginPath(); g.moveTo(-r, 0); g.bezierCurveTo(-r * .55, -r * .78, r * .55, -r * .78, r, 0); g.bezierCurveTo(r * .55, r * .78, -r * .55, r * .78, -r, 0); g.fillStyle = f; g.fill(); g.save(); g.clip();
  g.strokeStyle = '#fff'; g.lineWidth = r * .13; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 1.02, 0, r * .42, r * .8, 0, 0, 7); g.stroke(); } g.restore();
  g.lineCap = 'round'; g.lineWidth = r * .08; g.beginPath(); g.moveTo(-r * .33, -r * .2); g.lineTo(r * .33, -r * .2); for (let i = -2; i <= 2; i++) { g.moveTo(i * r * .14, -r * .3); g.lineTo(i * r * .14, -r * .1); } g.stroke(); g.restore();
}
const SHELL = new Path2D('M-43 2C-46-32-24-54 6-54C38-54 55-30 53-2C52 12 48 22 43 33C41 39 36 41 30 39C22 36 14 37 8 41C2 46-6 46-11 41C-16 35-17 27-17 19C-17 12-20 9-26 8Z');
function helmet(x, y, s, face, num, a = 1) {
  g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(s / 50 * face, s / 50);
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#e9e9ee'; g.lineWidth = 5; g.beginPath(); g.moveTo(-36, 7); g.lineTo(-60, 11); g.quadraticCurveTo(-66, 26, -56, 41); g.lineTo(-13, 36); g.moveTo(-63, 24); g.lineTo(-17, 24); g.moveTo(-46, 9); g.quadraticCurveTo(-49, 26, -41, 40); g.stroke();
  const f = g.createRadialGradient(-6, -34, 4, 4, -8, 68); f.addColorStop(0, '#d8415a'); f.addColorStop(.4, '#a81c35'); f.addColorStop(1, '#5e0a1b'); g.fillStyle = f; g.fill(SHELL);
  g.save(); g.clip(SHELL); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.moveTo(-42, -9); g.bezierCurveTo(-40, -36, -20, -51, 6, -51); g.bezierCurveTo(34, -51, 50, -30, 50, 2); g.stroke(); g.restore();
  g.fillStyle = '#3d0612'; g.beginPath(); g.arc(7, 24, 5.5, 0, 7); g.fill();
  g.scale(face, 1); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 31px Inter,system-ui'; g.fillText(num, face * 9, -9); g.restore();
}
function pill(x, y, text, size, bg, fg) { g.font = `800 ${size}px -apple-system,BlinkMacSystemFont,Inter,system-ui`; const w = g.measureText(text).width + size * .9, h = size * 1.36; x = clamp(x, w / 2 + 8, W - w / 2 - 8); g.fillStyle = bg; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h * .34); g.fill(); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + size * .04); }
function flat(x, z, r, c) { const p = P(x, z); g.fillStyle = c; g.beginPath(); g.ellipse(p[0], p[1], r, r * .3, 0, 0, 7); g.fill(); return p; }
function draw(t) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.save();
  const e = v.exc; if (v.cam > 1) { g.translate(v.cx, v.cy); g.scale(v.cam, v.cam); g.translate(-v.cx, -v.cy); } if (v.shake) g.translate(Math.sin(t / 17) * v.shake, Math.cos(t / 13) * v.shake);
  if (v.fade < 1) g.drawImage(base[v.prev], 0, 0, W, H); g.globalAlpha = v.fade; g.drawImage(base[v.kind], 0, 0, W, H); g.globalAlpha = 1;
  stands.forEach((c, i) => g.drawImage(c, 0, yS - 28 - Math.abs(Math.sin(t / (120 + i * 17) + i * 2)) * (wide ? 9 : 6) * e - (RM ? 0 : Math.sin(t / 900 + i * 2) * .5), W, yF - yS + 40));
  g.fillStyle = '#7d1226'; g.fillRect(0, yF - 13, W, 13); g.fillStyle = '#ffffffd0'; g.fillRect(0, yF - 14, W, 1.6);
  if (e > .05) { const r = rnd(29); for (let i = 0; i < (wide ? 210 : 90); i++) { const X = r() * W, Y = mix(yS + 6, yF - 22, r()), ph = r() * 7, sp = 60 + r() * 50, on = Math.sin(t / sp + ph); g.globalAlpha = Math.min(1, e * 1.3) * .95; g.fillStyle = i % 2 ? '#fff' : '#e0294a'; const s = (wide ? 6 : 4) * (.7 + r() * .5); g.beginPath(); for (let j = 0; j < 7; j++) { const a = j * .9 + on; g.moveTo(X + on * 5, Y - 8 * e); g.lineTo(X + on * 5 + Math.cos(a) * s, Y - 8 * e + Math.sin(a) * s); } g.lineWidth = 1.8; g.strokeStyle = g.fillStyle; g.stroke(); } g.globalAlpha = 1; }
  if (DARK.matches && !RM) { const n = Math.floor(t / 130), r = rnd(n + 5); r(); if (r() < .3 + e) { const X = r() * W, Y = mix(yS, yF - 20, r()), f = g.createRadialGradient(X, Y, 0, X, Y, 15); f.addColorStop(0, '#fff'); f.addColorStop(.2, '#fffb'); f.addColorStop(1, '#fff0'); g.fillStyle = f; g.fillRect(X - 15, Y - 15, 30, 30); } }
  // ruled out part of the field
  if (v.dead) { const [a, b] = v.dead; g.save(); poly(a, b); g.clip(); g.fillStyle = `rgba(10,4,6,${.56 * v.deadA})`; g.fillRect(0, yF, W, yN - yF); g.restore(); }
  // catch window and marker
  if (v.show > 0) {
    const w = v.band, a = Math.max(0, v.pick - w), b = Math.min(100, v.pick + w), A = P(v.pick, 0), B = P(v.pick, 1); g.globalAlpha = v.show;
    poly(a - .5, b + .5, v.gold ? '#ffd76a5c' : '#ffffff52'); g.strokeStyle = v.gold ? '#ffd76a' : '#fff'; g.lineWidth = 2; g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    if (!v.fly) { const y = yF - (low ? 14 : wide ? 38 : 30), x = P(v.pick, 1)[0]; g.beginPath(); g.moveTo(B[0], B[1]); g.lineTo(x, y); g.stroke(); pill(x, y - (low || !wide ? 14 : 20), String(label(v.pick)), low ? 36 : wide ? 52 : 40, '#fff', '#8f1329'); const p = P(v.pick, .5); flat(v.pick, .48, wide ? 28 : 19, '#0005'); football(p[0], p[1] - (wide ? 11 : 7), wide ? 27 : 18, 0); }
    g.globalAlpha = 1;
  }
  if (v.first != null) { const p = flat(v.first, .3, wide ? 15 : 10, '#0005'); g.globalAlpha = .8; football(p[0], p[1] - 5, wide ? 14 : 10, .2); g.globalAlpha = 1; }
  // goal posts, drawn as wide as the window
  if (v.posts > 0) { const o = 1 - outQ(clamp(v.posts, 0, 1)), hh = wide ? 170 : 120, a = P(v.pick - v.band - .5, .5), b = P(v.pick + v.band + .5, .5), c = P(v.pick, .5), y = c[1] + o * 40, bar = y - hh * .3; g.globalAlpha = 1 - o; g.lineCap = 'round';
    for (const [col, lw] of [['#0004', wide ? 13 : 9], ['#ffcf3f', wide ? 9 : 6]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(c[0], y); g.lineTo(c[0], bar); g.moveTo(a[0], bar - hh); g.lineTo(a[0], bar); g.lineTo(b[0], bar); g.lineTo(b[0], bar - hh); g.stroke(); } g.globalAlpha = 1; }
  if (v.helm) { const h = v.helm, z = .5, sz = wide ? 34 : 24, bob = h.run ? Math.abs(Math.sin(t / 62)) * 7 : 0, p = flat(h.x, z, sz * .95, '#0006');
    if (h.run) for (let i = 1; i < 7; i++) { const q = P(h.x + h.face * i * 1.5 * h.sp, z); g.fillStyle = `rgba(226,240,215,${.26 - i * .038})`; g.beginPath(); g.arc(q[0], q[1] - 4 - (i * 7 % 5) * 2, 4 + i * 1.7, 0, 7); g.fill(); }
    if (v.rule) { const q = P(v.land, z), m = v.rule; g.setLineDash([7, 7]); g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(q[0], q[1] + 6); g.lineTo(mix(q[0], p[0], m), mix(q[1], p[1], m) + 6); g.stroke(); g.setLineDash([]); }
    helmet(p[0], p[1] - sz * .85 - bob, sz, h.face, h.num); if (h.got) football(p[0] - h.face * sz * .5, p[1] - sz * .12, sz * .56, -.35 * h.face); if (h.tag) pill(p[0], p[1] - sz * 2.35 - 14, h.tag, wide ? 32 : 26, '#fff', '#8f1329'); }
  if (v.ball) { const b = v.ball; if (b.sh != null) { g.fillStyle = `rgba(0,0,0,${.32})`; g.beginPath(); g.ellipse(b.sx, b.sy, b.r * .9, b.r * .26, 0, 0, 7); g.fill(); }
    v.trail.forEach((p, i) => { g.globalAlpha = i / v.trail.length * .5; g.fillStyle = '#fff'; g.beginPath(); g.arc(p[0], p[1], p[2] * .3 * i / v.trail.length, 0, 7); g.fill(); }); g.globalAlpha = 1; football(b.x, b.y, b.r, b.a); }
  g.restore();
  v.conf.forEach(c => { g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.fillStyle = c.c; g.globalAlpha = Math.min(1, c.l); g.fillRect(-c.s / 2, -c.s * .3, c.s, c.s * .6); g.restore(); });
}
let last = 0; const tw = [];
function to(ms, fn, ease = x => x) { if (RM) ms = Math.min(ms, 160); return new Promise(r => tw.push({ s: performance.now(), ms, fn: t => fn(ease(t)), r })); }
function loop(t) {
  if (!open) return; requestAnimationFrame(loop); if (document.hidden) return; const dt = Math.min(50, t - last);
  if (!tw.length && !v.conf.length && !dirty && v.exc < .02 && t - last < (RM ? 400 : 60)) return; last = t; dirty = false;
  for (let i = tw.length; i--;) { const a = tw[i], p = clamp((performance.now() - a.s) / a.ms, 0, 1); a.fn(p); if (p >= 1) { tw.splice(i, 1); a.r(); } }
  v.conf = v.conf.filter(c => { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += .0009 * dt; c.vx *= .995; c.a += c.w * dt; c.l -= dt / 2600; return c.l > 0 && c.y < H + 20; });
  draw(t);
}
function confetti(n) { if (RM) return; const c = ['#fff', '#e0294a', '#a51c33', '#f4efe9']; for (let i = 0; i < n; i++) v.conf.push({ x: Math.random() * W, y: -20 - Math.random() * 220, vx: (Math.random() - .5) * .16, vy: .06 + Math.random() * .22, a: Math.random() * 7, w: (Math.random() - .5) * .012, s: 8 + Math.random() * 8, c: c[i % 4], l: 1.7 }); }

/* ---------- game ---------- */
const I = { up: '<svg viewBox="0 0 24 24"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 12v7h14v-7"/></svg>', x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', on: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6l-5 4zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4m0-4-4 4"/></svg>', q: '<svg viewBox="0 0 24 24"><path d="M9 9a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.5M12 17.8v.1"/></svg>', s: '<svg viewBox="0 0 24 24"><path d="M6 19v-6M12 19V5M18 19v-9"/></svg>' };
const ORD = ['1st', '2nd', '3rd', '4th', 'OT'];
const qNow = () => S.q > 3 ? OVERTIME[S.no % OVERTIME.length] : D.qs[Math.min(S.q, 3)];
const oppAt = q => D.opp.q.slice(0, q + 1).reduce((a, b) => a + b, 0), me = () => S.rows.reduce((a, r) => a + r.pts, 0);
const keep = () => store.set('d' + S.no, S);
function board(flash) {
  const o = S.oppShown, m = me(); bug.innerHTML = `<div class="t ${flash === 'me' ? 'up' : ''}" style="--c:#9e1b32"><span>ALA</span><b>${m}</b></div><div class="q">${S.done ? 'Final' : ORD[S.q]}</div><div class="t ${flash === 'opp' ? 'up' : ''}" style="--c:${D.opp.c}"><b>${o}</b><span>${D.opp.ab}</span></div>`;
  bug.setAttribute('aria-label', `Alabama ${m}, ${D.opp.name} ${o}`);
}
const scrim = $('#scrim'), say = html => { ask.innerHTML = html; ask.classList.remove('off'); scrim.style.height = ask.offsetTop + ask.offsetHeight + 70 + 'px'; scrim.style.opacity = 1; }, hush = () => { ask.classList.add('off'); scrim.style.opacity = 0; act.classList.add('off'); };
const foot = html => { act.innerHTML = html; act.classList.remove('off'); };
function situation() {
  const d = S.oppShown - me(), o = D.opp.name;
  if (S.q > 3) return 'Overtime. Make this kick and you win.';
  if (S.q < 3) return `${ORD[S.q]} quarter. ` + (d > 0 ? `${o} leads by ${d}.` : d < 0 ? `You lead by ${-d}.` : S.q || S.oppShown ? 'All tied up.' : 'Your ball.');
  return '4th quarter. ' + (d < 0 ? 'The game is yours. Run it up.' : !d ? 'Tied. Any points win it.' : d < 3 ? `Down ${d}. A field goal wins it.` : d === 3 ? 'Down 3. A field goal ties, a touchdown wins.' : d < 7 ? `Down ${d}. You need a touchdown.` : d === 7 ? 'Down 7. A touchdown ties it.' : d === 8 ? 'Down 8. Only a perfect throw ties it.' : `Down ${d}. Play for pride.`);
}
function aim(lo, hi, start) { v.lo = lo; v.hi = hi; v.pick = clamp(start, lo, hi); v.fly = false; cv.setAttribute('aria-valuemin', label(lo)); cv.setAttribute('aria-valuemax', label(hi)); set(v.pick); }
function set(n) { const o = v.pick; v.pick = clamp(Math.round(n), v.lo, v.hi); if (o !== v.pick) beep(1500, .025, .012, 'square'); cv.setAttribute('aria-valuenow', label(v.pick)); cv.setAttribute('aria-valuetext', String(label(v.pick))); dirty = true; }
let phase = '';
function controls() {
  const second = S.first != null, ot = S.q > 3, kick = S.mode === 'fg';
  foot(`${second ? `<div class="modes" role="group" aria-label="Fourth down"><button data-d="mode" data-v="fg" aria-pressed="${kick}">Kick it<span>3 points, within ${FG}</span></button><button data-d="mode" data-v="go" aria-pressed="${!kick}">Go for it<span>7 points, within ${GO}</span></button></div>` : ''}
   <div class="go"><button class="step" data-d="nudge" data-v="-1" aria-label="Back one"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><button class="main" data-d="throw">${ot || second && kick ? 'Kick' : 'Throw'}</button><button class="step" data-d="nudge" data-v="1" aria-label="Up one"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button></div>`);
}
function band(w, gold) { const a = v.band; v.gold = gold; return to(260, t => { v.band = mix(a, w, t); }, outQ); }
async function possession() {
  phase = 'busy'; v.helm = v.ball = v.dead = v.first = null; v.rule = v.posts = 0; v.trail = []; const q = qNow();
  if (S.q < 4 && S.oppShown !== oppAt(S.q)) { board(); await wait(350); S.oppShown = oppAt(S.q); keep(); board('opp'); beep(120, .3, .08, 'triangle'); hum(.05, .2); const p = D.opp.q[S.q]; say(`<small>${ORD[S.q]} quarter</small><h1>${D.opp.name} ${p === 3 ? 'kicks a field goal' : p >= 6 && p < 9 ? 'scores a touchdown' : `puts up ${p}`}.</h1>`); await wait(1500); hush(); hum(.018, 1); await wait(300); } else board();
  if (v.kind !== q.k) { v.prev = v.kind; v.kind = q.k; v.fade = 0; to(700, t => v.fade = t, inOut); }
  const second = S.first != null, ot = S.q > 3; S.mode = ot ? 'fg' : second ? S.mode || 'fg' : null;
  if (second) { const up = yd(q) > S.first; v.dead = up ? [0, S.first + TD + .5] : [S.first - TD - .5, 100]; v.deadA = 0; v.first = S.first; to(600, t => v.deadA = t); 
    const lo = up ? S.first + TD + 1 : 0, hi = up ? 100 : S.first - TD - 1; aim(lo, hi, S.first + (up ? 1 : -1) * 12);
    if (S.q === 3 && S.oppShown - me() > 3) S.mode = 'go';
    const far = Math.abs(yd(q) - S.first) > 25; say(`<small>4th down. It’s ${far ? 'a lot ' : ''}${q.k === 'y' ? up ? 'later' : 'earlier' : up ? 'more' : 'less'} than ${label(S.first)}.</small><h1>${esc(q.t)}</h1><p>${esc(q.clue)}</p>`);
  } else { aim(0, 100, 50); say(`<small>${situation()}</small><h1>${esc(q.t)}</h1>`); }
  controls(); const w = S.mode === 'fg' ? FG : S.mode === 'go' ? GO : TD; v.band = 0; v.show = 0; to(350, t => v.show = t); band(w, S.mode === 'fg'); phase = 'aim';
}
async function fire() {
  if (phase !== 'aim') return; phase = 'air'; audio(); const q = qNow(), kick = S.mode === 'fg', last_ = S.first != null || S.q > 3, win = kick ? FG : S.mode === 'go' ? GO : TD, truth = yd(q), off = Math.abs(v.pick - truth), hit = off <= win, pick = v.pick;
  hush(); v.fly = true; hum(.05, .6); beep(300, .35, .05, 'sine', 900);
  if (kick) { to(420, t => v.posts = t); await wait(420); }
  const land = v.land = kick ? truth : pick, L = P(land, .5), sz = wide ? 24 : 17, sx = -70, sy = yN + 60, ap = Math.min(yS * .75, L[1] - 250), ey = kick ? L[1] - (wide ? 96 : 70) : L[1] - 10;
  const at = t => { const x = mix(sx, L[0], t), y = (1 - t) * (1 - t) * sy + 2 * t * (1 - t) * ap * .6 + t * t * ey, y2 = (1 - t - .01) ** 2 * sy + 2 * (t + .01) * (1 - t - .01) * ap * .6 + (t + .01) ** 2 * ey;
    v.ball = { x, y, r: mix(sz * 2.5, sz, Math.pow(t, .7)), a: kick ? t * 34 : Math.atan2(y2 - y, (L[0] - sx) * .01) + Math.sin(t * 60) * .05, sh: 1, sx: x, sy: mix(yN, L[1], t) }; v.trail.push([x, y, v.ball.r]); if (v.trail.length > 22) v.trail.shift(); };
  const cam = (z, x, y, ms) => { const a = v.cam, b = v.cx || x, c = v.cy || y; if (RM) return; to(ms, t => { v.cam = mix(a, z, t); v.cx = mix(a > 1 ? b : x, x, t); v.cy = mix(a > 1 ? c : y, y, t); }, inOut); };
  const HANG = .8; cam(1.32, clamp(L[0], W * .12, W * .88), yF + 30, 1900);
  await to(950, t => at(HANG * (1 - Math.pow(1 - t, 1.7))));
  // the hang: the crowd goes quiet and the receiver runs under it, if there is one
  hum(.004, .3); const runs = !kick && (hit || last_), face = truth > 60 ? -1 : 1, from = face > 0 ? 113 : -13, num = String(label(truth)).slice(-2).padStart(q.k === 'y' ? 2 : 1, '0');
  for (let i = 0; i < 3; i++) setTimeout(() => beep(62, .16, .16), i * 330);
  const slow = to(kick ? 900 : 1250, t => at(mix(HANG, .93, t))); if (runs) to(1200, t => { const x = mix(from, truth, t); v.helm = { x, face, num, run: t < .985, sp: 1 - t * .85 }; }, t => 1 - Math.pow(1 - t, 2.6));
  await slow; await to(kick ? 260 : 190, t => at(mix(.93, 1, t)));
  let pts = 0, exact = !kick && off === 0; if (hit) pts = kick ? 3 : exact ? 8 : 7;
  const shake = n => to(380, t => v.shake = RM ? 0 : n * (1 - t));
  if (hit) {
    if (kick) { shake(3); roar(); v.posts = 1; to(420, t => { if (!v.ball) return; v.ball.y -= 2.2 * (1 - t); v.ball.r = sz * (1 - .45 * t); }); } else { v.ball = null; v.trail = []; shake(8); beep(70, .22, .3); roar(); v.show = 0; v.helm.run = false; v.helm.got = true; }
    to(350, t => v.exc = t); confetti(kick ? 50 : exact ? 260 : 150);
  } else {
    beep(80, .14, .2); groan(); v.trail = []; if (!kick) { const b = { ...v.ball }; to(620, t => { const h = Math.abs(Math.sin(t * Math.PI * 2)) * 32 * (1 - t); v.ball = { ...b, x: b.x + t * 26, y: L[1] - 7 - h, r: sz, a: b.a + t * 9, sh: 1, sx: b.x + t * 26, sy: L[1] }; }); }
  }
  if (!hit && !last_) { S.first = pick; keep(); say(`<div class="big">${off <= 8 ? 'Just off his fingertips' : 'Incomplete'}</div>`); await wait(1150); hush(); v.show = 0; cam(1, v.cx, v.cy, 550); await wait(600); v.ball = null; return possession(); }
  // settle the possession
  const tag = String(label(truth)); if (!v.helm) v.helm = { x: truth, face, num }; v.helm.run = false; v.helm.tag = tag; if (kick) v.ball = null; if (!hit) { v.show = 0; if (!kick) to(500, t => v.rule = t, outQ); }
  if (kick && !hit) to(300, t => v.posts = 1 - t);
  S.rows.push({ pts, f: S.q > 3 ? null : S.first, p: pick, m: S.mode, off }); S.first = null; S.mode = null; const ot = S.q > 3; if (ot && !hit) S.oppShown += 3; const played = S.q; S.q++; const tie = me() === S.oppShown; S.done = played > 3 || played === 3 && !tie; S.shown = played; keep(); if (S.done) settle();
  { const n = S.q; S.q = played; const d = S.done; S.done = false; board(pts ? 'me' : ot ? 'opp' : ''); S.q = n; S.done = d; }
  const unit = q.k === 'y' ? off === 1 ? 'year' : 'years' : 'yards', noun = q.k === 'y' ? `${off} ${unit} off` : `Off by ${off}`;
  hush(); await wait(150); say(`<div class="big">${hit ? kick ? 'It’s good!' : exact ? 'Dead center!' : 'Touchdown!' : kick ? 'No good' : 'No catch'}</div><p><b>${hit ? exact ? 'Seven, plus the two-point conversion.' : off ? noun + (kick ? ', and through.' : ', and caught.') : 'Right on the number.' : noun + '.'}</b><br>${esc(q.f)}</p>`);
  await wait(hit ? 1500 : 1100); cam(1, v.cx, v.cy, 700); if (hit) to(900, t => v.exc = 1 - t);
  phase = 'next'; foot(`<button class="main" data-d="next">${S.done ? 'Final score' : S.q > 3 ? 'Overtime' : ORD[S.q] + ' quarter'}</button>`);
}
async function next() { if (phase !== 'next') return; if (S.done && me() > S.oppShown && !mute) O.win?.(); /* inside the tap, or an iPad won't play it */ phase = 'busy'; hush(); await wait(280); v.exc = 0; v.show = 0; if (S.done) return end(); possession(); }

/* ---------- season, share, sheets ---------- */
const season = () => store.get('season', { w: 0, l: 0, days: 0, best: 0, last: 0, td: 0, thr: 0, pts: 0 });
function settle() { const s = season(); if (s.last >= S.no || S.no !== O.today) return; me() > S.oppShown ? s.w++ : s.l++; s.days = s.last === S.no - 1 ? s.days + 1 : 1; s.best = Math.max(s.best, s.days); s.last = S.no; s.td += S.rows.filter(r => r.pts > 6).length; s.thr += S.rows.length; s.pts += me(); store.set('season', s); }
const mark = r => r.pts === 8 && r.f == null ? '🎯' : (r.f != null ? '⬜' : '') + (r.pts > 6 ? r.pts === 8 ? '🎯' : '🏈' : r.pts === 3 ? '🟨' : '⬜');
const share = () => `Deep Ball No. ${S.no}\n🐘 ${me()}  ${D.opp.e} ${S.oppShown}\n\n${S.rows.map(r => `${mark(r)}${r.pts ? ' +' + r.pts : ''}`).join('\n')}\n\n${me() > S.oppShown ? `Beat ${D.opp.name}` : `Lost to ${D.opp.name}`}`+ (S.no === O.today ? `. ${season().w}–${season().l} this season` : '.');
const word = r => r.pts > 6 ? (r.pts === 8 ? 'Dead center' : r.f != null ? '4th down touchdown' : 'Touchdown') : r.pts ? 'Field goal' : r.m === 'fg' ? 'Missed the kick' : 'Turned over on downs';
function end() {
  board(); const m = me(), o = S.oppShown, w = m > o, s = season(), them = O.them?.(); O.done?.({ no: S.no, pts: m, opp: o, d: S.rows.map(mark).join(' ') }); phase = 'end'; v.helm = null; v.posts = 0; v.dead = null; hush(); foot(`<button class="main" data-d="end">Final score</button>`); if (w) { confetti(200); to(300, t => v.exc = t).then(() => to(3500, t => v.exc = 1 - t)); }
  dlg.innerHTML = `<div class="sheet"><div class="top"><div><h2>${w ? m - o > 14 ? 'A blowout. Roll Tide.' : 'Roll Tide.' : o - m < 4 ? 'So close.' : 'Tough one.'}</h2><p class="soft">${esc(D.game)}</p></div><button class="x" data-d="close" aria-label="Close">${I.x}</button></div>
   <div class="final"><div><b>${m}</b><span>You</span></div><i>${S.rows.length > 4 ? 'Final, OT' : 'Final'}</i><div><b>${o}</b><span>${D.opp.name}</span></div></div>
   <div class="drives">${S.rows.map((r, i) => `<div class="${r.pts > 6 ? '' : r.pts ? 'fg' : 'no'}"><span class="soft">${ORD[i]}</span><span class="bar"><i style="width:${r.pts > 6 ? 100 : r.pts ? 72 : clamp(66 - r.off, 18, 60)}%"></i><em>${word(r)}</em></span><b>${r.pts}</b></div>`).join('')}</div>
   <p class="soft">Really, Alabama ${D.real[0] > D.real[1] ? 'won' : 'lost'} ${Math.max(...D.real)}–${Math.min(...D.real)}. ${esc(D.note)}</p>
   ${them ? `<div class="vs"><div><b>${esc(O.other)}</b> <span class="soft">scored ${+them.pts}</span></div><span class="dots">${esc(them.d).replace(/ /g, '&ensp;')}</span></div>` : ''}
   ${S.no === O.today ? `<div class="four">${[[`${s.w}–${s.l}`, 'Record'], [s.days, s.days === 1 ? 'Day' : 'Days in a row'], [(s.thr ? Math.round(100 * s.td / s.thr) : 0) + '%', 'Touchdowns'], [Math.round(s.pts / Math.max(1, s.w + s.l)), 'Points a game']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>` : ''}
   <button class="share" data-d="share">Share</button><button class="done" data-d="leave">Done</button></div>`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  if (w && O.photo) O.photo.then(u => { const t = dlg.querySelector('.sheet'); if (t && !dlg.querySelector('.cele')) t.insertAdjacentHTML('beforebegin', `<img class="cele" src="${u}" alt="">`); }).catch(() => {});
}
function how() { dlg.innerHTML = `<div class="sheet"><div class="top"><h2>How to play</h2><button class="x" data-d="close" aria-label="Close">${I.x}</button></div><ul class="how">
  <li><svg viewBox="0 0 62 62"><rect width="62" height="62" fill="#3f9049"/><path d="M12 0v62M31 0v62M50 0v62" stroke="#fff" stroke-width="2"/><rect x="22" width="18" height="62" fill="#fff6"/><ellipse cx="31" cy="34" rx="12" ry="7.5" fill="#8a4320"/><path d="M27 32h8" stroke="#fff" stroke-width="2"/></svg><p><b>Every answer is a spot on the field.</b>Numbers run from 0 to 100. Years run from 1926 to 2026, one yard a year.</p></li>
  <li><svg viewBox="0 0 62 62"><path d="M10 46Q28 2 48 34" fill="none" stroke="#9e1b32" stroke-width="4" stroke-dasharray="1 8" stroke-linecap="round"/><ellipse cx="48" cy="38" rx="9" ry="6" fill="#8a4320"/></svg><p><b>Drag the ball there and throw.</b>Land within ${TD} for a touchdown. Hit it exactly and you get the two-point conversion too.</p></li>
  <li><svg viewBox="0 0 62 62"><path d="M31 54V38M15 10v28h32V10" fill="none" stroke="#eab03a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><p><b>Miss, and it’s fourth down.</b>You get a clue. Kick for 3 points, or go for it for 7.</p></li></ul>
  <p>Four quarters against a real opponent. They score what they really scored on Alabama. Beat it.</p><button class="share" data-d="close">Play</button></div>`; dlg.showModal(); }
function start() {
  D = dayOf(O.no); const no = O.no, w = wday(no), sun = w === 0; S = store.get('d' + no, null) || { no, q: 0, rows: [], first: null, mode: null, oppShown: 0, done: false, on: false }; phase = 'intro'; Object.assign(v, { helm: null, ball: null, dead: null, first: null, posts: 0, show: 0, cam: 1, exc: 0, conf: [], trail: [], fly: false, rule: 0, kind: qNow().k, fade: 1 }); hush();
  if (S.done) { S.q = Math.min(S.q, 4); bug.classList.add('on'); return end(); }
  if (S.on) { bug.classList.add('on'); board(); return possession(); }
  bug.classList.remove('on'); const t = D.opp.q.reduce((a, b) => a + b, 0);
  say(`<small>${w === 6 ? 'Saturday. Game day.' : sun ? 'Sunday do-over' : NAMES[w]}, No. ${no}</small><div class="big">${D.opp.name}</div><p>${esc(D.game)}. ${sun ? 'This one got away.' : ''} They put up ${t} on Alabama${sun ? ' in regulation' : ''}.<br><b>Can you beat it?</b></p>`); foot('<button class="main" data-d="kickoff">Kick off</button>');
}
const A = {
  sound: b => { mute = !mute; store.set('mute', mute); b.innerHTML = mute ? I.off : I.on; if (mute) O.quiet?.(); mute ? hum(0, .1) : (audio(), hum(.018)); }, how, close: () => dlg.close(), end, leave: () => Deep.close(),
  nudge: b => phase === 'aim' && set(v.pick + +b.dataset.v), throw: fire, next,
  mode: b => { S.mode = b.dataset.v; keep(); controls(); band(S.mode === 'fg' ? FG : GO, S.mode === 'fg'); beep(500, .05, .03); },
  kickoff: async () => { if (phase !== 'intro') return; phase = 'busy'; audio(); S.on = true; keep(); hush(); beep(2300, .28, .05, 'square', 2200); hum(.12, .3); setTimeout(() => hum(.018, 1), 900); board(); bug.classList.add('on'); await wait(500); possession(); },
  share: async b => { const text = share(), s = t => { b.textContent = t; setTimeout(() => b.textContent = 'Share', 1800); }; if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); s('Copied'); } catch { s('Couldn’t copy'); } }
};
root.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) A[b.dataset.d]?.(b); else if (e.target === dlg) dlg.close(); });
let drag = null; cv.addEventListener('pointerdown', e => { if (phase !== 'aim' || e.clientY < yS - 90) return; cv.setPointerCapture(e.pointerId); const x = P(v.pick, .5)[0], u = k * sOf(.5); if (Math.abs(e.clientX - x) > (wide ? 60 : 44)) set(50 + (e.clientX - W / 2) / u); drag = { x: e.clientX, p: v.pick, u: wide ? u : u * 1.5 }; });
cv.addEventListener('pointermove', e => { if (drag) set(drag.p + (e.clientX - drag.x) / drag.u); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => drag = null);
addEventListener('keydown', e => { if (!open || dlg.open || phase !== 'aim') return; const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -5, ArrowUp: 5 }[e.key]; if (d) { set(v.pick + d); e.preventDefault(); } else if (e.key === 'Enter' && !e.target.closest('button')) fire(); });
addEventListener('resize', () => { if (!open) return; layout(); dirty = true; }); DARK.addEventListener('change', () => { if (!open) return; layout(); dirty = true; });
$('[data-d=sound]').innerHTML = mute ? I.off : I.on; $('[data-d=how]').innerHTML = I.q; $('.out').innerHTML = I.x;
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : open && ac.resume(); });
window.Deep = { share, dayOf, season, state: no => store.get('d' + no, null), mine: s => ({ pts: s.rows.reduce((a, r) => a + r.pts, 0), opp: s.oppShown, d: s.rows.map(mark).join(' ') }), word,
  shareOf: no => { const a = [D, S, O]; D = dayOf(no); S = store.get('d' + no, null); O = { ...O, today: O.today ?? no }; const t = share(); [D, S, O] = a; return t; },
  close: () => { if (!open) return; open = false; root.hidden = true; if (dlg.open) dlg.close(); document.documentElement.classList.remove('deepon'); hum(0, .1); ac?.suspend(); O.close?.(); },
  open: o => { O = o; open = true; root.hidden = false; document.documentElement.classList.add('deepon'); ac?.resume(); if (!mute) crowd && hum(.018);
    Promise.all([document.fonts.load('800 20px Inter'), document.fonts.load('800 20px Archivo')]).catch(() => {}).then(() => { if (!open) return; layout(); start(); requestAnimationFrame(loop); if (!store.get('knows', false)) { store.set('knows', true); how(); } }); },
  test: { v, get S() { return S; }, get phase() { return phase; }, q: () => ({ a: yd(qNow()) }), set } };
})();

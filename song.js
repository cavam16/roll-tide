// Opening sound. Mike picks his own purchased song once; a trimmed clip stays on this device only (IndexedDB). No song: an original thunder-and-drums opening.
// <audio> plays it (ignores the silent switch). Web Audio stands by in case <audio> won't start, and does fades, because iPad volume is read-only to a page.
window.OpeningSong = (() => {
  const DB = 'opening-sound', KEY = 'song', RATE = 44100, V = 1, SYNTH_CUES = { T: 14.4, gap: 2.4, rumble: 0, strike: 1.2, drums: 2.4, build: 9.6, final: 14.4, end: 28 };
  const ACCEPT = 'audio/*,.m4a,.mp3,.wav,.aif,.aiff,.flac', now = () => performance.now() / 1000;
  const within = (p, ms, msg) => new Promise((y, n) => { const t = setTimeout(() => n(new Error(msg)), ms); p.then(v => { clearTimeout(t); y(v); }, e => { clearTimeout(t); n(e); }); });
  const fail = (code, msg) => Object.assign(new Error(msg), { code });

  /* storage: raw bytes, not a Blob, so the copy never depends on Safari's Blob store */
  const idb = (mode, run, ms = 15000) => within(new Promise((y, n) => {
    const o = indexedDB.open(DB, 1); o.onupgradeneeded = () => o.result.createObjectStore('s'); o.onerror = () => n(o.error); o.onblocked = () => n(new Error('blocked'));
    o.onsuccess = () => { const d = o.result, t = d.transaction('s', mode), r = run(t.objectStore('s')); t.oncomplete = () => { d.close(); y(r.result); }; t.onerror = t.onabort = () => { d.close(); n(t.error || new Error('aborted')); }; };
  }), ms, 'storage timed out');
  const sum = b => { const u = new Uint32Array(b, 0, b.byteLength >> 2); let h = 2166136261; for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return h >>> 0; };
  const good = r => r && r.v === V && r.wav instanceof ArrayBuffer && r.wav.byteLength === r.bytes && r.bytes > 44 && sum(r.wav) === r.sum;
  const info = r => { const { wav, sum, v, ...x } = r; return x; };

  /* PCM and WAV */
  function wav(chs, rate, from, to, fade, gain = 1) { // Float32 channels -> 16-bit stereo WAV, fading out over the last `fade` seconds
    const n = to - from, out = new ArrayBuffer(44 + n * 4), d = new DataView(out), s = new Int16Array(out, 44), L = chs[0], R = chs[1] || L, f = Math.min(n, Math.round(fade * rate));
    const tx = (o, t) => { for (let i = 0; i < 4; i++) d.setUint8(o + i, t.charCodeAt(i)); };
    tx(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); tx(8, 'WAVE'); tx(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); tx(36, 'data'); d.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { const g = f && i > n - f ? gain * (n - i) / f : gain, a = L[from + i] * g, b = R[from + i] * g; s[2 * i] = (a > 1 ? 1 : a < -1 ? -1 : a) * 32767; s[2 * i + 1] = (b > 1 ? 1 : b < -1 ? -1 : b) * 32767; }
    return out;
  }
  function toBuffer(w, at) { // our own WAV back to an AudioBuffer, from `at` seconds
    const s = new Int16Array(w, 44), o = Math.min(Math.floor(at * RATE), s.length / 2 - 1), n = s.length / 2 - o, b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE }), L = b.getChannelData(0), R = b.getChannelData(1);
    for (let i = 0; i < n; i++) { L[i] = s[2 * (o + i)] / 32768; R[i] = s[2 * (o + i) + 1] / 32768; } return b;
  }

  /* Mike's side: choose, check, keep */
  const pick = () => new Promise(y => { const i = document.createElement('input'); i.type = 'file'; i.accept = ACCEPT; i.style.display = 'none'; document.body.append(i); i.onchange = () => { y(i.files[0] || null); i.remove(); }; i.addEventListener('cancel', () => { y(null); i.remove(); }); i.click(); });
  // While a song is being saved, anything that wants to play waits for it, so the gift can't open on the old sound.
  let saving = null;
  const save = (file, o) => { const p = keep(file, o); saving = p.catch(() => {}); ready = null; return p; };
  async function keep(file, { start = 0, seconds = 90, fade = 3, beat, session = false } = {}) { // beat: works out the shouts of the album version. session: if storage is off, keep it until the page closes (the preview)
    const name = file.name || 'song';
    if (/\.(m4p|movpkg)$/i.test(name)) throw fail('protected', 'That copy is locked to Apple Music, so nothing else can play it. Buy the song, then choose the file you bought.');
    if (file.size > 300e6) throw fail('big', 'That file is too big to be one song.');
    if (file.size < 2e4) throw fail('notsong', 'That file isn\'t a song.');
    let raw; try { raw = await within(file.arrayBuffer(), 60000, 'slow'); } catch { throw fail('unread', 'Couldn\'t open that file. In Files, tap it once so it downloads, then choose it again.'); }
    const u = new Uint8Array(raw), head = new TextDecoder('latin1').decode(u.subarray(0, 12));
    if (head.startsWith('PK')) throw fail('zip', 'That\'s a zip file. In Files, tap it once to open it, then choose the song inside.');
    if (head.slice(4, 8) === 'ftyp' && has(u)) throw fail('protected', 'That copy is locked to Apple Music, so nothing else can play it. Buy the song, then choose the file you bought.');
    let b; try { b = await within(new OfflineAudioContext(2, 1, RATE).decodeAudioData(raw), 60000, 'slow'); } catch { throw fail('notsong', 'This device can\'t play that file. Choose an M4A or MP3 copy of the song.'); }
    if (b.duration < 45) throw fail('preview', `That's only ${Math.round(b.duration)} seconds long, so it's a preview. Choose the whole song.`);
    const chs = Array.from({ length: Math.min(b.numberOfChannels, 2) }, (_, c) => b.getChannelData(c)); let lead = 0; const max = RATE * 5;
    while (lead < max && chs.every(c => Math.abs(c[lead]) < .002)) lead++;
    if (lead === max) lead = 0; lead = Math.max(0, lead - 441); // drop silence so 0:00 is the first sound, whichever shop it came from
    const from = Math.min(lead + Math.round(start * RATE), b.length - RATE), to = Math.min(b.length, from + Math.round(seconds * RATE)), clip = chs.map(c => c.subarray(from, to));
    let pk = 0; for (const c of clip) for (let i = 0; i < c.length; i++) if (Math.abs(c[i]) > pk) pk = Math.abs(c[i]);
    if (pk < .01) throw fail('silent', 'That file is silent. Choose another copy of the song.');
    const w = wav(chs, RATE, from, to, fade, Math.min(4, .97 / pk)), studio = Math.abs(b.duration - 292) < 6; // as loud as it goes without clipping: one level for the whole clip
    let on; try { on = studio && !start && beat ? beat(clip, RATE) : undefined; } catch {}
    const rec = { v: V, name, beat: on || undefined, duration: b.duration, trimmed: lead / RATE, seconds: (to - from) / RATE, savedAt: Date.now(), bytes: w.byteLength, sum: sum(w), wav: w };
    navigator.storage?.persist?.().catch(() => {});
    stop(); temp = null; try { await idb('readwrite', o => o.put(rec, KEY)); if (!good(await idb('readonly', o => o.get(KEY)))) throw 0; } catch (e) { if (session) temp = rec; else throw fail('storage', e?.name === 'QuotaExceededError' ? 'This device is out of space. Free some up and try again.' : 'The song didn\'t save. Close the app, open it and try again.'); }
    drop(); return { ...info(rec), studio, kept: await navigator.storage?.persisted?.().catch(() => false) ?? false };
  }
  function has(u) { const at = (i, t) => [...t].every((c, k) => u[i + k] === c.charCodeAt(0)); for (let i = 0; (i = u.indexOf(115, i)) >= 0; i++) if (at(i, 'stsd') && (at(i + 16, 'drms') || at(i + 16, 'enca'))) return true; return false; } // Apple's locked files name their sound track 'drms'
  let temp = null; const get = async () => { if (temp) return temp; const r = await idb('readonly', o => o.get(KEY)); return good(r) ? r : null; };
  const load = () => get().then(r => r && info(r), () => null); // what's saved, or null when missing, damaged or unreadable
  const setBeat = async beat => { const r = await get(); if (!r) return; r.beat = beat; if (r !== temp) await idb('readwrite', o => o.put(r, KEY)); if (kit?.source === 'song') kit.beat = beat; };
  const remove = async () => { stop(); temp = null; await idb('readwrite', o => o.delete(KEY)); drop(); };
  const drop = () => { if (kit) URL.revokeObjectURL(kit.url); ready = kit = null; }; // so the next tap can't play the one before

  /* The original opening, for when there's no song. tools/opening-sound.js made it. */
  async function synth() { const r = await fetch('audio/opening.mp3'); if (!r.ok) throw new Error('no opening sound'); const b = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await r.arrayBuffer()); return wav([b.getChannelData(0), b.getChannelData(1)], RATE, 0, b.length, 1); }

  // Storage can fail for a moment just after the device wakes. That isn't the same as having no song, so ask again before settling for the drums.
  async function sure() { if (temp) return temp; for (let i = 0; ; i++) try { const r = await idb('readonly', o => o.get(KEY), 5000); return good(r) ? r : null; } catch { if (i === 2) return null; await new Promise(y => setTimeout(y, 500)); } }

  /* playing */
  let ready = null, kit = null, play = null;
  // Call when the wrapped box appears. Everything slow happens here, so the tap itself waits on nothing.
  const preload = () => ready ||= (async () => {
    await saving; const r = await sure(), w = r ? r.wav : await synth(); if (kit) URL.revokeObjectURL(kit.url);
    kit = { source: r ? 'song' : 'synth', beat: r ? r.beat : SYNTH_CUES, wav: w, seconds: (w.byteLength - 44) / 4 / RATE, url: URL.createObjectURL(new Blob([w], { type: 'audio/wav' })) }; fresh(); return { source: kit.source, seconds: kit.seconds, beat: kit.beat };
  })().catch(e => { ready = null; kit = null; return { source: 'silent', seconds: 0, cues: null, error: String(e) }; });
  const fresh = () => { kit.el = new Audio(); kit.el.preload = 'auto'; kit.el.src = kit.url; kit.el.load(); }; // a new element each time: iOS 26 can leave a reused one "playing" in silence
  const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };

  // Call directly inside the tap. Never throws, never waits. Returns { ready } -> 'song' | 'synth' | 'silent', how the opening is really running.
  function start({ sound = true, at = 0, onend } = {}) {
    stop(); let settle; const p = play = { via: 'wait', src: 'silent', at: 0, t0: now(), seen: 0, seenT: now(), last: 0, off: at, onend, len: Math.max(0, (kit?.seconds || 0) - at) }; p.ready = new Promise(y => settle = y);
    p.go = via => { if (play !== p || p.via === via) return; p.via = via; p.at = pos(p); p.t0 = p.seenT = now(); p.seen = p.at; if (via === 'silent') p.el?.pause(); settle(p.src = via === 'silent' ? 'silent' : p.kit.source); };
    if (!sound || !kit && !ready) { p.go('silent'); return { ready: p.ready }; }
    session('playback'); p.el = kit?.el; p.kit = kit;
    try { p.ac = new (window.AudioContext || window.webkitAudioContext)(); p.ac.resume().catch(() => {}); } catch {}
    const second = () => { if (play !== p || p.via !== 'wait') return; clearTimeout(p.w); p.el?.pause(); const c = p.ac; if (!c) return p.go('silent'); try { run(p, 0, 1); } catch { return p.go('silent'); } const t = now(); (function look() { if (play !== p || p.via !== 'wait') return; if (pos(p) > .01) return p.go('web'); if (now() - t > .7) { halt(p); return p.go('silent'); } setTimeout(look, 30); })(); };
    if (!kit) { p.w = setTimeout(() => p.go('silent'), 1500); ready.then(() => { if (play !== p || p.via !== 'wait') return; if (!kit) return p.go('silent'); p.kit = kit; p.len = Math.max(0, kit.seconds - at); second(); }); } // tapped before the clip was ready: Web Audio is unlocked now and plays it the moment it is
    else { p.w = setTimeout(second, 900); try { if (at) p.el.currentTime = at; const r = p.el.play(); r?.catch(second); } catch { second(); }
    (function look() { if (play !== p || p.via !== 'wait' || p.node) return; if (p.el.currentTime > at + .01 && !p.el.seeking) { clearTimeout(p.w); return p.go('el'); } setTimeout(look, 16); })(); }
    try { navigator.wakeLock?.request('screen').then(l => { if (play === p) p.lock = l; else l.release(); }, () => {}); } catch {}
    p.tick = setInterval(() => { if (play === p && p.via !== 'wait' && !p.held && time() >= p.len) { clearInterval(p.tick); p.onend?.(); } }, 100);
    return { ready: p.ready };
  }
  function run(p, at, g) { const c = p.ac, n = c.createBufferSource(); p.gain ||= c.createGain(); p.gain.gain.value = g; p.gain.connect(c.destination); n.buffer = toBuffer(p.kit.wav, at + p.off); n.connect(p.gain); p.node = n; p.nodeT = c.currentTime + .02; p.nodeAt = at; n.start(p.nodeT); }
  const halt = p => { try { p.node?.stop(); } catch {} };
  const pos = p => p.via === 'silent' ? p.at : p.node ? p.nodeAt + Math.max(0, p.ac.currentTime - p.nodeT - (p.ac.outputLatency || 0)) : Math.max(0, (p.el?.currentTime || 0) - p.off);
  // Seconds since the first sound. Always moves forward, even if the sound dies, so pictures timed to it can't freeze.
  function time() {
    const p = play; if (!p || p.via === 'wait') return 0; if (p.held) return p.last; const n = now(); let t = p.at + n - p.t0;
    if (p.via !== 'silent' && t < p.len) { const a = pos(p); if (a !== p.seen) { p.seen = a; p.seenT = n; const d = a - t; p.at += Math.abs(d) > .25 ? d : d * .1; t = p.at + n - p.t0; } else if (n - p.seenT > 1 && a < p.len - .3) { p.at = p.last; p.t0 = n; p.via = p.src = 'silent'; p.el?.pause(); t = p.last; } }
    return p.last = Math.max(p.last, t);
  }
  const can = () => { const a = new Audio(); a.volume = .5; return a.volume === .5 && !api.fixedVolume; };
  // Fades. Off iPad the element's volume does it. On iPad the sound crosses to Web Audio, already unlocked by the tap; if that isn't running, a fade out just ends on time.
  function ramp(to, secs) {
    const p = play; if (!p || p.via === 'silent' || p.via === 'wait') return new Promise(y => setTimeout(y, 0)); clearInterval(p.f);
    if (!p.node && !can() && p.ac?.state === 'running') { const g = p.gain ? p.gain.gain.value : 1; run(p, p.el.currentTime - p.off + .02, g); p.via = 'web'; const e = p.el; setTimeout(() => e.pause(), 25); }
    if (p.node) { const g = p.gain.gain, c = p.ac.currentTime; g.cancelScheduledValues(c); g.setValueAtTime(g.value, c); g.linearRampToValueAtTime(to, c + secs); }
    else if (can()) { const a = p.el.volume, s = now(); p.f = setInterval(() => { const k = Math.min(1, (now() - s) / secs); p.el.volume = a + (to - a) * k; if (k === 1) clearInterval(p.f); }, 30); }
    return new Promise(y => setTimeout(y, secs * 1000));
  }
  const fadeOut = (secs = 1.5) => { const p = play; return ramp(0, secs).then(() => { if (play === p) stop(); }); };
  const fadeTo = (level, secs = 1) => ramp(level, secs); // e.g. duck to .25 under the letter, or fadeTo(1) to bring it back
  function stop() { const p = play; play = null; if (!p) return; clearTimeout(p.w); clearInterval(p.f); clearInterval(p.tick); halt(p); if (p.el) { p.el.pause(); p.el.removeAttribute('src'); p.el.load(); if (kit && kit.el === p.el) fresh(); } p.ac?.close().catch(() => {}); p.lock?.release().catch(() => {}); session('auto'); }
  // He leaves the app: hold sound and pictures together. He comes back: carry on from there.
  document.addEventListener('visibilitychange', () => {
    const p = play; if (!p || p.via === 'wait') return; if (document.hidden) { time(); p.held = true; p.el?.pause(); if (p.node) p.ac.suspend().catch(() => {}); return; }
    p.held = false; p.at = p.last; p.t0 = p.seenT = now(); if (p.via === 'el') p.el.play().catch(() => { p.via = p.src = 'silent'; }); if (p.node) p.ac.resume().catch(() => {}); navigator.wakeLock?.request('screen').then(l => { if (play === p) p.lock = l; else l.release(); }, () => {});
  });
  const api = { ACCEPT, SYNTH_CUES, pick, save, load, remove, setBeat, get beat() { return kit?.beat; }, get source() { return kit?.source || 'silent'; }, preload, start, time, fadeOut, fadeTo, stop, get state() { return play ? play.src : 'idle'; }, get via() { return play?.via || null; }, get debug() { return { play, kit }; } };
  return api;
})();

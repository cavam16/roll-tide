// Match-the-clock sync. No timers: the position moves only when Dad says what his TV shows.
// Pure logic, no DOM or network. Runs beside engine.js: M.prepare(E.build(summary)) then use M.* for sync.
(function (root) {
  const MARKS = q => q % 2 ? [600, 300] : [600, 300, 120], CUSHION = 30, ASK_BELOW = .7, AWAY = 2700, UNDO_MS = 3000;
  const sec = s => { const m = /^(\d+):(\d+)$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const mmss = c => Math.floor(c / 60) + ':' + String(c % 60).padStart(2, '0');
  const Q = q => ['', '1st', '2nd', '3rd', '4th'][q];

  // Repairs the feed's order, clocks and scores. Every repair can only make something appear later, never earlier.
  function prepare(g) {
    const ps = g.plays.map((p, k) => ({ ...p, k, c: sec(p.clock) }));
    ps.forEach((p, k) => {
      if (p.q > 4) { p.c = 0; return; }
      // Text often opens with the snap clock, "(7:41) ...". No play ends with more time left than it started with.
      const m = /^\((\d+:\d+)\)/.exec(p.text), snap = m && sec(m[1]);
      if (p.c == null) p.c = snap ?? 0;
      if (snap != null && !(snap === 0 && p.c > 0)) p.c = Math.min(p.c, snap);
    });
    // Order by quarter then clock. Ties keep the feed's order. Overtime has no clock, so it keeps the feed's order too.
    ps.sort((a, b) => a.q - b.q || b.c - a.c || a.k - b.k);
    // A run or pass, caught or not, that used no time has a stuck clock: hold it until the next different clock.
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i], prev = ps[i - 1], base = prev && prev.q === p.q ? prev.c : 900;
      if (p.q <= 4 && p.c >= base && /run|pass/.test(p.kind) && !/no play/i.test(p.text)) {
        let j = i + 1; while (ps[j] && ps[j].q === p.q && ps[j].c >= p.c) j++;
        p.hold = ps[j] && ps[j].q === p.q ? ps[j].c : 0;
      }
    }
    // Everything after a held play waits with it, so the position stays a single number.
    let low = 0, q = 0;
    ps.forEach(p => { if (p.q !== q) { q = p.q; low = 900; } low = p.c = Math.min(low, p.hold ?? p.c); delete p.hold; });
    // A score never goes down. If a later play shows fewer points, the earlier number came from the future.
    // Only a scoring play may move the score. Some feeds stamp a later score on ordinary plays, or list overtime first.
    let sh = 0, sa = 0; ps.forEach(p => { if (p.scoring && p.rawHome >= sh && p.rawAway >= sa) { sh = p.rawHome; sa = p.rawAway; } p.home = sh; p.away = sa; });
    let h = Infinity, a = Infinity;
    for (let i = ps.length - 1; i >= 0; i--) { ps[i].home = h = Math.min(h, ps[i].home); ps[i].away = a = Math.min(a, ps[i].away); }
    const map = new Map(ps.map((p, i) => [p.k, i]));
    const drives = g.drives.map((d, n) => { const own = ps.map((p, i) => p.drive === n ? i : -1).filter(i => i >= 0); return { ...d, first: own[0], last: own[own.length - 1] }; });
    return { ...g, plays: ps, drives, map };
  }

  // The checkpoints: the same times in every quarter of every game, so a button can never hint that something is about to happen.
  // Each one means: "when the TV shows quarter q and clock c or less, plays 0..i are all over". Only plays that ended with MORE time
  // left count, so the clock has moved since: after a touchdown it doesn't move until the extra point is done. The cushion forgives a
  // clock misread by up to half a minute; those last plays simply come with the next tap.
  function stops(g) {
    const P = g.plays, out = [];
    for (let q = 1; q <= 4; q++) {
      const own = P.map((p, i) => p.q === q ? i : -1).filter(i => i >= 0); if (!own.length) continue;
      const end = own[own.length - 1], over = g.final || P.some(p => p.q > q); let last = -1;
      MARKS(q).forEach(c => { const i = own.filter(i => P[i].c > c + CUSHION).pop(); if (i != null && i !== end && i !== last) out.push({ i: last = i, q, c }); });
      if (over) out.push({ i: end, q, c: 0, end: true });
    }
    // Overtime: one checkpoint per possession. If the feed has the possessions tangled, none of them can be trusted, so there is only the end.
    const ot = g.drives.filter(d => d.last != null && P[d.last].q > 4), clean = ot.every((d, k) => !k || d.first > ot[k - 1].last);
    if (clean) ot.forEach(d => { if (g.final || d !== g.drives[g.drives.length - 1]) out.push({ i: d.last, q: P[d.last].q, ot: true }); });
    if (ot.length && g.final && (!clean || out[out.length - 1].i < P.length - 1)) out.push({ i: P.length - 1, q: P[P.length - 1].q, over: true });
    return out;
  }

  const next = (list, pos) => list.find(s => s.i > pos) || null;
  const label = s => !s ? null : s.over ? 'The game\'s over' : s.ot ? 'That possession is over' : s.end ? (s.q === 2 ? 'It\'s halftime' : `The ${Q(s.q)} quarter is over`) : `My TV says ${Q(s.q)}, ${mmss(s.c)}`;

  // "Different time": he picks the quarter and the minutes. Everything before that whole minute is over.
  // A TV showing 15:00 proves nothing about that quarter, so plays stamped 15:00 wait.
  function locate(g, q, m) { let pos = -1; g.plays.forEach((p, i) => { if (p.q < q || p.q === q && p.c >= (m + 1) * 60 && p.c < 900) pos = i; }); return pos; }

  // Has enough time gone by since the last tap for him to have watched this far? If not, ask before showing anything.
  // Ask too when he's been away a long while: the first tap after a break is the one most likely to be a stray.
  // It learns his pace: a man who skips every huddle gets through the same plays about twice as fast.
  // Time he has watched but not yet tapped for carries over within one burst of taps, so catching up is not questioned.
  // s: { pos, at (ms), spare (seconds), pace } where pace is time taken over time expected, 1 = watches everything but the commercials.
  function check(g, s, to, now) {
    let want = 0; for (let i = s.pos + 1; i <= to; i++) want += Math.min(45, Math.max(12, g.plays[i].gap || 35));
    const gone = Math.max(0, now - s.at) / 1000, took = gone + (gone < 20 ? s.spare || 0 : 0), pace = s.pace || .6;
    return { ask: took < want * pace * ASK_BELOW || gone > AWAY, spare: Math.max(0, took - want * Math.max(pace, ASK_BELOW)), pace: want < 60 ? pace : Math.max(.25, Math.min(1, pace * .6 + Math.min(1.2, took / want) * .4)) };
  }
  const pick = c => ({ spare: c.spare, pace: c.pace });
  const start = now => ({ pos: -1, at: now, spare: 0, pace: .6 });
  const move = (g, s, to, now) => to <= s.pos ? s : { ...pick(check(g, s, to, now)), pos: to, id: g.plays[to].id, at: now, from: s.pos };

  // Notes open with the first checkpoint at or past their play. One with no play goes to the first play stamped after it.
  // Stamps that disagree with the plays around them are ignored, and plays with no stamp are passed over: they may be older than the note.
  function noteIndex(g, n) {
    if (n.play) { const i = g.plays.findIndex(p => p.id === n.play); if (i >= 0) return i; }
    const at = n.playAt || n.at, P = g.plays; let last = -1;
    P.forEach((p, i) => { if (p.t && p.t <= at) { const later = P.slice(i + 1).filter(x => x.t).slice(0, 5); if (later.filter(x => x.t < p.t).length < 3) last = i; } });
    // It is about something after the newest play listed when it was sent. That holds even if the phone's clock is wrong.
    let i = Math.max(last, n.after ? P.findIndex(p => p.id === n.after) : -1) + 1; while (i < P.length && !P[i].t) i++;
    return i < P.length ? i : g.final ? P.length - 1 : null;
  }

  const api = { prepare, stops, next, label, locate, start, check, move, noteIndex, mmss, UNDO_MS };
  if (typeof module !== 'undefined') module.exports = api; else root.MatchClock = api;
})(this);

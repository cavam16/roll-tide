// Pure game logic: no DOM, no network. Shared by the app and by test.js.
(function (root) {
  const BREAK = 130, BUFFER = 12, AFTER_BREAK = 40, DEFAULT_GAP = 35;
  const SKIP = /timeout|end (of|period)|two.?minute|coin toss|official/i;
  const secs = s => { const m = /^(\d+):(\d+)$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };

  function kind(p) {
    const t = p.type;
    if (/kickoff/i.test(t)) return 'kickoff';
    if (/penalty/i.test(t)) return 'penalty';
    if (/punt/i.test(t)) return 'punt';
    if (/field goal/i.test(t)) return 'fg';
    if (/rush/i.test(t)) return 'run';
    if (/pass|sack|intercept/i.test(t)) return 'pass';
    if (/\b(rush|run)\b/i.test(p.text)) return 'run';
    if (/\b(pass|sacked)\b/i.test(p.text)) return 'pass';
    return 'other';
  }

  function build(sum) {
    const comp = sum.header.competitions[0], side = {};
    comp.competitors.forEach(c => side[c.homeAway] = { id: String(c.id), abbr: c.team.abbreviation, name: c.team.location || c.team.displayName });
    const d = sum.drives || {}, all = [...(d.previous || [])];
    if (d.current && !all.some(x => x.id === d.current.id)) all.push(d.current);
    const plays = [], drives = [], seen = new Set();
    all.forEach(dr => {
      const idx = drives.length, own = [];
      (dr.plays || []).forEach(p => {
        if (seen.has(p.id)) return;
        seen.add(p.id);
        const type = (p.type && p.type.text) || '';
        if (SKIP.test(type)) return;
        const o = { id: String(p.id), type, text: p.text || type, drive: idx, away: p.awayScore, home: p.homeScore,
          q: p.period ? p.period.number : 1, clock: p.clock ? p.clock.displayValue : '', yards: p.statYardage || 0,
          t: Date.parse(p.wallclock) || null, scoring: !!p.scoringPlay,
          team: p.start && p.start.team ? String(p.start.team.id) : null,
          start: p.start || {}, end: p.end || {} };
        o.kind = kind(o);
        own.push(plays.length); plays.push(o);
      });
      if (own.length) drives.push({ team: String((dr.team && dr.team.id) || ''), result: dr.result || '', first: own[0], last: own[own.length - 1] });
    });
    // The feed sometimes stamps a later score on an ordinary play. Only believe a change on a scoring play or once the next play agrees.
    const over = !!(comp.status && comp.status.type && comp.status.type.completed);
    let hs = 0, as = 0;
    plays.forEach((p, k) => {
      const n = plays[k + 1], sure = p.scoring || (n ? n.home === p.home && n.away === p.away : over);
      if (sure && p.home >= hs && p.away >= as) { hs = p.home; as = p.away; }
      p.rawHome = p.home; p.rawAway = p.away; p.home = hs; p.away = as;
    });
    // The feed's clock sometimes sticks. Treat a stuck run as if it lasted until the
    // next different clock, so "find my place" can only ever land late, never early.
    let i = 0;
    while (i < plays.length) {
      let j = i;
      while (j + 1 < plays.length && plays[j + 1].q === plays[i].q && plays[j + 1].clock === plays[i].clock) j++;
      const own = secs(plays[i].clock), nxt = plays[j + 1], later = nxt && nxt.q === plays[i].q ? secs(nxt.clock) : 0;
      for (let k = i; k <= j; k++) plays[k].safe = j - i >= 2 ? Math.min(own ?? 0, later ?? 0) : own ?? 0;
      i = j + 1;
    }
    let max = 0;
    plays.forEach(p => { p.at = max = Math.max(max, p.t || 0); });
    let known = 0, owed = 0;
    const raw = plays.map((p, k) => {
      if (!k) { known = p.t; return DEFAULT_GAP; }
      if (!p.t) { owed += DEFAULT_GAP; return DEFAULT_GAP; }
      const gap = known ? (p.t - known) / 1000 - owed : DEFAULT_GAP;
      known = p.t; owed = 0; return gap;
    });
    // Kickoffs are often stamped right after the score, before the commercials. Move the break ahead of them.
    for (let k = 1; k < plays.length - 1; k++)
      if (plays[k].kind === 'kickoff' && raw[k] < BREAK && raw[k + 1] >= BREAK) { raw[k] = raw[k + 1]; raw[k + 1] = 45; }
    plays.forEach((p, k) => { p.stop = k > 0 && raw[k] >= BREAK; p.gap = Math.min(BREAK, Math.max(8, raw[k])); });
    const st = comp.status && comp.status.type || {};
    return { id: String(sum.header.id), plays, drives, home: side.home, away: side.away, final: !!st.completed, state: st.state };
  }

  // Seconds to wait before showing play i. after: 'tap' | 'break' | 'auto'
  function wait(g, i, after) {
    const p = g.plays[i];
    if (!p) return null;
    return (after === 'break' ? AFTER_BREAK : p.gap + (after === 'tap' ? BUFFER : 0)) + (p.scoring && p.kind !== 'fg' ? 15 : 0);
  }

  // Last play certain to be over when the TV shows quarter q and minute m.
  function locate(g, q, m) {
    let pos = -1;
    for (let i = 0; i < g.plays.length; i++) {
      const p = g.plays[i];
      if (p.q < q || (p.q === q && p.safe >= (m + 1) * 60)) pos = i; else break;
    }
    return pos;
  }

  // Which play a note belongs to. A note without a chosen play lands on the first play
  // recorded AFTER it was sent: possibly a little late, never early.
  function noteIndex(g, n) {
    if (n.play) { const i = g.plays.findIndex(p => p.id === n.play); if (i >= 0) return i; }
    const at = n.playAt || n.at, i = g.plays.findIndex(p => p.at > at);
    return i >= 0 ? i : g.final ? g.plays.length - 1 : null;
  }

  const DRIVE = ['Touchdown', 'Field goal', 'Punt', 'Turnover or stop'];
  function driveResult(g, i) {
    const r = (g.drives[i].result || '').toUpperCase();
    if (!r) return null;
    return r === 'TD' ? 'Touchdown' : r === 'FG' ? 'Field goal' : r === 'PUNT' ? 'Punt' : 'Turnover or stop';
  }
  const driveDone = (g, i, pos) => pos >= g.drives[i].last && (i < g.drives.length - 1 || g.final);
  // Picks are made before kickoff. truth() says what is settled once play pos has been shown, and null for the rest.
  function truth(g, pos, team) {
    const P = g.plays, mine = p => team === g.home.id ? [p.home, p.away] : [p.away, p.home], o = { score: null, first: null, half: null, drive: null };
    const lead = p => { const [a, b] = mine(p); return a > b ? 'us' : b > a ? 'them' : 'tied'; };
    for (let i = 0; i <= pos && !o.first; i++) if (P[i].home + P[i].away > 0) o.first = lead(P[i]);
    const h = P.findIndex(p => p.q > 2);
    if (h > 0 && pos >= h - 1) o.half = lead(P[h - 1]);
    const d = g.drives.findIndex(x => x.team === team);
    if (d >= 0 && driveDone(g, d, pos)) o.drive = driveResult(g, d);
    if (g.final && pos >= P.length - 1) o.score = mine(P[P.length - 1]);
    return o;
  }
  // 3 points for the winner, 2 for each team's score within a field goal, 2 for each other pick.
  function grade(t, k) {
    const r = { pts: 0, winner: null, first: null, half: null, drive: null };
    if (!k) return r;
    ['first', 'half', 'drive'].forEach(x => { if (t[x]) { r[x] = t[x] === k[x]; if (r[x]) r.pts += 2; } });
    if (t.score) {
      r.winner = Math.sign(t.score[0] - t.score[1]) === Math.sign(k.us - k.them); if (r.winner) r.pts += 3;
      if (Math.abs(t.score[0] - k.us) <= 3) r.pts += 2;
      if (Math.abs(t.score[1] - k.them) <= 3) r.pts += 2;
    }
    return r;
  }

  function totals(g, pos) {
    const o = {};
    [g.home.id, g.away.id].forEach(id => o[id] = { run: 0, pass: 0, plays: 0, big: 0 });
    for (let i = 0; i <= pos; i++) {
      const p = g.plays[i], t = o[g.drives[p.drive].team];
      if (!t || (p.kind !== 'run' && p.kind !== 'pass')) continue;
      t[p.kind] += p.yards; t.plays++; t.big = Math.max(t.big, p.yards);
    }
    return o;
  }

  const tidy = s => s.replace(/^\(\d+:\d+\)\s*/, '').replace(/No Huddle-?\s?/, '').replace(/^Shotgun\s+/, '')
    .replace(/#\d+ /g, '').replace(/\b([A-Z])\.(?=[A-Z])/g, '$1. ')
    .replace(/ yards? gain\b/g, m => m.slice(0, -5)).replace(/\b([A-Z]{2,5})0?(\d{1,2})\b/g, '$1 $2').replace(/, 1ST DOWN/g, '. First down').replace(/\bfor 1 yards\b/g, 'for 1 yard').trim();

  const api = { build, wait, locate, noteIndex, driveResult, driveDone, truth, grade, totals, tidy, DRIVE };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);

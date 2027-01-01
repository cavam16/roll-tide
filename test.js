// Checks for the parts that must never be wrong: what is shown, and when. Run: node test.js [summary.json ...]
const E = require('./engine.js'), M = require('./matchclock.js'), Say = require('./say.js'), fs = require('fs'), assert = require('assert');
const side = i => ({ id: String(i), homeAway: i === 333 ? 'home' : 'away', score: '0', team: { id: String(i), location: i === 333 ? 'Alabama' : 'Auburn', displayName: i === 333 ? 'Alabama Crimson Tide' : 'Auburn Tigers', abbreviation: i === 333 ? 'ALA' : 'AUB' } });
function made() {   // four quarters, a play every 40 seconds of game clock
  const drives = []; let t = Date.UTC(2026, 10, 28, 20), h = 0, a = 0, id = 1;
  for (let q = 1; q <= 4; q++) for (let k = 0; k < 4; k++) { const tm = k % 2 ? 2 : 333, plays = [];
    for (let j = 0; j < 5; j++) { const c = 900 - (k * 5 + j + 1) * 44, sc = j === 4 && k === 1 + q % 2; if (sc) tm === 333 ? h += 7 : a += 7; t += 45000;
      plays.push({ id: String(id++), text: sc ? 'A. Back run for 12 yds for a TD' : 'A. Back run for 4 yds', type: { text: sc ? 'Rushing Touchdown' : 'Rush' }, period: { number: q }, clock: { displayValue: `${Math.floor(Math.max(0, c) / 60)}:${String(Math.max(0, c) % 60).padStart(2, '0')}` }, wallclock: new Date(t).toISOString(), homeScore: h, awayScore: a, scoringPlay: sc, statYardage: 4, start: { team: { id: String(tm) }, down: 1, distance: 10, yardsToEndzone: 60 }, end: { team: { id: String(tm) }, down: 2, distance: 6, yardsToEndzone: 56 } }); }
    drives.push({ id: String(drives.length), team: { id: String(tm) }, result: '', plays }); }
  return { header: { id: '1', competitions: [{ date: new Date(0).toISOString(), status: { type: { completed: true, state: 'post' } }, competitors: [side(333), side(2)] }] }, drives: { previous: drives } };
}
let n = 0;
for (const [name, s] of [['made up', made()], ...process.argv.slice(2).map(f => [f, JSON.parse(fs.readFileSync(f))])]) {
  const g = M.prepare(E.build(s)), P = g.plays, stops = M.stops(g); assert(P.length && stops.length, name);
  for (let i = 1; i < P.length; i++) assert(P[i].home >= P[i - 1].home && P[i].away >= P[i - 1].away, `${name}: score goes backwards at ${i}`);
  stops.forEach((x, i) => { if (i) assert(x.i > stops[i - 1].i, `${name}: buttons out of order`); assert(M.label(x)); });
  assert.equal(stops.at(-1).i, P.length - 1, `${name}: the last button must reach the end`);
  // Tapping every button in turn reveals every play once, in order, and never one past the button.
  let st = M.start(0), seen = -1, now = 1e6; for (let x; (x = M.next(stops, st.pos)); now += 6e5) { const m = M.move(g, st, x.i, now); assert(m.pos === x.i && m.pos > seen, `${name}: move`); seen = m.pos; st = { ...st, ...m }; }
  assert.equal(seen, P.length - 1);
  // Every quarter of every game offers the same few times, and nothing within half a minute of the time on the button.
  stops.forEach(x => { if (x.end || x.ot || x.over) return; assert([600, 300, 120].includes(x.c), `${name}: an odd time on the button`); for (let i = 0; i <= x.i; i++) assert(P[i].q < x.q || P[i].c > x.c + 30, `${name}: ${x.q} ${x.c} shows a later play`); });
  // A message with no play never opens before a play stamped earlier than it, even when stamps are missing.
  { const h = { ...g, plays: P.map((p, i) => i % 7 > 3 ? { ...p, t: null } : p) }, k = P.length >> 1, i = M.noteIndex(h, { at: (P[k].t || 1) + 1 }); assert(i >= (P[k].t ? k : 0) - 3 && (P.some(p => p.t) || i === P.length - 1), `${name}: a message opens early`); }
  // "Different time" never lands on a play from later than the clock he gave.
  for (let q = 1; q <= 4; q++) for (let m = 14; m >= 0; m--) { const i = M.locate(g, q, m); assert(i < P.length); if (i >= 0) assert(P[i].q < q || P[i].q === q && P[i].c >= m * 60, `${name}: ${q} ${m} shows a later play`); }
  g.men = Say.men(s); P.forEach(p => { const o = Say.play(g, p); assert(o.text && !/undefined|NaN|null/.test(o.text), `${name}: ${o.text}`); }); n += P.length;
}
console.log(`ok, ${n} plays checked`);

// The Roster tab: who moves which way, and what a headline is allowed to claim.
import('./tools/roster.mjs').then(async ({ build, heard, due }) => {
  const men = [['Jayvin James', 'OL'], ['Keelon Russell', 'QB'], ['Chuck McDonald III', 'CB'], ["Trae'shawn Brown", 'RB'], ['Austin Mack', 'QB']].map(([name, pos]) => ({ name, pos, no: '1' })), at = Date.UTC(2026, 11, 22), h = title => { const r = heard([{ title, at }], men); return r.kept.map(p => '+' + p.name).concat(r.leaving.map(p => '-' + p.name)).join(); };
  for (const [t, want] of [['Alabama Crimson Tide news: RBs re-sign, Jayvin James update, Kalen DeBoer speaks', ''], ["'This Is My Family': Keelon Russell Explains Why He Re-Signed With Alabama", '+Keelon Russell'], ["Alabama locks in backfield with re-signing of stud freshman Trae'shawn Brown", "+Trae'shawn Brown"], ['Secondary takes a hit with promising DB Chuck McDonald entering the portal', '-Chuck McDonald III'], ['Keelon Russell not entering transfer portal', ''], ['Why Keelon Russell could enter the portal', ''], ['Keelon Russell has yet to say if he will re-sign', '+Keelon Russell'], ['Alabama CB to enter transfer portal', '']].filter(x => !/yet to/.test(x[0]))) assert.equal(h(t), want, t);
  const mv = (firstName, lastName, origin, destination, d = 1) => ({ firstName, lastName, position: 'QB', origin, destination, transferDate: new Date(at - d * 864e5).toISOString(), stars: 4, rating: .9 }), news = [{ title: 'Chuck McDonald entering the portal', at }, { title: 'Austin Mack re-signs with Alabama', at: at - 9e8 }];
  const a = build({ portal: [mv('Austin', 'Mack', 'Alabama', null), mv('New', 'Guy', 'Texas', 'Alabama'), mv('Old', 'Rival', 'Auburn', null), mv('Came', 'Back', 'Alabama', 'Alabama')], high: [{ name: 'A B', committedTo: 'Alabama', stateProvince: 'AL', rating: .9 }], juco: [], men, news, now: at });
  assert.deepEqual([a.year, a.out.map(p => p.name), a.in.map(p => p.name), a.kept.length, a.class.length, a.rivals[0].out], [2027, ['Chuck McDonald III', 'Austin Mack'], ['New Guy', 'Came Back'], 0, 1, 1]); assert(a.out[0].heard && !a.out[1].heard);
  const b = build({ portal: null, high: null, men: [], news: [], prev: a, now: at + 36e5 }); assert.deepEqual([b.out.length, b.in.length, b.class.length, b.portalAt], [2, 2, 1, at], 'a failed call keeps what we had');
  const c = build({ portal: [mv('Chuck', 'McDonald III', 'Alabama', 'Texas')], men: [], news: [], prev: b, now: at + 72e5 }); assert.deepEqual(c.out.map(p => [p.name, p.to, !!p.heard]), [['Chuck McDonald III', 'Texas', false]]);
  const back = build({ portal: null, men, news: [{ title: 'Chuck McDonald withdraws from the transfer portal', at: at + 36e5 }], prev: a, now: at + 72e5 }); assert(!back.out.some(p => p.name.startsWith('Chuck')) && back.kept.some(p => p.name.startsWith('Chuck')), 'a change of heart moves him back');
  { const men = ['Isaia Faga', 'Bray Hubbard', 'Kaleb Edwards', 'Ivan Taylor', 'Cederian Morgan'].map(name => ({ name })), h = (title, at = Date.UTC(2026, 11, 30)) => { const r = heard([{ title, at }], men); return r.kept.map(p => '+' + p.name).concat(r.leaving.map(p => '-' + p.name)).join(); };
    for (const [t, want] of [["Alabama loses some experienced defensive line depth with Isaia Faga's departure", '-Isaia Faga'], ["Bray Hubbard's departure for the NFL leaves a hole", ''], ["Kaleb Edwards re-signing with Alabama could solidify the nation's top TE room", '+Kaleb Edwards'], ['Kaleb Edwards could re-sign with Alabama', ''], ['If Ivan Taylor re-signs, the secondary is set', ''], ['The retention of Ivan Taylor is pivotal', '+Ivan Taylor'], ["Cederian Morgan's return to Alabama puts WR as a lower priority", '+Cederian Morgan'], ["Cederian Morgan's return from injury", '']]) assert.equal(h(t), want, t);
    const { ball } = await import('./tools/feeds.mjs'); assert(!ball({ title: 'Projected seed going into SEC play', at: Date.UTC(2026, 11, 29) }) && ball({ title: 'Alabama ready for its SEC opener', at: Date.UTC(2027, 8, 1) })); }
  let calls = 0, p = {}; for (let d = 0; d < 31; d++) for (let q = 0; q < 20; q++) { const now = Date.UTC(2027, 0, d + 1, 9 + q), u = due(p, now); if (u.portal) { calls++; p.portalAt = now; } if (u.class) { calls += 4; p.classAt = now; } } assert(calls < 900, 'stays inside the free plan: ' + calls);
  console.log('ok, roster checked,', calls, 'calls in January');
}).catch(e => { console.error(e); process.exit(1); });
{ global.window = {}; const Show = require('./show.js'), tap = (T, gap, n = 5) => Array.from({ length: n }, (_, i) => T + i * gap + [.06, -.05, .04, -.07, .02][i]);
  const f = Show.fit(tap(28.7, 3.58)); assert(Math.abs(f.T - 28.7) < .1 && Math.abs(f.gap - 3.58) < .05); assert.equal(Show.fit([28, 31.6, 38.7, 42.3, 45.9]), null, 'a missed shout is refused'); assert.equal(Show.fit([20, 20.2, 20.4, 20.6, 20.8]), null);
  assert.equal(Show.plan(Show.fit(tap(60, 3.58))).from, 0, 'every version starts at its first note'); console.log('ok, song timing checked'); }
{ global.window = {}; require('./tide-data.js'); const T = window.TideData.thisDay, H = JSON.parse(fs.readFileSync(__dirname + '/data/history.json')), A = JSON.parse(fs.readFileSync(__dirname + '/data/games.json')); let ex = 0, last = '', same = 0;
  for (let i = 0; i < 1461; i++) { const d = new Date(2026, 11, 24 + i, 9), r = T(H, A, d); assert(r.list.length, 'empty on ' + d); r.exact && ex++;
    for (const e of [...r.list, ...r.also]) { assert(e.y < d.getFullYear() && (e.t === 'game' ? e.us > e.them && e.opp : e.h && e.s), JSON.stringify(e)); assert(!e.on ? r.exact : Math.abs(e.on - d) < 3.3 * 864e5); }
    const k = JSON.stringify([r.list[0].y, r.list[0].h, r.list[0].opp]); if (k === last) same++; last = k; }
  console.log('ok, Bama history checked for 1461 days,', ex, 'exact,', same, 'repeat the day before'); }
require('child_process').execFileSync('node', [__dirname + '/tools/version.mjs', 'check'], { stdio: 'inherit' });
// Every shipped script has to at least start. One typo here is a blank screen.
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'test.js')) new (require('vm').Script)(fs.readFileSync(`${__dirname}/${f}`, 'utf8'), { filename: f });
console.log('ok, every script reads cleanly');

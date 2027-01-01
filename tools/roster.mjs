// Builds roster.json for the Roster tab: who's leaving, joining and staying, the signing class, rivals, and the best players still available.
// Usage: CFBD_KEY=… node roster.mjs <out.json> [previous.json] [news.json]      Free plan: 1,000 calls a month; this uses about 800 in January and 350 otherwise.
import { readFile, writeFile } from 'node:fs/promises';
const H = 36e5, US = 'Alabama', RIVALS = ['Auburn', 'Tennessee', 'Georgia', 'LSU', 'Texas'];
// The NCAA sets these every fall. Add the next one when it's announced; without it the tab simply skips the countdown.
export const WINDOWS = { 2027: ['2027-01-04', '2027-01-13'] };
export const cycle = now => { const d = new Date(now); return d.getUTCFullYear() + (d.getUTCMonth() >= 7 ? 1 : 0); };
export const key = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+(jr\.?|sr\.?|ii|iii|iv)$/, '').replace(/[^a-z ]/g, '');
const NOT = /\b(won't|not|without|withdr\w*|avoid|instead|if|could|may|might|should)\b/i, STAYING = /\bre-?sign(s|ed|ing)?\b|\bwithdr[ae]w(s|n|ing)?\b.*\bportal\b/i;
// The name has to be the one doing it: "Lee enters the portal", "loses Lee to the portal". Not "Russell reacts to a receiver entering".
const goes = (t, n) => new RegExp(`\\b${n}( (jr|sr|ii|iii|iv))? ((is|has|will|plans|intends|expected|set|to|officially|reportedly|now) )*(enter(s|ing|ed)?|hits?|hitting|head(s|ed|ing)) .*\\bportal\\b|\\b(loses?|losing|lost) (.* )?${n}( (jr|sr|ii|iii|iv))? (to|in) .*\\bportal\\b`).test(t);
// "Faga's departure", but never a player who is off to the NFL.
const exits = (t, n, title) => !/\b(draft|nfl|coach|declares?)\b/i.test(title) && new RegExp(`\\b${n}s (departure|exit|transfer)\\b`).test(t);
// "Re-signs", "Metz's return gives Alabama", "the retention of Taylor", "why Simmons returned for". A maybe counts only after the deed: "re-signing could solidify" is done, "could re-sign" isn't.
const MAYBE = "\\b(wont|not|if|could|may|might|should|until|before|whether|hopes?|wants?)\\b.*";
const stays = (part, t, n) => STAYING.test(part) && !new RegExp(MAYBE + '\\b(re ?sign|withdr)').test(t) || new RegExp(`\\b${n}s return (to|gives) alabama\\b|\\bretention of ${n}\\b|\\b${n} returned for\\b.*\\bseason\\b`).test(t) && !new RegExp(MAYBE + n).test(t);
// A headline counts only when it carries a current player's full name, so a typo or a rumor about someone else never moves a player.
export function heard(news, men) {
  const out = { kept: [], leaving: [] };
  for (const n of news) {
    for (const part of n.title.split(/[,;:|]|\.\s/)) { // name and verb must share a clause: "RBs re-sign, Jayvin James update" says nothing about James
      const t = ' ' + key(part) + ' ', who = men.filter(m => t.includes(' ' + key(m.name) + ' ') || t.includes(' ' + key(m.name) + 's '));
      if (!NOT.test(n.title)) { const off = who.filter(m => goes(t, key(m.name)) || exits(t, key(m.name), n.title)); if (off.length) { off.forEach(m => out.leaving.push({ ...m, at: n.at, url: n.url, source: n.source })); break; } } if (who.length !== 1) continue;
      const list = stays(part, t, key(who[0].name)) ? out.kept : null;
      if (list) { list.push({ ...who[0], at: n.at, url: n.url, source: n.source }); break; }
    }
  }
  return out;
}
// Announced re-signings that no headline on file names. Dates only set the order, and a later portal report still moves a player.
const KNOWN = { 2027: [['Lotzeir Brooks', '12-16'], ['EJ Crowell', '12-17'], ['Alex Asparuhov', '12-21'], ['Abduall Sanders Jr.', '12-29'], ['Mal Waldrep Jr.', '12-30'], ["Carmelo O'Neal", '12-31']] };
const known = (year, men) => (KNOWN[year] || []).flatMap(([n, d]) => { const m = men.find(m => key(m.name) === key(n)), at = Date.parse(`${year - 1}-${d}T12:00Z`); return m ? [{ ...m, at }] : []; });
const once = l => { const s = new Set(); return l.filter(x => !s.has(key(x.name)) && s.add(key(x.name))); };
export function build({ portal, high, juco, next, men = [], news = [], schools = {}, prev = {}, now = Date.now() }) {
  const year = cycle(now), old = prev.year === year ? prev : {}, faces = new Map([...(old.out || []), ...(old.kept || []), ...men].filter(m => m.pic || m.no).map(m => [key(m.name), m]));
  const move = p => { const name = `${p.firstName} ${p.lastName}`, f = faces.get(key(name)); return { name, pos: p.position || '', stars: p.stars || 0, rate: p.rating || 0, at: Date.parse(p.transferDate) || now, from: p.origin, fromId: schools[p.origin], to: p.destination || '', toId: schools[p.destination], ...(f && (p.origin === US || p.destination === US) ? { no: f.no, pic: f.pic, size: f.size } : {}) }; };
  const said = heard(news, men); said.kept.push(...known(year, men)); const P = portal ? portal.map(move) : null;
  const byTime = l => l.sort((a, b) => b.at - a.at), o = { at: now, year, window: WINDOWS[year] || null };
  if (P) {
    o.in = byTime(P.filter(p => p.to === US)); o.out = byTime(P.filter(p => p.from === US && p.to !== US));
    o.rivals = RIVALS.map(t => ({ team: t, id: schools[t], out: P.filter(p => p.from === t && p.to !== t).length, in: P.filter(p => p.to === t && p.from !== t).length }));
    o.best = P.filter(p => !p.to && p.rate).sort((a, b) => b.rate - a.rate || b.at - a.at).slice(0, 10); o.total = P.length; o.portalAt = now;
  } else { o.in = old.in || []; o.out = (old.out || []).filter(p => !p.heard); for (const k of ['rivals', 'best', 'total', 'portalAt']) o[k] = old[k]; }
  // Newspapers beat the database by hours or a day; show those players too, marked as reported.
  const gone = new Set([...o.out, ...o.in].map(p => key(p.name)));
  o.out = byTime([...o.out, ...once([...said.leaving, ...(old.out || []).filter(p => p.heard)]).filter(p => !gone.has(key(p.name))).map(p => ({ ...p, from: US, fromId: 333, to: '', heard: true }))]);
  // A later "re-signs" or "withdraws" headline undoes an earlier departure, unless he has already picked another school.
  const back = new Map(byTime([...said.kept, ...(old.kept || [])]).reverse().map(p => [key(p.name), p.at])); o.out = o.out.filter(p => p.to || !(back.get(key(p.name)) > p.at));
  const left = new Set(o.out.map(p => key(p.name)));
  o.kept = byTime(once([...said.kept, ...(old.kept || [])]).filter(p => !left.has(key(p.name))));
  const rec = r => ({ name: r.name, pos: r.position, stars: r.stars || 0, rate: r.rating || 0, rank: r.ranking, town: [r.city, r.stateProvince].filter(Boolean).join(', '), home: r.stateProvince === 'AL', school: r.school || '', tall: r.height, lbs: r.weight, ...(r.recruitType === 'JUCO' ? { juco: true } : {}), ...(faces.get(key(r.name))?.pic ? { pic: faces.get(key(r.name)).pic } : {}) });
  const cls = (a, b, was) => a ? [...a, ...(b || [])].filter(r => r.committedTo === US).map(rec).sort((x, y) => y.rate - x.rate) : was || [];
  o.class = cls(high, juco, old.class); o.next = cls(next, null, old.next); o.classAt = high ? now : old.classAt; return o;
}
// The portal is read hourly while it matters and twice a day the rest of the year.
export const due = (prev, now) => { const m = new Date(now).getUTCMonth(), busy = m === 11 || m === 0; return { portal: !(now - prev.portalAt < (busy ? .8 : 11) * H), class: !(now - prev.classAt < 11 * H) }; };
async function espn() {
  const j = await (await fetch('https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams/333/roster', { signal: AbortSignal.timeout(20000) })).json();
  return (j.athletes || []).flatMap(g => g.items || []).map(a => ({ name: a.displayName, pos: a.position?.abbreviation || '', no: a.jersey || '', pic: a.headshot?.href || '', size: [a.displayHeight, a.displayWeight].filter(Boolean).join(', ') }));
}
// ESPN has the photos but not everyone. The database's own roster fills in the rest.
export const squad = (men, more) => { const have = new Set(men.map(m => key(m.name))); return [...men, ...(more || []).map(a => ({ name: `${a.firstName} ${a.lastName}`, pos: a.position || '', no: a.jersey ? String(a.jersey) : '' })).filter(m => !have.has(key(m.name)))]; };
if (process.argv[1]?.endsWith('roster.mjs')) {
  const [, , file, prevFile, newsFile] = process.argv, read = (f, d) => readFile(f, 'utf8').then(JSON.parse).catch(() => d), now = Date.now(), failed = [];
  const prev = prevFile ? await read(prevFile, {}) : {}, news = newsFile ? (await read(newsFile, {})).news || [] : [], schools = await read(new URL('../data/schools.json', import.meta.url), {}), y = cycle(now);
  const d = prev.year === y ? due(prev, now) : { portal: true, class: true };
  const cfbd = async (n, p) => { try { const r = await fetch('https://api.collegefootballdata.com' + p, { headers: { authorization: `Bearer ${process.env.CFBD_KEY}` }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(r.status); return await r.json(); } catch (e) { failed.push(`${n} ${e.message}`); return null; } };
  const [portal, high, juco, next, espnMen, more] = await Promise.all([d.portal ? cfbd('portal', `/player/portal?year=${y}`) : null, ...(d.class ? [cfbd('class', `/recruiting/players?year=${y}&team=${US}`), cfbd('juco', `/recruiting/players?year=${y}&team=${US}&classification=JUCO`), cfbd('next', `/recruiting/players?year=${y + 1}&team=${US}`)] : [null, null, null]), espn().catch(e => { failed.push('espn ' + e.message); return []; }), d.class || !prev.squad ? cfbd('roster', `/roster?team=${US}&year=${y - 1}`) : null]), rest = more?.length ? squad([], more) : prev.squad || [], men = [...espnMen, ...rest.filter(m => !espnMen.some(e => key(e.name) === key(m.name)))];
  const o = build({ portal: portal?.length ? portal : null, high: high && juco ? high : null, juco, next, men, news, schools, prev, now }); o.squad = rest; await writeFile(file, JSON.stringify(o));
  console.log(`out ${o.out.length}, in ${o.in.length}, staying ${o.kept.length}, class ${o.class.length}, next ${o.next.length}`, failed.length ? 'FAILED: ' + failed.join(', ') : '');
}

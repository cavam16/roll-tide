// Data layer for the one-stop-shop features. No keys, no build step. Every ESPN call here was CORS-checked.
// Spoiler rule: pass allow=false (app's locked()) and nothing that could reveal a college result is even fetched.
(() => {
const S = 'https://site.api.espn.com/apis/site/v2/sports/football/', CFB = S + 'college-football', NFL = S + 'nfl', BAMA = '333';
const cache = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('td.' + k)); localStorage.setItem('td.' + k, JSON.stringify(v)); } catch { return null; } };
async function get(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error('feed ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
async function kept(k, ms, fn) { const c = cache(k); if (c && Date.now() - c.at < ms) return c.v; try { const v = await fn(); cache(k, { at: Date.now(), v }); return v; } catch (e) { if (c) return c.v; throw e; } }   // stale beats blank
async function pool(list, n, fn) { const out = [], q = [...list.entries()]; await Promise.all(Array.from({ length: n }, async () => { let x; while (x = q.shift()) { try { out[x[0]] = await fn(x[1]); } catch { out[x[0]] = null; } } })); return out; }
const https = u => (u || '').replace(/^http:/, 'https:');
const DAY = 864e5, need = allow => { if (!allow) throw new Error('locked'); };

/* 1. Tide in the NFL. NFL results are not Alabama spoilers, so this needs no lock. */
// The list ships with the app; a full refresh is 32 calls, so it only runs when asked and at most once a week.
const tideRoster = async fresh => { const had = async () => cache('nflRoster')?.v || (await fetch('data/tide-in-nfl.json')).json(); return fresh ? kept('nflRoster', 7 * DAY, nflMen).catch(had) : had(); };
// ESPN turns the page to next week days before it's played. Until one of our men has kicked off, stay on the week before.
const began = (sb, on) => sb.events.some(e => e.status.type.state !== 'pre' && e.competitions[0].competitors.some(c => on[c.team.id]));
async function lastWeek(sb) {
  const n = sb.week?.number, t = sb.season?.type; if (!n || !(t === 2 && n > 1 || t === 3)) return sb;
  return get(`${NFL}/scoreboard?seasontype=${n > 1 ? t : 2}&week=${n > 1 ? n - 1 : 18}`).then(x => x.events?.length ? x : sb).catch(() => sb);
}
const nflMen = async () => {
  const teams = (await get(NFL + '/teams')).sports[0].leagues[0].teams.map(t => t.team.id), out = [];
  const rs = await pool(teams, 6, id => get(`${NFL}/teams/${id}/roster`));
  if (rs.filter(Boolean).length < teams.length) throw new Error('partial');
  rs.forEach(r => r.athletes.forEach(g => g.items.forEach(a => String(a.college?.id) === BAMA && out.push({ id: String(a.id), name: a.displayName, pos: a.position.abbreviation, no: a.jersey || '', team: r.team.abbreviation, teamId: String(r.team.id), teamName: r.team.name, photo: a.headshot?.href || '', group: g.position, injury: a.injuries?.[0]?.status || '' }))));
  return out;
};
const LINE = {   // box score group -> plain words + a rough "how big a day" score
  passing: (s, n) => [`${s['C/ATT']}, ${s.YDS} yards, ${n(s.TD)} TD${n(s.INT) ? `, ${s.INT} INT` : ''}`, n(s.YDS) / 25 + 4 * n(s.TD) - 2 * n(s.INT)],
  rushing: (s, n) => [`${s.CAR} ${s.CAR === '1' ? 'carry' : 'carries'}, ${s.YDS} yards${n(s.TD) ? `, ${s.TD} TD` : ''}`, n(s.YDS) / 10 + 6 * n(s.TD)],
  receiving: (s, n) => [`${s.REC} ${s.REC === '1' ? 'catch' : 'catches'}, ${s.YDS} yards${n(s.TD) ? `, ${s.TD} TD` : ''}`, n(s.YDS) / 10 + 6 * n(s.TD)],
  defensive: (s, n) => [`${s.TOT} tackles${n(s.SACKS) ? `, ${s.SACKS} sacks` : ''}${n(s.TD) ? `, ${s.TD} TD` : ''}`, n(s.TOT) + 4 * n(s.SACKS) + 6 * n(s.TD)],
  interceptions: (s, n) => n(s.INT) ? [`${s.INT} interception${n(s.INT) > 1 ? 's' : ''}`, 6 * n(s.INT)] : null,
  kicking: (s, n) => [`${s.FG} field goals, ${s.PTS} points`, n(s.PTS)],
  punting: (s, n) => [`${s.NO} punts, ${s.AVG} average`, 1] };
async function tideSunday(fresh) {
  let [men, sb] = await Promise.all([tideRoster(fresh), get(NFL + '/scoreboard')]);
  const on = {}; men.forEach(m => (on[m.teamId] ||= []).push(m)); if (!began(sb, on)) sb = await lastWeek(sb);
  const week = sb.week?.number, type = sb.season?.type ?? sb.leagues?.[0]?.season?.type?.type, label = type === 3 ? ['', 'wild card weekend', 'the divisional round', 'championship Sunday', 'the Pro Bowl', 'the Super Bowl'][week] || 'the playoffs' : type === 1 ? 'the preseason' : 'week ' + week;
  // ESPN leaves the last game up all summer; after ten days it is old news.
  const games = sb.events.filter(e => e.status.type.state !== 'pre' && Date.now() - Date.parse(e.date) < 10 * DAY && e.competitions[0].competitors.some(c => on[c.team.id]));
  const lines = {};
  await pool(games, 4, async e => {
    const k = 'nflbox.' + e.id, done = e.status.type.completed; let v = done && cache(k);
    if (!v) { v = {}; const b = (await get(`${NFL}/summary?event=${e.id}`)).boxscore.players || [];
      b.forEach(t => t.statistics.forEach(g => LINE[g.name] && g.athletes.forEach(a => { if (!men.some(m => m.id === String(a.athlete.id))) return; const r = LINE[g.name](Object.fromEntries(g.labels.map((l, i) => [l, a.stats[i]])), x => parseFloat(x) || 0); if (r) { const o = v[a.athlete.id] ||= { t: [], s: 0 }; o.t.push(r[0]); o.s += r[1]; } })));
      if (done) cache(k, v); }
    const c = e.competitions[0].competitors, tag = x => { const m = c.find(y => y.team.id === x), o = c.find(y => y !== m), w = +m.score - +o.score; return `${done ? (w > 0 ? 'Won' : w < 0 ? 'Lost' : 'Tied') : 'Now'} ${m.score}–${o.score} ${m.homeAway === 'home' ? 'vs.' : 'at'} ${o.team.shortDisplayName || o.team.name}`; };
    Object.entries(v).forEach(([id, o]) => { const m = men.find(m => m.id === id); if (m && c.some(y => y.team.id === m.teamId)) lines[id] = { ...m, line: o.t.join('; '), score: o.s, game: tag(m.teamId) }; });
  });
  return { week, label, count: men.length, stars: Object.values(lines).sort((a, b) => b.score - a.score), men };
}

/* 2. Next season: static file until ESPN publishes it, then ESPN (TV + time) takes over by itself. */
async function nextSeason(y, staticGames) {
  let ev = []; try { ev = (await get(`${CFB}/teams/${BAMA}/schedule?season=${y}&seasontype=2`)).events; } catch {}
  if (!ev.length) return staticGames.map(g => ({ ...g, tbd: true, tv: '' }));
  return ev.map(e => { const c = e.competitions[0], me = c.competitors.find(x => String(x.team.id) === BAMA), op = c.competitors.find(x => x !== me); return { id: e.id, date: e.date, opp: op.team.location, espnId: op.team.id, ha: me.homeAway, city: c.venue?.address?.city || '', tbd: e.timeValid === false, tv: c.broadcasts?.[0]?.media?.shortName || '' }; });
}
function ics(games) {   // a Blob download; iPadOS Safari should offer "Add to Calendar". TEST ON THE IPAD.
  const z = s => s.replace(/[\\;,]/g, '\\$&'), d = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), stamp = d(Date.now());
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tide//EN', ...games.flatMap(g => { const a = String(g.date).slice(0, 10), nx = new Date(Date.parse(a) + DAY).toISOString().slice(0, 10), p = x => x.replace(/-/g, '');
    return ['BEGIN:VEVENT', `UID:tide-${a}@tide`, 'DTSTAMP:' + stamp, ...(g.tbd ? [`DTSTART;VALUE=DATE:${p(a)}`, `DTEND;VALUE=DATE:${p(nx)}`] : [`DTSTART:${d(g.date)}`, `DTEND:${d(Date.parse(g.date) + 126e5)}`]), 'SUMMARY:' + z(`Alabama ${g.ha === 'away' ? 'at' : 'vs.'} ${g.opp}${g.tv ? ' (' + g.tv + ')' : ''}`), 'LOCATION:' + z(g.city), 'END:VEVENT']; }), 'END:VCALENDAR', ''].join('\r\n');
}

/* 3. This day in Alabama history (games file is local; pass today's season out if it could spoil). */
// The SEC, plus the teams worth remembering a win over.
const BIG = new Set('2 8 57 61 96 99 142 145 201 238 245 251 344 2579 2633 26 52 59 77 84 87 120 127 130 152 194 213 228 259 264 275 2132 2390 30 97 38 2641'.split(' '));
// Today in Bama history. hist is data/history.json by month and day (old games, birthdays, big moments); games adds wins since 1999.
// A day with nothing of its own borrows from three days either side, and says so.
function thisDay(hist, games, now = new Date()) {
  const y = now.getFullYear(), key = d => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, by = {};
  for (const g of games) if (g.us > g.them && y - +g.d.slice(0, 4) >= 2) (by[g.d.slice(5)] ||= []).push({ y: +g.d.slice(0, 4), t: 'game', opp: g.opp, us: g.us, them: g.them, note: g.note, r: /national champ/i.test(g.note) ? 109 : /playoff|semifinal/i.test(g.note) ? 97 : g.note ? 86 : 22 + (BIG.has(g.oid) ? 24 : 0) + Math.min(g.us - g.them, 40) / 4 });
  const on = k => [...(hist[k] || []).filter(e => e.y < y), ...(by[k] || [])].sort((a, b) => b.r - a.r || b.y - a.y), today = on(key(now));
  const near = []; for (const i of [-1, 1, -2, 2, -3, 3]) { const d = new Date(y, now.getMonth(), now.getDate() + i, 12); on(key(d)).forEach((e, j) => near.push({ ...e, on: d, next: !j && Math.abs(i) === 1 })); }
  if (today.length) return { exact: true, list: today.slice(0, 4), also: near.sort((a, b) => b.r - a.r).slice(0, Math.max(0, 4 - today.length)) };
  if (!near.length) return { list: [] };
  // Take turns between the three biggest, leaving out whatever heads the card the day before or after.
  near.sort((a, b) => b.r - a.r); const n = Math.floor(Date.UTC(y, now.getMonth(), now.getDate()) / DAY), free = near.filter(e => !e.next), pick = (free.length ? free : near).slice(0, 3), lead = pick[n % pick.length];
  return { exact: false, list: [lead], also: near.filter(e => e !== lead).slice(0, 3) };
}

/* 4. Highlights that play inside the app (<video playsinline controls poster src>). */
const clips = (id, allow) => (need(allow), kept('clips.' + id, DAY, async () => ((await get(`${CFB}/summary?event=${id}`)).videos || []).map(v => ({ id: v.id, title: v.headline, secs: v.duration, poster: https(v.thumbnail), src: https(v.links?.source?.href || v.links?.source?.mezzanine?.href), web: v.links?.web?.href || '' })).filter(v => /\.mp4/.test(v.src)).sort((a, b) => /full highlights/i.test(b.title) - /full highlights/i.test(a.title))));

/* 5. Full written recap for a finished game: read it inside the app. Tags stripped, text only. */
const recap = (id, allow) => (need(allow), kept('recap.' + id, 30 * DAY, async () => { const a = (await get(`${CFB}/summary?event=${id}`)).article || {}; const d = new DOMParser().parseFromString((a.story || '').replace(/<\/p>/g, '\n\n'), 'text/html'); return { title: a.headline || '', img: https(a.images?.[0]?.url), paras: d.body.textContent.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean) }; }));

/* 6. SEC table, polls, playoff bracket. */
async function sec(allow) { need(allow); return (await get('https://site.api.espn.com/apis/v2/sports/football/college-football/standings?group=8')).standings.entries.map(e => { const f = t => e.stats.find(s => s.type === t)?.displayValue || ''; return { id: e.team.id, team: e.team.location, logo: e.team.logos?.[0]?.href, all: f('total'), conf: f('vsconf'), streak: f('streak'), seed: +f('playoffseed') || 99 }; }).sort((a, b) => a.seed - b.seed); }
async function polls(allow) { need(allow); return (await get(CFB + '/rankings')).rankings.filter(r => ['cfp', 'ap'].includes(r.type)).map(r => ({ name: r.shortName, week: r.occurrence.displayValue, ranks: r.ranks.map(x => ({ n: x.current, was: x.previous, team: x.team.nickname, id: x.team.id, logo: x.team.logo, rec: x.recordSummary })) })); }
async function bracket(year, allow) { need(allow); return (await get(`${CFB}/scoreboard?seasontype=3&week=999&dates=${year}&limit=100`)).events.map(e => { const c = e.competitions[0], h = c.notes?.[0]?.headline || ''; return { id: e.id, date: e.date, tv: c.broadcast, round: /First Round/.test(h) ? 1 : /Quarter/.test(h) ? 2 : /Semi/.test(h) ? 3 : 4, name: h.replace(/^College Football Playoff /, ''), state: e.status.type.state, teams: c.competitors.map(t => ({ id: t.team.id, name: (t.team.location || 'TBD').trim(), logo: t.team.logo, seed: t.curatedRank?.current < 26 ? t.curatedRank.current : '', score: e.status.type.state === 'pre' ? '' : t.score, won: !!t.winner })) }; }).sort((a, b) => a.round - b.round || Date.parse(a.date) - Date.parse(b.date)); }

/* 7. Roster with faces. "injuries" exists but was empty for all 100 players, so do not show an injury list. */
const roster = (id = BAMA) => kept('roster.' + id, DAY, async () => (await get(`${CFB}/teams/${id}/roster`)).athletes.flatMap(g => g.items.map(a => ({ id: a.id, name: a.displayName, no: a.jersey || '', pos: a.position.abbreviation, posName: (a.position.displayName || '').toLowerCase(), side: g.position, year: a.experience?.displayValue || '', size: [a.displayHeight, a.displayWeight].filter(Boolean).join(', '), from: a.birthPlace?.displayText || [a.birthPlace?.city, a.birthPlace?.state].filter(Boolean).join(', '), photo: a.headshot?.href || '' }))));

/* 8. Scouting the opponent: only call once Dad has nothing left to watch. */
async function scout(id, year, allow) { need(allow);
  const [s, r] = await Promise.all([get(`${CFB}/teams/${id}/statistics?season=${year}`), get(`https://site.api.espn.com/apis/site/v3/sports/football/college-football/leaders?team=${id}&season=${year}`).catch(() => null)]);
  const f = (c, n) => s.results.stats.categories.find(x => x.name === c)?.stats.find(x => x.name === n)?.displayValue || '';
  return { team: s.team.displayName, logo: s.team.logo, record: s.team.recordSummary, ppg: f('scoring', 'totalPointsPerGame'), pass: f('passing', 'netPassingYardsPerGame'), rush: f('rushing', 'rushingYardsPerGame'), men: (r?.leaders?.categories || []).slice(0, 3).map(c => ({ what: c.displayName, name: c.leaders[0]?.athlete.displayName, line: c.leaders[0]?.displayValue, photo: c.leaders[0]?.athlete.headshot?.href })) }; }

/* 9. TV channel + kickoff weather for one game; ESPN attaches weather about 10 days out. Returns no score fields. */
async function kickoff(date, id) { const d = new Date(date).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, ''), e = (await get(`${CFB}/scoreboard?dates=${d}&groups=80&limit=200`)).events.find(x => x.id === String(id)); if (!e) return null; const w = e.weather, c = e.competitions[0]; return { tv: c.broadcast || '', indoor: !!c.venue?.indoor, temp: w?.temperature ?? null, sky: w ? (/^\d+$/.test(w.displayValue) ? w.conditionId : w.displayValue) : '' }; }

window.TideData = { tideRoster, tideSunday, nextSeason, ics, thisDay, clips, recap, sec, polls, bracket, roster, scout, kickoff };
})();

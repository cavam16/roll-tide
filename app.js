(() => {
const E = window.Engine, M = window.MatchClock, Say = window.Say, News = window.News, Deep = window.Deep, API = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football', BAMA = '333';
const app = document.getElementById('app'), dlg = document.getElementById('dlg'), over = document.getElementById('over');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('wr.' + k)) ?? d; } catch { return d; } };
let trying = false; // Mike is trying Dad's version on his own phone: nothing is kept or sent
const save = (k, v) => { if (trying) return; try { localStorage.setItem('wr.' + k, JSON.stringify(v)); } catch {} };
const uid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, DB = (window.CONFIG.databaseURL || '').trim().replace(/\/+$/, ''), SAVED = window.CONFIG.saved;
const DAY = 864e5, https = u => String(u || '').replace(/^http:/, 'https:');
// The clock runs until the whole answer is in: a download can stall halfway and would otherwise hang for good.
async function net(u, o = {}, ms = 12000) {
  const c = new AbortController(); let t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(u, { ...o, signal: c.signal }); clearTimeout(t); t = setTimeout(() => c.abort(), 25000); const b = await r.arrayBuffer(); return new Response(b.byteLength ? b : null, { status: r.status, headers: r.headers }); } finally { clearTimeout(t); }
}
const json = async u => { const r = await net(u); if (!r.ok) throw new Error('feed ' + r.status); return r.json(); };
// The preview reads saved answers; the real app asks ESPN.
const saved = {}, TD = name => async (...a) => { if (!SAVED) return window.TideData[name](...a); const u = SAVED[+(name === 'roster')]; return (await (saved[u] ||= json(u)))[name]; };
const local = {}, file = n => local[n] ||= json(`data/${n}.json`).catch(e => { delete local[n]; throw e; });

let cfg = load('cfg', null), games = load('games', {}), tab = 'today', view = null, sched = load('sched', null), schedAt = 0, gen = 0;
const G = id => games[id] || (games[id] = {}), saveGames = () => save('games', games), isDad = () => cfg.role === 'later';

/* ---------- dates ---------- */
const bare = d => /^\d{4}-\d\d-\d\d$/.test(d), noon = d => new Date(bare(d) ? d + 'T12:00' : d);
// A game with no kickoff time yet carries a placeholder, which can land on the wrong day outside Eastern time.
const when = g => g.tbd && !bare(g.date) ? new Date(new Date(g.date).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T12:00') : noon(g.date);
const day = (g, o = { weekday: 'long', month: 'long', day: 'numeric' }) => when(g).toLocaleDateString('en-US', o), time = g => new Date(g.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const mid = d => new Date(d).setHours(0, 0, 0, 0), until = g => Math.round((mid(when(g)) - mid(Date.now())) / DAY);
const dayNum = () => { const n = new Date(); return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAY); }, FIRST = Date.UTC(2026, 11, 23) / DAY, puzzleNo = () => Math.max(1, dayNum() - FIRST + 1);

/* ---------- photos: encrypted in the repository, opened with the family code ---------- */
const photos = {}, shown = {}; let photoKey = null;
async function openPhoto(id, key) { const b = await (await net(`photos/${id}.bin`, {}, 30000)).arrayBuffer(); return URL.createObjectURL(new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12))], { type: 'image/jpeg' })); }
// Working the key out takes a while on purpose, so each device does it once and keeps the result. The browser won't let anything read the kept key back out.
const keys = async (mode, f) => { const db = await new Promise((y, n) => { const o = indexedDB.open('wr-key', 1); o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onsuccess = () => y(o.result); o.onerror = o.onblocked = () => n(0); }); try { return await new Promise((y, n) => { const r = f(db.transaction('k', mode).objectStore('k')); r.onsuccess = () => y(r.result); r.onerror = () => n(0); }); } finally { db.close(); } };
async function keyFor(code) {
  const k = await json('photos/key.json'), id = `${k.salt} ${code}`, brief = p => Promise.race([p, new Promise(r => setTimeout(r, 400))]).catch(() => null), old = await brief(keys('readonly', s => s.get(id))); if (old) return old;
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(k.salt), c => c.charCodeAt(0)), iterations: k.iterations }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  keyKeep = () => { keyKeep = null; keys('readwrite', s => s.put(key, id)).catch(() => {}); }; return key;
}
let keyKeep = null; // set until the key has opened a photo, so a mistyped code is never kept
const photo = id => photos[id] ||= (async () => window.CONFIG.plainPhotos ? `photos/${id}.jpg` : openPhoto(id, await (photoKey ||= keyFor(cfg.code))))().then(u => { keyKeep?.(); return shown[id] = u; }).catch(e => { delete photos[id]; photoKey = null; throw e; });
const pic = (id, pos) => `<img data-p="${id}" ${shown[id] ? `data-ok="1" src="${shown[id]}"` : ''} alt="" style="object-position:${pos}">`; // one that's already open is there on the first frame
new MutationObserver(() => document.querySelectorAll('img[data-p]:not([data-ok])').forEach(async i => { i.dataset.ok = 1; try { i.src = await photo(i.dataset.p); } catch { i.parentNode?.classList.add('nopic'); i.remove(); } })).observe(document.body, { childList: true, subtree: true });

/* ---------- shared between the two devices ---------- */
const room = load('room', {}); let outbox = load('outbox', []), flushing = null, wrote = 0;
const base = gid => `${DB}/family/${encodeURIComponent(cfg.code)}/games/${gid}`, shared = gid => room[gid] || (room[gid] = {});
function setIn(o, path, v) { const k = path.split('/'); k.slice(0, -1).forEach(x => o = o[x] || (o[x] = {})); if (v === null) delete o[k.at(-1)]; else o[k.at(-1)] = v; }
function put(gid, path, v) {
  wrote++; setIn(shared(gid), path, v); save('room', room); if (trying) return; // with no database yet it queues here, and goes out once there is one
  outbox = outbox.filter(x => !(x.gid === gid && x.path === path)); outbox.push({ gid, path, v }); save('outbox', outbox); flush();
}
// Refused (401, 403, 404) means the database isn't set up right yet, so messages wait here instead of being lost.
const flush = () => flushing ||= (async () => {
  if (!DB || !cfg || trying) return; const had = outbox.length; try { while (outbox.length) { const x = outbox[0], r = await net(`${base(x.gid)}/${x.path}.json`, { method: 'PUT', body: JSON.stringify(x.v) }); if (!r.ok && ![400, 413].includes(r.status)) throw 0; outbox = outbox.filter(y => y !== x); save('outbox', outbox); } } catch {}
  return had;
})().finally(() => flushing = null).then(had => { if (had) sentLine(); });
async function pull(gid) {
  if (!DB) return; await flush(); const w = wrote;
  try { const r = await net(base(gid) + '.json', {}, 8000); if (!r.ok) return; const got = (await r.json()) || {}; if (w !== wrote) return; room[gid] = got; /* he wrote something meanwhile: this copy is already old */ outbox.filter(x => x.gid === gid).forEach(x => setIn(room[gid], x.path, x.v)); save('room', room); } catch {}
}
const notes = gid => Object.entries(shared(gid).notes || {}).map(([id, n]) => ({ ...n, id })).filter(n => n.from === 'live' || n.from === 'later').sort((a, b) => a.at - b.at);
// Takes back what this device put in a game while it was being tried out. The other one's messages stay.
async function forget(gid) {
  await pull(gid); const r = shared(gid), me = cfg.role, drop = p => put(gid, p, null);
  if (gid === 'deep') return Object.keys(r).forEach(n => r[n]?.[me] && drop(`${n}/${me}`));
  if (r.picks?.[me]) drop('picks/' + me); if (r.progress) drop('progress'); Object.entries(r.notes || {}).forEach(([id, n]) => n.from === me ? drop('notes/' + id) : n.reply && drop(`notes/${id}/reply`));
}
async function dbCheck() {
  const e = document.getElementById('dbsay'); if (!e || !DB || !cfg) return; let t = 'Can\'t reach the shared database. Check the Wi-Fi, then the address in config.js.';
  try { const r = await net(`${base('deep')}.json`, {}, 8000); t = r.ok ? 'The shared database is connected.' : r.status === 401 || r.status === 403 ? 'The shared database is refusing this app. Paste in the rules from the README and publish them.' : 'That database address isn\'t right. Check it in config.js.'; if (r.ok) flush(); } catch {}
  if (e.isConnected) e.textContent = t;
}
// Before December 25 the queue only filled once a database was connected. Pick up anything this device wrote until then, once.
function gather() {
  if (!cfg || load('gathered', false)) return; const me = cfg.role, add = (gid, path, v) => outbox.some(x => x.gid === gid && x.path === path) || outbox.push({ gid, path, v });
  for (const [gid, r] of Object.entries(room)) {
    if (gid === 'deep') { Object.keys(r).forEach(n => r[n]?.[me] && add(gid, `${n}/${me}`, r[n][me])); continue; }
    if (gid === 'home') { if (me === 'live' && r.note) add(gid, 'note', r.note); continue; }
    if (r.picks?.[me]) add(gid, 'picks/' + me, r.picks[me]); if (me === 'later' && r.progress) add(gid, 'progress', r.progress); Object.entries(r.notes || {}).forEach(([id, n]) => n?.from === me && add(gid, 'notes/' + id, n));
  }
  save('outbox', outbox); save('gathered', true);
}
const pending = (gid, id) => DB && outbox.some(x => x.gid === gid && x.path.startsWith(`notes/${id}`));

/* ---------- schedule ---------- */
const get = u => json(API + u);
const gameName = t => String(t || '').replace(/^(NCAA|College) .*? - |\s+(Presented|Pres\.?) (by|By) .*$/g, '').replace(/\b(Union Home Mortgage|Chick-fil-A|Allstate|Goodyear|Capital One|Vrbo|Cheez-It|ReliaQuest|TaxSlayer|Prudential) (?=.*Bowl)/, '');
function readEvent(e) {
  const c = e.competitions[0], me = c.competitors.find(x => String(x.team.id) === BAMA), op = c.competitors.find(x => x !== me), s = c.status.type, num = x => x.score == null ? null : +(x.score.value ?? x.score), note = c.notes?.[0]?.headline || '';
  return { id: String(e.id), date: e.date, tbd: e.timeValid === false, home: me.homeAway === 'home', neutral: !!c.neutralSite, opp: op.team.location || op.team.displayName, abbr: op.team.abbreviation, oid: String(op.team.id), name: gameName(note),
    off: /POSTPONED|CANCEL/i.test(s.name || ''), done: !!s.completed && !/POSTPONED|CANCEL/i.test(s.name || ''), live: s.state === 'in', us: num(me), them: num(op), tv: c.broadcasts?.[0]?.media?.shortName || '' };
}
let asking = null;
const loadSched = force => !force && schedAt && Date.now() - schedAt < 60000 ? Promise.resolve() : asking ||= askSched().finally(() => asking = null);
async function askSched() {
  try {
    const of = async (y, t) => (await get(`/teams/${BAMA}/schedule?season=${y}&seasontype=${t}`)).events, y0 = sched?.year, ahead = y0 && of(y0, 2).catch(() => null), now = await get(`/teams/${BAMA}/schedule`), m = new Map(), main = async y => y === y0 && await ahead || of(y, 2);
    let y = now.season.year, evs = [...await main(y), ...now.events];
    if (!evs.length && sched) throw 0;
    // ESPN turns to the new year in February. Last season stays on the page until the new one kicks off.
    if (!evs.some(e => e.competitions[0].status.type.state !== 'pre')) { y--; evs = [...(await Promise.all([main(y), of(y, 3)])).flat(), ...evs]; }
    if (sched && (!evs.length || y < sched.year)) throw 0; // a blank answer: keep the season already on the device
    evs.forEach(e => { try { m.set(String(e.id), readEvent(e)); } catch {} });
    if (!m.size) throw 0;
    // The feed moves on to a new season on its own. A game still on his recorder stays here, covered, until he finishes it.
    if (isDad()) sched?.games.forEach(g => { if ((g.done || g.live) && !m.has(g.id) && G(g.id).status !== 'seen') m.set(g.id, g); });
    sched = { year: y, games: [...m.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)) }; schedAt = Date.now(); save('sched', sched);
    // First run: everything but the newest game counts as watched.
    if (!load('seeded', false)) { sched.games.filter(g => g.done).slice(0, -1).forEach(g => G(g.id).status ||= 'seen'); saveGames(); save('seeded', true); }
  } catch { gaps = true; }
}
const started = g => (!g.off || g.us + g.them > 0) && (g.done || g.live || !g.tbd && Date.parse(g.date) - 9e5 < Date.now());
const unseen = () => isDad() && sched ? sched.games.filter(g => started(g) && G(g.id).status !== 'seen') : [];
// An old copy of the schedule can't vouch that nothing has been played since, so for Dad it counts as covered until it's checked.
const stale = () => isDad() && Date.now() - schedAt > 36e5, locked = () => isDad() && (!sched || stale() || unseen().length > 0);
// December and January games are earned. Their being on the schedule at all says how the one before turned out.
const earned = g => /^\d{4}-(01|12-(0[2-9]|[123]))/.test(g.date);
const at = g => g.home || g.neutral ? 'vs.' : 'at', vs = g => `Alabama ${at(g)} ${g.opp}`, title = g => g.name || (g.home ? 'In Tuscaloosa' : g.neutral ? 'Neutral site' : `At ${g.opp}`);
async function nextGame() {
  const g = sched?.games.find(x => !started(x) && !x.off && !x.done && until(x) >= 0); if (g) return g;
  const s = (await file('schedule-2027')).find(x => until({ date: x.date }) >= 0); return s && { id: '', date: s.date, tbd: true, home: s.ha === 'home', opp: s.opp, oid: s.espnId, tv: '' };
}

/* ---------- frame ---------- */
const PATHS = { roster: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-3.600 2.900-6 6.500-6 1.600 0 3 .4 4.100 1.200M16 12h6M19 9l3 3-3 3"/>', today: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', watch: '<rect x="3" y="5" width="18" height="12.5" rx="2.5"/><path d="M8.5 21h7M10.5 8.8l4 2.4-4 2.4z"/>', play: '<ellipse cx="12" cy="12" rx="9.500" ry="6" transform="rotate(-35 12 12)"/><path d="M9.200 14l5.600-4M10.500 11.300l1.300 1.800M12.600 9.900l1.300 1.800"/>', team: '<path d="M8 3.500L3 6.500l2 4.500 2-1v10.500h10V10l2 1 2-4.500-5-3c-.8 1.600-2.200 2.400-4 2.400s-3.200-.8-4-2.400z"/>', news: '<path d="M4 5h16v14H4zM8 9h8M8 12h8M8 15h5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', chat: '<path d="M12 4c5 0 9 3.200 9 7.300s-4 7.300-9 7.300c-1 0-2-.1-2.900-.4L4.500 20.500l1.200-3.900C4 15.300 3 13.400 3 11.300 3 7.200 7 4 12 4z"/>', play1: '<path d="M8 5.200v13.600L19 12z" fill="currentColor"/>', share: '<path d="M12 15V3.500M8 7l4-4 4 4M7 11H5.500v9.500h13V11H17"/>' };
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`;
const TABS = () => [['today', 'Today'], ['watch', isDad() ? 'Watch' : 'Sideline'], ['play', 'Play'], ['team', 'Team'], ['roster', 'Roster'], ['news', 'News']];
const actions = {}, on = (n, f) => { actions[n] = f; };
document.addEventListener('click', e => { if (e.target === dlg && !dlg.dataset.hold) return dlg.close(); const b = e.target.closest('[data-a]'); if (b && !b.disabled && actions[b.dataset.a]) actions[b.dataset.a](b.dataset.v, b); });
function page(html, hero) {
  document.body.className = '';
  app.innerHTML = `${hero ? '' : '<div class="lid"></div>'}<main tabindex="-1">${html}</main><nav aria-label="Sections">${TABS().map(([k, t]) => `<button data-a="tab" data-v="${k}" ${tab === k && view !== 'settings' ? 'aria-current="page"' : ''}>${icon(k)}${t}</button>`).join('')}</nav>`;
}
const fill = (id, html) => { const el = document.getElementById(id); if (el) { if (html) el.outerHTML = html; else el.remove(); } };
const focusMain = () => app.querySelector('main')?.focus({ preventScroll: true });
function modal(html, cls = 'sheet', hold) { dlg.className = cls; hold ? dlg.dataset.hold = 1 : delete dlg.dataset.hold; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
dlg.addEventListener('close', () => { dlg.innerHTML = ''; fq = 0; }); dlg.addEventListener('cancel', e => { if (dlg.dataset.hold) e.preventDefault(); });
const top = (t, x = true) => `<div class="tp"><h2>${t}</h2>${x ? `<button class="rnd" data-a="close" aria-label="Close">${icon('close')}</button>` : ''}</div>`;
function sure(q, sub, yes, no, fn) { modal(`<div class="form">${top(q, false)}<p class="soft">${sub}</p><div class="row"><button class="btn" data-a="yes">${yes}</button><button class="btn g" data-a="close">${no}</button></div></div>`); actions.yes = () => { dlg.close(); fn(); }; }
on('close', () => dlg.close()); on('tab', k => { if (view === 'settings') Song.stop(); go(k); }); on('settings', () => settings());
const root = document.documentElement, been = new Set();
// Once the first page is up and the device is idle, open what the other pages will want.
let warmed = false;
function warm() {
  if (warmed) return; warmed = true;
  const idle = window.requestIdleCallback || (f => setTimeout(f, 200)), jobs = [...['lights', 'desk', 'us', 'fence', 'stands', 'field'].map(p => () => photo(p)), () => file('history'), () => file('games'), () => getMoves(), () => newsData(), () => TD('roster')()];
  const next = () => { const j = jobs.shift(); if (j) idle(() => Promise.resolve(j()).catch(() => {}).then(next)); }; setTimeout(next, 1500);
}
let gaps = false; // drawn with no network, or one that wasn't answering yet, so it has gaps to fill once there is one
// The same page once more, quietly, with his place kept.
function again() { gaps = !navigator.onLine; const my = ++gen, y = scrollY; root.classList.add('still'); PAGES[tab](my); if (y) requestAnimationFrame(() => my === gen && scrollTo(0, y)); }
async function go(k) {
  gaps = !navigator.onLine; stopGame(); tab = k; view = null; const my = ++gen, draw = () => { if (my === gen && !view) PAGES[k](my); };
  scrollTo(0, 0);
  root.classList.toggle('still', been.has(k)); been.add(k); // cards rise into place once per page, then they are simply there
  // Scores need a fresh schedule. Everything else can show at once from the saved one, still covered, and fill in when the answer comes.
  const covered = () => `${locked()} ${JSON.stringify(sched)}`, now = sched && (!stale() || unseen().length || k !== 'news' && !(k === 'team' && /^se/.test(teamTab)));
  if (now) { draw(); focusMain(); warm(); const was = covered(); await loadSched(); if (my === gen && !view && !dlg.open && covered() !== was && !root.classList.contains('deepon')) { const y = scrollY; root.classList.add('still'); draw(); if (y) requestAnimationFrame(() => my === gen && scrollTo(0, y)); } }
  else { const t = setTimeout(() => my === gen && page('<div class="wrap soft"><p>Loading…</p></div>'), 250); await Promise.race([loadSched(), new Promise(r => setTimeout(r, 6000))]); clearTimeout(t); draw(); focusMain(); warm(); }
}
const feedDown = () => page(`<div class="wrap narrow"><h1>The score feed isn't answering</h1><p class="soft">Check the Wi-Fi, then try again.</p><div><button class="btn" data-a="tab" data-v="${tab}">Try again</button></div></div>`);
on('know', id => { const g = sched.games.find(x => x.id === id); sure('Show you everything?', `The score of ${esc(vs(g))} comes out from under the hat, along with the news and stats.`, 'Yes, show me', 'Keep it hidden', () => { finish(id); box(id, true); }); });
on('open', id => isDad() ? openGame(id) : openSide(id));
const finish = id => { const s = G(id); s.status = 'seen'; s.seenAt = Date.now(); saveGames(); };

/* ---------- pieces ---------- */
const COV = '<i></i>', short = n => n.length > 12 ? n.replace(/^Mississippi State$/, 'Miss. State').replace('Middle Tennessee', 'Mid. Tenn.').replace(/^East Carolina$/, 'E. Carolina').replace('South Carolina', 'S. Carolina') : n;
function board(opp, x, y, o = {}) {
  const n = short(opp), k = Math.max(7, n.length) * .415 + 1.5;
  return `<div class="bw" style="--k:${k.toFixed(2)}"><div class="board big ${o.pull ? 'pull' : ''}" role="img" aria-label="${o.hide ? `Alabama and ${esc(opp)}. The score is covered.` : `Alabama ${x}, ${esc(opp)} ${y}`}"><span>Alabama</span><span class="s num">${o.hide ? COV : x + (o.pull ? COV : '')}</span><span class="them">${esc(n)}</span><span class="s num them">${o.hide ? COV : y + (o.pull ? COV : '')}</span></div></div>`;
}
const jersey = (name, no, b, t) => `<div class="j"><span class="top" style="display:block"><span class="big nm" style="display:block">${esc(name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '').split(' ').pop())}</span><span class="num n">${esc(no || '')}</span></span><span class="b" style="display:block"><b>${esc(b)}</b><span class="soft">${esc(t)}</span></span></div>`;
function season(done) {
  const k = 2.5, z = 134, cap = 44;
  return `<div class="season" style="--n:${done.length}" role="img" aria-label="Winning margin in all ${done.length} games">${done.map(g => { const m = g.us - g.them, h = Math.min(cap, Math.abs(m)) * (m < 0 ? Math.min(k, 1.5) : k); return `<div class="${m < 0 ? 'lo' : ''}"><i style="${m > 0 ? `top:${z - h}px;height:${h}px` : `top:${z + 2}px;height:${h}px`}"></i><em style="top:${m > 0 ? z - h - 25 : z + h + 4}px">${m > 0 ? '+' + m : '−' + -m}</em><small>${esc(g.abbr)}</small></div>`; }).join('')}</div>`;
}
const rec = l => { const w = l.filter(g => g.us > g.them).length; return `${w}–${l.length - w}`; };
// How the score climbed, from the plays themselves.
function flow(g, opp) {
  const us = g.home.id === BAMA ? 'home' : 'away', th = us === 'home' ? 'away' : 'home', pts = [{ t: 0, a: 0, b: 0 }]; let ot = 0;
  g.plays.forEach((p, i) => { const l = pts.at(-1); if (p[us] !== l.a || p[th] !== l.b) pts.push({ t: p.q > 4 ? 60 + ++ot * 3 : (p.q - 1) * 15 + (900 - p.c) / 60, a: p[us], b: p[th], i, mine: p[us] !== l.a }); });
  const end = Math.max(60, pts.at(-1).t + (ot ? 2 : 0)), last = pts.at(-1); pts.push({ ...last, t: end, i: null });
  const W = innerWidth < 600 ? 260 : 640, X = t => t / end * W, hi = Math.max(28, last.a, last.b), Y = s => 232 - s * 208 / hi, ln = k => pts.map((p, i) => i ? `H${X(p.t).toFixed(1)}V${Y(p[k]).toFixed(1)}` : `M0 ${Y(0)}`).join(''), ya = Y(last.a), yb = Y(last.b), gap = Math.abs(ya - yb) < 48 ? (48 - Math.abs(ya - yb)) / 2 : 0, s = ya <= yb ? 1 : -1;
  return `<svg class="flow" viewBox="-6 -14 ${W + 82} 290"><g stroke="var(--line)">${[0, 15, 30, 45, 60].map(t => `<path d="M${X(t)} 6V232"/>`).join('')}</g>${['1st', '2nd', '3rd', '4th'].map((q, i) => `<text x="${X(i * 15 + 7.5)}" y="262" text-anchor="middle">${q}</text>`).join('')}
    <path d="${ln('b')}" fill="none" stroke="var(--rest)" stroke-width="3" stroke-linejoin="round"/><path d="${ln('a')}" fill="none" stroke="var(--mark)" stroke-width="5" stroke-linejoin="round"/>
    ${pts.filter(p => p.i != null).map(p => { const y = Y(p.mine ? p.a : p.b), t = `${Say.play(g, g.plays[p.i]).text} ${p.a}–${p.b}.`; return `<g role="button" tabindex="0" data-a="score" data-v="${esc(t)}" aria-label="${esc(t)}"><circle cx="${X(p.t)}" cy="${y}" r="24" fill="#0000"/><circle cx="${X(p.t)}" cy="${y}" r="${(p.mine ? 8 : 6) - (W < 300 ? 2 : 0)}" fill="var(${p.mine ? '--mark' : '--rest'})" stroke="var(--card)" stroke-width="3"/></g>`; }).join('')}
    <text class="v" x="${W + 10}" y="${ya - s * gap + 8}">${last.a}</text><text x="${W + 10}" y="${ya - s * gap + 28}">Bama</text><text class="v" x="${W + 10}" y="${yb + s * gap + 8}">${last.b}</text><text x="${W + 10}" y="${yb + s * gap + 28}">${esc(g[th].abbr)}</text></svg>`;
}
on('score', t => { document.getElementById('say').textContent = t; }); document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('g[data-a]')) actions[e.target.dataset.a](e.target.dataset.v); });
function deepCard(w, i) {
  const n = puzzleNo(), s = Deep.state(n), d = Deep.dayOf(n), m = s && Deep.mine(s), them = d.opp.q.reduce((a, b) => a + b, 0);
  return `<button class="c deep tap" style="--w:${w};--i:${i}" data-a="deep"><img src="img/deep.webp" alt=""><div><span class="k">Deep Ball, No. ${n}</span><span class="big">${s?.done ? `${m.pts}–${m.opp}` : esc(d.opp.name)}</span><p class="soft">${s?.done ? `${m.pts > m.opp ? 'You beat' : 'You lost to'} ${esc(d.opp.name)}. A new game at midnight.` : s?.on ? 'You\'re in the middle of this one.' : `${esc(d.game)}. They put up ${them}. Can you beat it?`}</p><span class="foot">${s?.done ? 'See your card' : s?.on ? 'Keep going' : 'Play today\'s game'}</span></div></button>`;
}
function dayCard(id, w, solo) { return `<div id="${id}" class="c${solo ? ' solo' : ''}" style="--w:${w};--i:4;min-height:220px"></div>`; }
const bowl = n => n.replace(/\s+(Presented|Pres\.?) .*$/i, '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\bBcs\b/, 'BCS').replace(/\bSec\b/, 'SEC').replace(/\bCfp\b/, 'CFP').replace(/At&T/, 'AT&T');
async function fillDay(id, w, my) {
  try {
    const [hist, all] = await Promise.all([file('history'), file('games')]), y = locked() && sched ? String(sched.year) + '-08' : '9999', r = window.TideData.thisDay(hist, all.filter(g => g.d < y)), e = r.list[0]; if (my !== gen || !e) return fill(id);
    const md = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }), ago = new Date().getFullYear() - e.y, born = e.t === 'born', when = r.exact ? `${ago} years ago today.` : `${md(e.on)}, ${e.y}.`, about = e.s || (e.note ? bowl(e.note) + '.' : '');
    const head = e.t === 'game' ? `<div class="bw" style="--k:${(Math.max(7, short(e.opp).length) * .415 + 1.3).toFixed(2)}"><div class="big otd" style="display:grid;grid-template-columns:auto auto;gap:.06em .3em;justify-content:start;font-size:min(64px,calc(100cqw/var(--k)))"><span>Alabama</span><span class="num" style="line-height:.86">${e.us}</span><span class="them">${esc(short(e.opp))}</span><span class="num them" style="line-height:.86">${e.them}</span></div></div>` : `<div class="big otd words">${esc(e.h)}</div>`;
    fill(id, `<section class="${document.getElementById(id)?.className || 'c'}" style="--w:${w};--i:4"><span class="k">${r.exact ? 'Today' : 'This week'} in Bama history</span>${head}<p class="soft"><b>${born ? (r.exact ? `Born on this day in ${e.y}.` : `Born ${when}`) : when}</b> ${esc(about)}</p>${r.list.length > 1 ? `<div class="more">${r.list.slice(1).map(x => `<p><small>${x.y}</small><span>${esc(x.t === 'game' ? `Beat ${x.opp}` : x.h)}</span>${x.t === 'game' ? `<span class="num">${x.us}–${x.them}</span>` : x.t === 'born' ? '<small>Born</small>' : '<span></span>'}</p>`).join('')}</div>` : ''}${r.also?.length ? `<div class="more also"><small>Also this week</small>${r.also.map(x => `<p><small>${x.y}</small><span>${esc(x.t === 'game' ? `Beat ${x.opp}, ${x.us}–${x.them}` : x.t === 'born' ? `${x.h} born` : x.h)}</span><small>${x.on.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small></p>`).join('')}</div>` : ''}</section>`);
  } catch { fill(id); }
}
const face = m => m.photo ? `<img class="face" src="${esc(small(m.photo, 128))}" alt="" loading="lazy" onerror="this.removeAttribute('src')">` : '<span class="face"></span>';
const small = (u, w) => window.CONFIG.img?.[u] || (/^https:\/\/a\.espncdn\.com\/i\//.test(u) ? `https://a.espncdn.com/combiner/i?img=${u.slice(21)}&w=${w}&h=${Math.round(w * .73)}` : u);
// If ESPN's shrinker stops answering, use the full-size picture before giving up on it.
addEventListener('error', e => { const i = e.target, m = i?.tagName === 'IMG' && !i.dataset.full && /^https:\/\/a\.espncdn\.com\/combiner\/i\?img=(\/i\/[^&]+)/.exec(i.src); if (m) { e.stopImmediatePropagation(); i.dataset.full = 1; i.src = 'https://a.espncdn.com' + m[1]; } }, true);
const man = m => `<div class="man">${face(m)}<span><b>${esc(m.name)}</b><small>${esc(m.line?.replace(/\b1 (sack|tackle|interception)s\b/g, '1 $1') || `${m.pos}, ${m.teamName}`)}</small></span><small style="text-align:end">${esc(m.game || '')}</small></div>`;
async function fillNfl(id, w, my) {
  try { const s = await TD('tideSunday')(); if (my !== gen) return; fill(id, `<button class="c wide tap" style="--w:${w};--i:4" data-a="nfl"><span class="k">Tide in the NFL</span><h2>${s.stars.length ? `Best of ${s.label || 'week ' + s.week}` : `${s.count} Alabama men in the league`}</h2><div class="men">${(s.stars.length ? s.stars : [...s.men, ...s.men].slice(dayNum() * 3 % s.men.length)).slice(0, 3).map(man).join('')}</div><span class="foot">See all ${s.count}</span></button>`); } catch { fill(id); }
}
on('nfl', () => { teamTab = 'nfl'; go('team'); });

/* ---------- picks: made before kickoff, settled by the game ---------- */
let PK = null;
const other = () => isDad() ? 'live' : 'later', mine = id => shared(id).picks?.[cfg.role], theirs = id => shared(id).picks?.[other()];
const canPick = e => !!e.id && (isDad() ? !G(e.id).kicked && G(e.id).status !== 'seen' : !started({ ...e, date: new Date(Date.parse(e.date) + 9e5).toISOString() }));
const side = (v, opp) => v === 'us' ? 'Alabama' : v === 'them' ? opp : 'Tied';
const ASK = [['first', 'Who scores first?', 'Scores first'], ['half', 'Who leads at halftime?', 'Halftime lead'], ['drive', 'How does Alabama\'s first drive end?', 'First drive']];
const opts = (k, opp) => k === 'drive' ? E.DRIVE.map(x => [x, x]) : k === 'half' ? [['us', 'Alabama'], ['tied', 'Tied'], ['them', opp]] : [['us', 'Alabama'], ['them', opp]];
// Theirs stay hidden until yours are in, or until it is too late to make any.
const showTheirs = e => (mine(e.id) || !canPick(e)) && theirs(e.id);
function picksTable(e, t) {
  const m = mine(e.id), o = showTheirs(e), who = [m && ['You', m], o && [cfg.other, o]].filter(Boolean); if (!who.length) return '';
  const gr = who.map(w => t ? E.grade(t, w[1]) : null), cell = (x, ok) => `<td class="${ok === true ? 'ok' : ok === false ? 'no' : ''}">${esc(x)}${ok === true ? '<span aria-label="right"> ✓</span>' : ok === false ? '<span class="sr"> missed</span>' : ''}</td>`;
  return `<table class="picks"><thead><tr><td></td>${who.map(w => `<th>${esc(w[0])}</th>`).join('')}</tr></thead><tbody><tr><th>Final score</th>${who.map((w, i) => cell(`${w[1].us}–${w[1].them}`, gr[i]?.winner)).join('')}</tr>${ASK.map(([k, , l]) => `<tr><th>${l}</th>${who.map((w, i) => cell(k === 'drive' ? w[1][k] : side(w[1][k], e.opp), gr[i]?.[k])).join('')}</tr>`).join('')}</tbody></table>`;
}
function picksCard(e, w = 4, i = 0) {
  const m = mine(e.id), o = theirs(e.id);
  if (!m && canPick(e)) return `<button class="c red tap pk" style="--w:${w};--i:${i}" data-a="picks" data-v="${e.id}"><span class="k">Your picks</span><h2>Call it before kickoff</h2><p class="soft">${o ? `${esc(cfg.other)}'s picks are in. You'll see them once you've made yours.` : 'The final score and three quick calls.'}</p><span class="foot">Make your picks</span></button>`;
  if (!m && !showTheirs(e)) return '';
  return `<section class="c red" style="--w:${w};--i:${i}"><span class="k">The picks</span>${picksTable(e)}${m && canPick(e) ? `<button class="quiet foot" style="padding:0" data-a="picks" data-v="${e.id}">Change mine</button>` : ''}</section>`;
}
function picksResult(e, g, w) {
  const t = E.truth(g, g.plays.length - 1, BAMA), m = mine(e.id) && E.grade(t, mine(e.id)), o = theirs(e.id) && E.grade(t, theirs(e.id)); if (!m && !o) return '';
  return `<section class="c red solo" style="--w:${w};--i:1"><span class="k">The picks</span>${m && o ? `<p class="num" style="font-size:130px;margin:14px 0 6px">${m.pts}–${o.pts}</p><h3>${m.pts > o.pts ? `You beat ${esc(cfg.other)}` : m.pts < o.pts ? `${esc(cfg.other)} got you` : 'Dead even'}</h3>` : `<p class="num" style="font-size:130px;margin:14px 0 6px">${(m || o).pts}</p><h3>${m ? 'points for you' : `points for ${esc(cfg.other)}`}</h3>`}${picksTable(e, t)}</section>`;
}
function picksSheet() {
  const { e } = PK, ready = ASK.every(([k]) => PK[k]);
  modal(`<div class="form">${top('Your picks')}<p class="soft">${esc(vs(e))}. 3 points for the right winner, 2 for each team's score within 3, and 2 for each other call.</p>
    <div class="score">${[['us', 'Alabama'], ['them', e.opp]].map(([k, n]) => `<div><span class="big">${esc(short(n))}</span><div class="step"><button data-step="${k}" data-by="-1" aria-label="${esc(n)} down">−</button><b class="num" id="n-${k}" aria-live="polite">${PK[k]}</b><button data-step="${k}" data-by="1" aria-label="${esc(n)} up">+</button></div></div>`).join('')}</div><p class="err" id="tie" role="alert"></p>
    ${ASK.map(([k, q]) => `<h3>${q}</h3><div class="chips">${opts(k, e.opp).map(([v, l]) => `<button data-a="pk" data-k="${k}" data-v="${esc(v)}" aria-pressed="${PK[k] === v}">${esc(l)}</button>`).join('')}</div>`).join('')}
    <button class="btn" data-a="lockpicks" ${ready ? '' : 'disabled'}>${ready ? 'Lock them in' : 'Answer all four first'}</button></div>`);
}
const refresh = () => W ? drawGame() : view === 'side' ? drawSide() : !view && go(tab);
on('picks', async id => { const e = sched.games.find(g => g.id === id); if (!e || !canPick(e)) return refresh(); PK = { us: 28, them: 20, ...mine(id), e }; picksSheet(); await pull(id); });
on('pk', (v, b) => { const y = dlg.scrollTop; PK[b.dataset.k] = v; picksSheet(); dlg.scrollTop = y; });
on('lockpicks', () => {
  const { e, us, them, first, half, drive } = PK; if (!canPick(e)) { dlg.close(); return refresh(); }
  if (us === them) { document.getElementById('tie').textContent = 'College games can\'t end in a tie. Give somebody one more.'; return dlg.scrollTo({ top: 0, behavior: 'smooth' }); }
  put(e.id, `picks/${cfg.role}`, { us, them, first, half, drive, at: Date.now() }); dlg.close(); refresh();
});
// Tap for one point, hold to run.
let holding = 0;
const bump = b => { const k = b.dataset.step; PK[k] = Math.max(0, Math.min(99, PK[k] + +b.dataset.by)); document.getElementById('n-' + k).textContent = PK[k]; document.getElementById('tie').textContent = ''; };
dlg.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) bump(b); });
dlg.addEventListener('pointerdown', e => { const b = e.target.closest('[data-step]'); clearInterval(holding); if (b) { const t0 = Date.now(); holding = setInterval(() => Date.now() - t0 > 450 && bump(b), 90); } });
['pointerup', 'pointercancel', 'pointerleave'].forEach(x => dlg.addEventListener(x, () => clearInterval(holding))); dlg.addEventListener('contextmenu', e => { if (e.target.closest('[data-step]')) e.preventDefault(); });

/* ---------- today ---------- */
const bill = () => `<p class="bill">Made for ${esc(isDad() ? cfg.name : cfg.other)} by ${esc(isDad() ? cfg.other : cfg.name)}<br><button class="link" data-a="settings">Settings</button></p>`;
// One note at a time on Dad's front page. It waits while he has a game to watch, because it might give one away.
const note = () => { const n = shared('home').note; return n?.text && Date.now() - n.at < 7 * DAY ? n : null; };
// The next trip together. Its details are locked with the family code like the letter, because the site itself is public.
function tripCard(t) {
  const n = t ? until(t) : -1; if (!t || n < 0) return '';
  return `<section class="c pic red wide trip" id="trip" style="--w:12;--i:0">${pic('stands', '50% 60%')}<div><span class="k">Our next trip</span>${n ? `<b class="num">${n}</b>` : ''}<h2>${n ? `${n === 1 ? 'day' : 'days'} until you and ${esc(cfg.other)} are in ${esc(t.place)}` : `Today's the day. Have the best time, you two.`}</h2><p class="soft">Alabama vs. ${esc(t.opp)}<br>${day(t, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p></div></section>`;
}
// The same thing in one line on the opening picture, so it's seen without scrolling. A tap goes to the card.
function tripLine(t, low) { const n = t ? until(t) : -1; return !t || n < 0 ? '' : `<button class="tline${low ? ' low' : ''}" data-a="totrip"><b class="num">${n || 'Today'}</b><span>${n ? `${n === 1 ? 'day' : 'days'} until the ${esc(t.opp)} game<br>with ${esc(cfg.other)}` : `The ${esc(t.opp)} game<br>with ${esc(cfg.other)}`}</span></button>`; }
on('totrip', () => document.getElementById('trip')?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }));
function noteCard(open) {
  const n = note();
  if (isDad()) return n && open ? `<section class="c red wide note" style="--w:12;--i:0"><span class="k">From ${esc(cfg.other)}, ${ago(n.at).replace(/^(T|Y)/, x => x.toLowerCase())}</span><p>${esc(n.text)}</p></section>` : '';
  return DB || SAVED ? `<button class="c wide tap" style="--w:12;--i:0" data-a="note"><span class="k">${n ? `Your note on ${esc(cfg.other)}'s front page` : `${esc(cfg.other)}'s front page`}</span><h2>${n ? esc(n.text) : `Leave ${esc(cfg.other)} a note`}</h2><span class="foot">${n ? 'Change it' : 'Write one'}</span></button>` : '';
}
on('note', () => modal(`<div class="form">${top(`A note for ${esc(cfg.other)}`)}<p class="soft">It sits at the top of his Today page for a week. If he has a game to watch, it waits until he's seen it.</p><textarea id="hn" maxlength="240" aria-label="Your note">${esc(note()?.text || '')}</textarea><div class="row"><button class="btn" data-a="putnote">Leave it</button>${note() ? '<button class="btn g" data-a="nonote">Take it down</button>' : ''}</div></div>`));
on('putnote', () => { const text = document.getElementById('hn').value.trim(); if (!text) return document.getElementById('hn').focus(); put('home', 'note', { text, at: Date.now() }); dlg.close(); refresh(); });
on('nonote', () => { put('home', 'note', null); dlg.close(); refresh(); });
async function today(my) {
  if (!sched) return feedDown();
  const g = unseen()[0], done = sched.games.filter(x => x.done), last = done.at(-1), live = !isDad() && sched.games.find(x => started(x) && !x.done);
  let fresh = !g && !live && last && (isDad() ? Date.now() - (G(last.id).seenAt || 0) < 1.5 * DAY : Date.now() - Date.parse(last.date) < 2 * DAY);
  let next = g || live ? null : await nextGame().catch(() => null); if (my !== gen || view) return;
  // In season the game he just finished leads for a day. With weeks to go until the next one, the countdown keeps its place.
  if (fresh && next && until(next) > 21) fresh = false; if (fresh) next = null;
  if (live && !sided) { sided = true; return openSide(live.id); } // a game is on: open right where he can say it
  const dg = !isDad() && (live || last);
  let hero, first = '';
  if (g) {
    const mid = G(g.id).status === 'watching', n = notes(g.id).filter(x => x.from === 'live').length;
    hero = `<section class="hero full shade">${pic('night', '50% 16%')}<p class="k">${mid ? 'Your place is saved' : 'Waiting on your recorder'}</p>${board(g.opp, 0, 0, { hide: true })}<p style="margin-top:24px">${esc(title(g))}, ${day(g)}. The score stays covered until you've seen it.</p><div class="row"><button class="btn w" data-a="open" data-v="${g.id}">${mid ? 'Keep watching' : 'Start watching'}</button><button class="quiet" data-a="know" data-v="${g.id}">I already know how it ended</button></div></section>`;
    first = picksCard(g, n ? 4 : 8, 0) + (n ? `<section class="c" style="--w:4;--i:1"><span class="k">From ${esc(cfg.other)}</span><h2>${n === 1 ? '1 message' : n + ' messages'} inside this game</h2><p class="soft">Each one opens when you reach the play it's about.</p></section>` : '');
  } else if (live) hero = `<section class="hero full shade">${pic('stands', '50% 60%')}<p class="k">On right now</p>${board(live.opp, 0, 0, { hide: true })}<p style="margin-top:24px">Say it here, and ${esc(cfg.other)} will see it when that play comes up on the recording.</p><div class="row"><button class="btn w" data-a="open" data-v="${live.id}">Go to the sideline</button></div></section>`;
  else if (fresh) { const w = last.us > last.them; hero = `<section class="hero split"><div class="l"><p class="k">Final, ${esc(title(last))}</p>${board(last.opp, last.us, last.them)}<p style="margin-top:26px">${w ? 'Roll Tide. ' : ''}Alabama is ${rec(done)}.</p><div class="row"><button class="btn w" data-a="box" data-v="${last.id}">How it happened</button></div>${tripLine(load('trip', null))}</div><div class="p">${w ? pic('us', '64% 40%') : pic('fence', '50% 58%')}</div></section>`; }
  else if (next) {
    const n = until(next), close = n <= 14 && next.id;
    hero = `<section class="hero full sky">${pic('field', '50% 47%')}<span class="${n <= 0 ? 'big' : 'num'} n" ${n <= 0 ? 'style="font-size:clamp(90px,15vw,190px)"' : ''}>${n <= 0 ? 'Game<br>day' : n}</span><p>${n <= 0 ? '' : `${n === 1 ? 'day' : 'days'} until Bama<br>`}${next.home || next.neutral ? 'plays' : 'visits'} ${esc(next.opp)}<br><b>${day(next)}${next.tbd ? '' : `<br>${time(next)}${next.tv ? ' on ' + esc(next.tv) : ''}`}</b></p>${tripLine(load('trip', null), true)}</section>`;
    if (close) first = picksCard(next, 4, 0) + '<div id="scout" hidden></div>';
  } else hero = `<section class="hero full shade">${pic('us', '64% 40%')}<h1 class="big">Roll Tide</h1></section>`;
  const open = !locked(), solo = !open && first.split('style="--w').length === 2, m = new Date().getMonth(), post = open && (m === 11 || m === 0);
  page(`${hero}<div class="grid"><div id="hnote" hidden></div>${tripCard(load('trip', null)) || '<div id="trip" hidden></div>'}${first}${dg ? '<div id="dd" hidden></div>' : ''}${open && done.length ? `<button class="c wide tap" style="--w:8;--i:0" data-a="tab" data-v="team"><div style="display:flex;justify-content:space-between;align-items:end"><div><h2>The ${sched.year} season</h2><p class="soft">Winning margin, game by game</p></div><span class="num rec">${rec(done)}</span></div>${season(done)}</button>` : ''}${deepCard(4, 1)}<div id="mv" hidden></div>
    ${open ? '<div id="tn" class="c pic wide" style="--w:12;min-height:270px"></div>' : ''}<div id="nfl" class="c wide" style="--w:6;min-height:300px"></div>${dayCard('otd', 6, solo)}${!g || open ? '' : `<button class="c hat tap wide" style="--w:12" data-a="tab" data-v="news"><div><h3>The rest is under the hat</h3><p class="soft">Stats and new headlines come out when you finish the game. News from before kickoff is ready to read.</p></div></button>`}${post ? '<div id="brk" hidden></div>' : ''}</div>${bill()}`, true);
  const paint = () => { const h = noteCard(open), el = document.getElementById('hnote'); if (my === gen && !view && el) el.outerHTML = h ? h.replace(/^<(\w+)/, '<$1 id="hnote"') : '<div id="hnote" hidden></div>'; };
  paint(); if (DB) { const was = JSON.stringify(note()); pull('home').then(() => JSON.stringify(note()) !== was && paint()); }
  sealed('trip').then(JSON.parse).then(t => { const was = tripCard(load('trip', null)), now = tripCard(t); save('trip', t); if (my === gen && !view && !dlg.open && now !== was) again(); }).catch(() => {});
  fillNfl('nfl', 6, my); fillDay('otd', 6, my);
  getMoves().then(q => { const ph = phase(q), n = q?.window && days8(q.window[0]); if (my !== gen || view || !(ph === 'open' || (ph === 'before' && n <= 40))) return; const f = [...q.in, ...q.out].filter(p => p.pic).slice(0, 4);
    fill('mv', `<button class="c red wide tap mvc" style="--w:12" data-a="tab" data-v="roster"><span class="num">${ph === 'open' ? days8(q.window[1]) + 1 : n}</span><span><h2>${ph === 'open' ? (days8(q.window[1]) ? 'days left in the portal' : 'day left in the portal') : `${n === 1 ? 'day' : 'days'} until the portal opens`}</h2><span class="soft">${q.out.length} going, ${q.in.length} coming in, ${q.kept.length} said they're staying</span></span><span class="fs">${f.map(p => `<img src="${esc(small(p.pic, 160))}" alt="" onerror="this.remove()">`).join('')}</span></button>`); });
  if (open) newsData().then(d => { const now = Date.now(), t = News.choose(News.allowed(News.pool(d.espn, d.feeds), Infinity).filter(i => i.at <= now), { now, roster: d.roster, seen: load('newsSeen', {}) }).three.find(i => i.kind === 'read'); if (my !== gen) return; const im = t && (t.pic || t.p?.pic); fill('tn', t && `<button class="c ${im ? 'pic ' : ''}wide tap" style="--w:12;--i:3" data-a="tab" data-v="news">${im ? `<img src="${esc(im)}" alt="" ${t.pic ? '' : 'style="object-fit:contain;object-position:50% 100%;background:var(--mesh),var(--crimson)"'} onerror="this.style.visibility='hidden'">` : ''}<div><span class="k">News</span><h2 style="font-size:34px">${esc(t.title)}</h2>${t.text ? `<p class="soft">${esc(t.text)}</p>` : ''}</div></button>`); }).catch(() => fill('tn'));
  if (post) TD('bracket')(sched.year, true).then(b => my === gen && b.length && fill('brk', `<section class="c wide" style="--w:12"><h2>The playoff</h2>${bracketHtml(b)}</section>`)).catch(() => {});
  const stale = last && Date.now() - Date.parse(last.date) > 100 * DAY;
  if (next?.id && open) TD('scout')(next.oid, sched.year, true).then(s => my === gen && fill('scout', `<section class="c" style="--w:4"><span class="k">Know the other side</span><h2>${esc(s.team)}${stale ? '' : `, ${esc(s.record)}`}</h2><p class="soft">${esc(s.ppg)} points a game${stale ? ' last season' : ''}</p><div class="men">${s.men.map(x => man({ ...x, line: `${x.what}: ${x.line}` })).join('')}</div></section>`)).catch(() => {});
  if (g || next?.id) { const id = (g || next).id, was = JSON.stringify(shared(id)); pull(id).then(() => my === gen && !view && !dlg.open && JSON.stringify(shared(id)) !== was && again()); } pull('deep');
  if (dg) pull(dg.id).then(() => { const p = shared(dg.id).progress, r = said(dg.id).at(-1); if (my === gen && !view) fill('dd', (p || r) && Date.now() - (r?.at || p.at) < 14 * DAY && `<button class="c red tap" style="--w:4" data-a="open" data-v="${dg.id}"><span class="k">${esc(vs(dg))}</span><h2>${esc(cfg.other)} ${p?.done ? 'finished it' : p ? `is at ${Q(p.q)}${p.q > 4 ? '' : ', ' + p.clock}` : 'wrote back'}</h2>${r ? `<p class="soft">"${esc(r.said)}"</p>` : ''}<span class="foot">Open the sideline</span></button>`); });
}

/* ---------- play ---------- */
const theirDay = n => shared('deep')[n]?.[other()];
const Song = window.OpeningSong, Show = window.Show; let winT = 0;
// A Deep Ball win: straight in on the first "Thunder!", about twenty seconds, then it fades. Only his own copy, never the stand-in drums.
function winSong() {
  if (Song.source !== 'song') return; clearTimeout(winT); Song.start({ at: Math.max(0, (Song.beat || Show.STUDIO).T - .4) }); winT = setTimeout(() => Song.fadeOut(4), 18000);
}
function openDeep(no) {
  const n = +no || puzzleNo(), win = photo('laugh'); win.catch(() => {}); pull('deep');
  clearTimeout(winT); Song.load().then(r => r && Song.preload()); // his song, ready for a win
  Deep.open({ no: n, win: winSong, quiet: () => { clearTimeout(winT); Song.stop(); }, today: puzzleNo(), other: cfg.other, them: () => theirDay(n), photo: win, done: r => { if (!shared('deep')[n]?.[cfg.role]) put('deep', `${n}/${cfg.role}`, { pts: r.pts, opp: r.opp, d: r.d }); }, close: () => { clearTimeout(winT); if (Song.state !== 'idle' && view !== 'gift') Song.fadeOut(.6); if (!view) go(tab); } });
}
on('deep', openDeep);
async function play(my) {
  const n = puzzleNo(), s = Deep.state(n), d = Deep.dayOf(n), them = d.opp.q.reduce((a, b) => a + b, 0), t = Deep.season(), m = s?.done && Deep.mine(s), o = theirDay(n), run = t.last >= n - 1 ? t.days : 0;
  const old = Array.from({ length: Math.min(6, n - 1) }, (_, i) => n - 1 - i);
  page(`<section class="hero split"><div class="l"><p class="k">Deep Ball, No. ${n}</p>${s?.done ? `<div class="bw" style="--k:${(Math.max(3, short(d.opp.name).length) * .415 + 1.5).toFixed(2)}"><div class="board big"><span>You</span><span class="s num">${m.pts}</span><span class="them">${esc(short(d.opp.name))}</span><span class="s num them">${m.opp}</span></div></div>` : `<div class="bw" style="--k:${(d.opp.name.length * .415 + .3).toFixed(2)}"><h1 class="big" style="font-size:min(128px,calc(100cqw/var(--k)))">${esc(d.opp.name)}</h1></div>`}<p style="margin-top:22px">${s?.done ? 'A new game opens at midnight.' : `${esc(d.game)}. They put up ${them} on Alabama. Can you beat it?`}</p>
    <div class="row"><button class="btn w" data-a="deep">${s?.done ? 'See your card' : s?.on ? 'Keep going' : 'Play'}</button>${s?.done ? '<button class="quiet" data-a="sharedeep">Share</button>' : ''}</div></div><div class="p" style="min-height:300px"><img src="img/deep.webp" alt="" style="object-position:62% 50%"></div></section>
    <div class="grid">${!(t.w + t.l) ? '' : [[`${t.w}–${t.l}`, 'Your record'], [run, run === 1 ? 'Day in a row' : 'Days in a row'], [t.w + t.l ? Math.round(t.pts / (t.w + t.l)) : 0, 'Points a game']].map(([a, b], i) => `<section class="c third" style="--w:4;--i:${i}"><span class="num xl" style="margin:8px 0 10px">${a}</span><h3>${b}</h3></section>`).join('')}
    ${o ? `<section class="c red wide" style="--w:12"><span class="k">${esc(cfg.other)} today</span>${s?.done ? `<h2>${+o.pts > m.pts ? `${esc(cfg.other)} got you, ${+o.pts} to ${m.pts}` : +o.pts < m.pts ? `You beat ${esc(cfg.other)}, ${m.pts} to ${+o.pts}` : `Dead even at ${m.pts}`}</h2>` : '<h2>Finished. Your move.</h2><p class="soft">You\'ll see the score when you\'re done.</p>'}</section>` : ''}
    ${old.length ? `<section class="wide" style="grid-column:1/-1"><h2 style="margin:16px 0 14px">Games you can still play</h2><ul class="rows">${old.map(k => { const q = Deep.state(k), x = Deep.dayOf(k), r = q?.done && Deep.mine(q); return `<li><button class="gr" data-a="deep" data-v="${k}"><span class="d">No.<b class="num">${k}</b></span><span class="o big">${esc(x.opp.name)}<small>${esc(x.game)}</small></span><span class="p num">${r ? `${r.pts}<i>–${r.opp}</i>` : ''}</span><span class="soft">${r ? '' : q?.on ? 'Keep going' : 'Play'}</span></button></li>`; }).join('')}</ul></section>` : ''}</div>`, true);
  const was = JSON.stringify(shared('deep')); await pull('deep'); if (my === gen && !view && JSON.stringify(shared('deep')) !== was) play(my);
}
on('sharedeep', async (_, b) => { const text = Deep.shareOf(puzzleNo()); if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Couldn\'t copy'; } setTimeout(() => b.textContent = 'Share', 1800); });

/* ---------- news ---------- */
let newsC = null, newsAt = 0;
// The feed reader runs on GitHub and leaves its file on the "news" branch of the same repository.
const feedsUrl = () => { if (window.CONFIG.feeds) return window.CONFIG.feeds; const m = /^([\w-]+)\.github\.io$/.exec(location.hostname), r = location.pathname.split('/')[1]; return m && `https://raw.githubusercontent.com/${m[1]}/${r || location.hostname}/news/news.json`; };
const movesUrl = () => window.CONFIG.moves || feedsUrl()?.replace(/news\.json$/, 'roster.json');
async function newsData() {
  if (newsC && Date.now() - newsAt < 3e5) return newsC;
  const [espn, feeds, roster] = await Promise.all([get(`/news?team=${BAMA}&limit=100`).catch(() => null), feedsUrl() ? json(feedsUrl()).catch(() => null) : null, TD('roster')().catch(() => [])]);
  if (!espn && !feeds) throw 0; newsC = { espn, feeds, roster }; newsAt = Date.now(); return newsC;
}
async function news(my) {
  if (!sched || stale() && !unseen().length) return feedDown();
  page('<div id="nw"><div class="wrap soft"><p>Loading…</p></div></div>'); let d; try { d = await newsData(); } catch { return my === gen && feedDown(); } if (my !== gen) return;
  const u = unseen(), last = sched.games.filter(g => g.done).at(-1), freshGame = !u.length && last && isDad() && Date.now() - (G(last.id).seenAt || 0) < 2 * DAY; let gs = [];
  if (freshGame) try { gs = [await get('/summary?event=' + last.id)]; } catch {} if (my !== gen) return;
  const el = document.getElementById('nw'), v = load('newsVisit', { at: 0, prev: 0 }); if (Date.now() - v.at > 36e5) { v.prev = v.at; } v.at = Date.now(); save('newsVisit', v);
  News.show({ el, espn: d.espn, feeds: d.feeds, roster: d.roster, games: gs, unseen: u.map(g => ({ date: g.date, label: vs(g) })), game: freshGame ? { opp: last.opp, end: Date.parse(last.date) + 126e5 } : null, seen: load('newsSeen', {}), last: v.prev, save: s => save('newsSeen', s), onPuzzle: () => { go('play'); openDeep(); }, onGame: () => u[0] && openGame(u[0].id) });
}

/* ---------- roster: the portal while it's open, the next class once it closes ---------- */
let rosterPart = null, rosterSide = 'offense', moves = load('moves', null), movesAt = 0;
on('rp', k => { rosterPart = k; ++gen; rosterTab(gen); }); on('rs', k => { rosterSide = k; ++gen; rosterTab(gen); });
let movesAsk = null;
async function getMoves() {
  if (moves && Date.now() - movesAt < 3e5) return moves; const had = moves && JSON.stringify(moves);
  const ask = movesAsk ||= (async () => { try { const m = await json(movesUrl()); if (m?.year) { moves = m; movesAt = Date.now(); save('moves', m); } } catch {} finally { movesAsk = null; } return moves; })();
  if (!had) return ask;
  // The list from last time is up at once. If a newer one lands while he's at the top of the page, it takes its place.
  return Promise.race([ask, new Promise(r => setTimeout(() => { r(moves); ask.then(m => { if (tab === 'roster' && !view && !dlg.open && scrollY < 200 && JSON.stringify(m) !== had) { root.classList.add('still'); rosterTab(++gen); } }); }, 400))]);
}
const D8 = s => new Date(s + 'T12:00'), on8 = s => D8(s).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), days8 = s => Math.round((mid(D8(s)) - mid(Date.now())) / DAY);
// With no dates on file for a new year, the portal still has its page in December and January, just no countdown.
const phase = m => !m ? 'off' : !m.window ? [11, 0].includes(new Date().getMonth()) ? 'now' : 'off' : days8(m.window[0]) > 0 ? 'before' : days8(m.window[1]) >= 0 ? 'open' : 'after';
const POS = { QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end', OT: 'Offensive tackle', IOL: 'Offensive lineman', OL: 'Offensive lineman', OG: 'Guard', C: 'Center', DL: 'Defensive lineman', DT: 'Defensive tackle', DE: 'Defensive end', EDGE: 'Edge rusher', LB: 'Linebacker', CB: 'Cornerback', S: 'Safety', DB: 'Defensive back', ATH: 'Athlete', K: 'Kicker', P: 'Punter', PK: 'Kicker', LS: 'Long snapper' }, posOf = p => POS[p] || p || '';
const rated = n => n ? `<span class="stars" role="img" aria-label="${n} stars">${'★'.repeat(n)}</span>` : '', crest = (id, w = 60) => id ? `<img class="cr" src="${esc(small(`https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`, w * 2))}" alt="" onerror="this.style.visibility='hidden'">` : '';
const ago = t => { const n = Math.round((mid(Date.now()) - mid(t)) / DAY); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const inits = n => n.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '').split(' ').map(w => w[0]).join('').slice(0, 2);
// One player on the move: his picture if there is one, else his old school's crest, else his number.
const mover = (p, way) => `<div class="fc mv ${way}"><span class="ph ${p.pic || way === 'in' ? '' : 'np'}" data-i="${esc(inits(p.name))}"><span class="num">${esc(p.no || (p.pic ? '' : p.pos))}</span>${p.pic ? `<img src="${esc(small(p.pic, 340))}" alt="" loading="lazy" onerror="this.parentNode.classList.add('np');this.remove()">` : way === 'in' ? crest(p.fromId, 110) : ''}</span><span class="bd"><b>${esc(p.name)}</b><small>${esc(posOf(p.pos))} ${rated(p.stars)}</small>${way === 'in' ? `<small class="to">${crest(p.fromId, 26)}From ${esc(p.from)}</small>` : way === 'out' ? `<small class="to">${p.to ? `${crest(p.toId, 26)}To ${esc(p.to)}` : p.heard ? `Reported ${ago(p.at).replace(/^(T|Y)/, x => x.toLowerCase())}` : 'Hasn\'t picked a school'}</small>` : `<small class="to">Re-signed</small>`}</span></div>`;
const group = (t, sub, l, way) => l.length ? `<div class="sect"><h2>${t}</h2><span class="soft">${sub}</span></div><div class="faces">${l.map(p => mover(p, way)).join('')}</div>` : '';
const feet = i => i ? `${Math.floor(i / 12)}' ${Math.floor(i % 12)}${i % 1 >= .25 ? '½' : ''}"` : '';
const early = y => Date.now() < new Date(y - 1, 11, 1);   // signing day is the first week of December
function classHtml(l, year) {
  const top = l.filter(p => p.stars >= 4), rest = l.filter(p => p.stars < 4), home = l.filter(p => p.home).length;
  const line = p => [posOf(p.pos), feet(p.tall), p.lbs && p.lbs + ' lbs'].filter(Boolean).join(', ');
  return `<div class="stats three">${[[l.length, early(year) ? 'Committed' : 'Signed'], [top.length, 'Four stars or better'], [home, 'From Alabama']].map(([a, b]) => `<div class="c"><span class="num">${a}</span><span class="soft">${b}</span></div>`).join('')}</div>
    ${top.length ? `<div class="sect"><h2>The headliners</h2></div><div class="heads">${top.map(p => `<section class="hd4"><span class="num">${esc(p.pos)}</span><span class="big">${esc(p.name)}</span><span>${rated(p.stars)}${p.rank && !p.juco ? ` No. ${p.rank} in the country` : p.juco ? ` No. ${p.rank} junior college player` : ''}</span><span>${esc(line(p).replace(/^[^,]+, /, ''))}<br>${esc(p.town)}</span></section>`).join('')}</div>` : ''}
    ${rest.length ? `<div class="sect"><h2>The rest of the class</h2></div><ul class="rows">${rest.map(p => `<li><div class="gr sg"><span class="num ps">${esc(p.pos)}</span><span class="nm"><b>${esc(p.name)}</b><small>${esc(line(p))}</small></span><span class="nm r"><small>${esc(p.town)}${p.juco ? ', junior college' : ''}</small></span>${rated(p.stars)}</div></li>`).join('')}</ul>` : ''}`;
}
function portalHtml(m, ph) {
  const r = m.rivals || [], b = m.best || [], inn = group('Coming in', 'Newest first', m.in, 'in'), out = group(ph === 'after' ? 'Left' : 'Going', 'Newest first', m.out, 'out');
  return `<div class="stats three">${[[m.out.length, ph === 'after' ? 'Left' : 'Going'], [m.in.length, 'Coming in'], [m.kept.length, 'Said they\'re staying']].map(([a, l]) => `<div class="c"><span class="num">${a}</span><span class="soft">${l}</span></div>`).join('')}</div>
    ${inn}${out}${ph === 'after' ? '' : group('Staying', 'Re-signed for ' + m.year, m.kept, 'kept')}<div id="ptalk" hidden></div>
    <div class="grid" style="padding:0;margin:0;max-width:none">${b.length ? `<section class="c wide" style="--w:7;animation:none"><h2>Best still out there</h2><p class="soft">${m.total ? `${m.total.toLocaleString('en-US')} players have put their name in` : ''}</p><div class="men">${b.slice(0, 8).map(p => `<div class="man bt">${crest(p.fromId, 44)}<span><b>${esc(p.name)}</b><small>${esc(posOf(p.pos))}, leaving ${esc(p.from)}</small></span>${rated(p.stars)}</div>`).join('')}</div></section>` : ''}
    ${r.length ? `<section class="c wide" style="--w:5;animation:none"><h2>The rivals</h2><table class="tbl"><thead><tr><th></th><th>Going</th><th>Coming</th></tr></thead><tbody>${[{ team: 'Alabama', id: 333, out: m.out.length, in: m.in.length, me: 1 }, ...r].map(x => `<tr class="${x.me ? 'me' : ''}"><td>${crest(x.id, 34)}${esc(x.team)}</td><td>${x.out}</td><td>${x.in}</td></tr>`).join('')}</tbody></table></section>` : ''}</div>`;
}
async function rosterTab(my) {
  if (!document.getElementById('rt')) page('<div class="wrap soft"><p>Loading…</p></div>'); const y = scrollY, m = await getMoves(); if (my !== gen) return;
  const ph = phase(m), w = m?.window, next = m && ph === 'after' && m.next || [], cls = m?.class || [], cy = m?.year, name = y => next.length ? `${y}` : `Class of ${y}`;
  const parts = [m && ph !== 'off' && ['portal', 'Portal'], cls.length && ['class', name(cy)], next.length && ['next', name(cy + 1)], ['men', 'Players']].filter(Boolean); if (ph === 'after') parts.sort((a, b) => (a[0] === 'portal') - (b[0] === 'portal'));
  const part = parts.some(p => p[0] === rosterPart) ? rosterPart : parts[0][0], n = w && (ph === 'before' ? days8(w[0]) : days8(w[1]) + 1);
  const say = ph === 'before' ? `<div class="cd"><span class="num">${n}</span><p>${n === 1 ? 'day' : 'days'} until the<br>portal opens<br><b>${on8(w[0])}</b></p></div>` : ph === 'open' ? `<p class="k">The portal is open</p><div class="cd"><span class="num">${n}</span><p>${n === 1 ? 'day left' : 'days left'}<br><b>Closes ${on8(w[1])}</b></p></div>` : ph === 'now' ? '<h1 class="big">The portal</h1>' : cls.length ? `<h1 class="big">The class<br>of ${cy}</h1><p>${cls.length} ${early(cy) ? 'committed so far' : 'signed with Alabama'}.</p>` : '<h1 class="big">The roster</h1>';
  page(`<section class="hero split chair"><div class="l">${say}</div><div class="p">${pic('desk', '52% 56%')}</div></section><div class="wrap" id="rt" style="padding-top:26px">${parts.length > 1 ? `<div class="seg" role="group" aria-label="Roster pages">${parts.map(([k, l]) => `<button data-a="rp" data-v="${k}" aria-pressed="${part === k}">${l}</button>`).join('')}</div>` : ''}<div id="rb" style="display:grid;gap:22px">${part === 'portal' ? portalHtml(m, ph) : part === 'class' ? classHtml(cls, cy) : part === 'next' ? classHtml(next, cy + 1) : '<p class="soft">Loading…</p>'}</div>${m && part !== 'men' ? `<p class="soft fine">Checked ${new Date(m.at).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. ${part === 'portal' ? '"Reported" means the papers have it before the portal does. ' : ''}From College Football Data.</p>` : ''}</div>`, true);
  if (y > 200) scrollTo(0, y); const rb = document.getElementById('rb');
  if (part === 'men') try {
    const l0 = await TD('roster')(); if (my !== gen) return; roster = l0; const S = [['offense', 'Offense'], ['defense', 'Defense'], ['specialTeam', 'Kickers']], l = l0.filter(a => a.side === rosterSide).sort((a, b) => (!!b.photo - !!a.photo) || (+a.no || 99) - (+b.no || 99));
    rb.innerHTML = `<div class="chips">${S.map(([k, t]) => `<button data-a="rs" data-v="${k}" aria-pressed="${k === rosterSide}">${t}</button>`).join('')}</div><div class="faces">${l.map(a => `<button class="fc" data-a="man" data-v="${a.id}"><span class="ph" style="display:block"><span class="num">${esc(a.no)}</span>${a.photo ? `<img src="${esc(small(a.photo, 340))}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span><span class="bd" style="display:block"><b>${esc(a.name)}</b><small>${esc(cap(a.posName || a.pos))}</small></span></button>`).join('')}</div>`;
  } catch { if (my === gen) rb.innerHTML = '<p class="soft">The roster isn\'t answering. Try again in a minute.</p>'; }
  // Headlines go through the same spoiler rules as the News tab.
  if (part === 'portal' && !(stale() && !unseen().length)) newsData().then(d => { if (my !== gen) return; const l = News.allowed(News.pool(d.espn, d.feeds), News.cutoff(isDad() ? unseen() : [])).filter(i => i.kind === 'read' && /\bportal\b|re-?sign|\btransfers?\b/i.test(i.title)).slice(0, 5); if (l.length) fill('ptalk', `<div id="ptalk" style="display:grid;gap:14px"><div class="sect"><h2>What they're writing</h2><button class="link" data-a="tab" data-v="news">All the news</button></div><ul class="rows">${l.map(i => `<li><a class="gr hl" href="${esc(i.url)}" target="_blank" rel="noopener"><b>${esc(i.title)}</b><small>${esc(i.source)}, ${ago(i.at)}</small></a></li>`).join('')}</ul></div>`); }).catch(() => {});
}

/* ---------- team ---------- */
let teamTab = 'season';
on('tt', k => { teamTab = k; if (stale()) return go('team'); ++gen; team(gen); }); 
const hat = t => { const g = unseen()[0], l = t === 'season' ? sched.games.slice(0, sched.games.indexOf(g)).filter(x => x.done) : []; return `<section class="c hat" style="animation:none"><div class="hb"><span><h2>Under the hat</h2><p class="soft">${l.length ? 'The rest of this page' : 'This'} opens when you finish ${esc(vs(g))}.</p></span><button class="btn" data-a="open" data-v="${g.id}">Watch the game</button></div></section>${l.length ? seasonHtml(l, `The ${sched.year} season`, '', `Every game before ${esc(short(g.opp))}`) : ''}`; };
// Only games he has already seen: everything here comes before the first covered one.
const seasonHtml = (l, t, mid = '', sub = 'Winning margin, game by game') => `<section class="c" style="animation:none"><div style="display:flex;justify-content:space-between;align-items:end"><div><h2>${t}</h2><p class="soft">${sub}</p></div><span class="num rec">${rec(l)}</span></div>${l.length ? season(l) : ''}</section>${mid}<h2>Every game</h2><ul class="rows">${l.slice().reverse().map(g => row(g, 'box')).join('')}</ul>`;
const row = (g, act) => { const w = g.us > g.them; return `<li><button class="gr" data-a="${act}" data-v="${g.id}"><span class="d">${day(g, { month: 'short' })}<b class="num">${day(g, { day: 'numeric' })}</b></span><span class="o big">${g.home || g.neutral ? '' : 'at '}${esc(short(g.opp))}${g.name ? `<small>${esc(g.name)}</small>` : ''}</span><span class="p num">${g.us}<i>–${g.them}</i></span><span class="wl num ${w ? '' : 'l'}">${w ? 'W' : 'L'}</span></button></li>`; };
const bracketHtml = b => { const R = ['', 'First round', 'Quarterfinals', 'Semifinals', 'Championship']; return `<div class="brk">${[1, 2, 3, 4].map(r => [r, b.filter(x => x.round === r)]).filter(x => x[1].length).map(([r, l]) => `<div><h3>${R[r]}</h3>${l.map(x => `<div class="mt">${x.teams.map(t => `<p class="${x.teams.some(y => y.won) && !t.won ? 'out' : ''}">${t.logo && t.id !== '-1' && t.id !== '-2' ? `<img src="${esc(small(https(t.logo), 60))}" alt="" onerror="this.style.visibility='hidden'">` : '<span></span>'}<span>${t.seed ? t.seed + ' ' : ''}${esc(t.name)}</span><span class="num">${esc(t.score)}</span></p>`).join('')}<small>${x.state === 'pre' ? `${new Date(x.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}${x.tv ? ', ' + esc(x.tv) : ''}` : x.state === 'in' ? 'On now' : 'Final'}</small></div>`).join('')}</div>`).join('')}</div>`; };
async function team(my) {
  if (!sched || (teamTab === 'season' || teamTab === 'sec') && stale() && !unseen().length) return feedDown();
  const T = [['season', 'Season'], ['schedule', 'Schedule'], ['sec', 'SEC'], ['nfl', 'In the NFL']], t = teamTab, shut = locked() && (t === 'season' || t === 'sec'), y = scrollY;
  const show = h => { if (my === gen) document.getElementById('tb').innerHTML = h; };
  page(`<div class="wrap"><h1 class="big" style="font-weight:800;letter-spacing:0;font-size:clamp(58px,8vw,104px);line-height:.86">Crimson Tide</h1><div class="seg" role="group" aria-label="Team pages">${T.map(([k, l]) => `<button data-a="tt" data-v="${k}" aria-pressed="${t === k}">${l}</button>`).join('')}</div><div id="tb" style="display:grid;gap:26px">${shut ? hat(t) : '<p class="soft">Loading…</p>'}</div></div>`);
  if (y > 200) scrollTo(0, 0); if (shut) return;
  try {
    if (t === 'season') {
      const done = sched.games.filter(g => g.done);
      show(seasonHtml(done, `The ${sched.year} season`, '<div class="stats" id="nums" hidden></div>'));
      try {
        const cats = (await get(`/teams/${BAMA}/statistics?season=${sched.year}`)).results.stats.categories, f = (c, n) => cats.find(x => x.name === c)?.stats.find(x => x.name === n)?.displayValue;
        fill('nums', `<div class="stats">${[['Points a game', f('scoring', 'totalPointsPerGame')], ['Passing yards a game', f('passing', 'netPassingYardsPerGame')], ['Rushing yards a game', f('rushing', 'rushingYardsPerGame')], ['Third downs made', f('miscellaneous', 'thirdDownConvPct') && Math.round(f('miscellaneous', 'thirdDownConvPct')) + '%'], ['Sacks', f('defensive', 'sacks')], ['Interceptions', f('defensiveInterceptions', 'interceptions')]].filter(x => x[1]).map(([l, v]) => `<div class="c"><span class="num">${esc(v)}</span><span class="soft">${l}</span></div>`).join('')}</div>`);
      } catch { fill('nums'); }
    } else if (t === 'schedule') {
      const s = await file('schedule-2027'), up = sched.games.filter(g => !started(g) && !g.off && !(locked() && earned(g))), l = up.length ? up.map(g => ({ ...g, ha: g.home ? 'home' : 'away', city: title(g) })) : await window.TideData.nextSeason(2027, s).catch(() => s.map(g => ({ ...g, tbd: true })));
      if (!l.some(g => until(g) >= 0)) return show('<h2>Next season</h2><p class="soft">The new schedule isn\'t out yet. It shows up here once it is.</p>');
      actions.ics = (_, b) => { if (SAVED) { b.textContent = 'Works in the real app'; return; } const u = URL.createObjectURL(new Blob([window.TideData.ics(l)], { type: 'text/calendar' })), a = document.createElement('a'); a.href = u; a.download = 'Alabama football.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
      show(`<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><h2>${up.length ? 'Still to come' : 'The 2027 season'}</h2><button class="btn" data-a="ics">Add to my calendar</button></div><ul class="rows">${l.map(g => { const h = g.ha === 'home'; return `<li><div class="gr" ${h ? '' : 'style="background:var(--fill)"'}><span class="d">${day(g, { month: 'short' })}<b class="num">${day(g, { day: 'numeric' })}</b></span><span class="o big">${h ? '' : 'at '}${esc(g.opp)}<small>${esc(g.city)}${g.tbd ? '' : `, ${time(g)}`}${g.tv ? ' on ' + esc(g.tv) : ''}</small></span><img src="${esc(small(`https://a.espncdn.com/i/teamlogos/ncaa/500/${g.espnId || g.oid}.png`, 120))}" alt="" style="width:56px;height:56px;object-fit:contain" onerror="this.style.visibility='hidden'"><span class="soft">${h ? 'Home' : 'Away'}</span></div></li>`; }).join('')}</ul>${l.every(g => g.tbd) ? '<p class="soft">Times and channels show up here as the networks announce them.</p>' : ''}`);
    } else if (t === 'sec') {
      const [s, p] = await Promise.all([TD('sec')(true), TD('polls')(true).catch(() => [])]), post = [11, 0].includes(new Date().getMonth()) ? await TD('bracket')(sched.year, true).catch(() => []) : [];
      show(`${post.length ? `<section class="c" style="animation:none"><h2>The playoff</h2>${bracketHtml(post)}</section>` : ''}<div class="grid" style="padding:0;margin:0;max-width:none"><section class="c wide" style="--w:7;animation:none"><h2>SEC standings${sched.year ? `, ${sched.year}` : ''}</h2><table class="tbl"><thead><tr><th></th><th>SEC</th><th>Overall</th></tr></thead><tbody>${s.map(x => `<tr class="${x.id === BAMA ? 'me' : ''}"><td><img src="${esc(small(https(x.logo), 80))}" alt="" onerror="this.style.visibility='hidden'">${esc(x.team)}</td><td>${esc(x.conf)}</td><td>${esc(x.all)}</td></tr>`).join('')}</tbody></table></section>${p.slice(0, 1).map(q => `<section class="c wide" style="--w:5;animation:none"><h2>${esc(q.name)}</h2><p class="soft">${esc(q.week)}</p><table class="tbl"><tbody>${q.ranks.slice(0, 15).map(x => `<tr class="${x.id === BAMA ? 'me' : ''}"><td><span class="num" style="font-size:28px;width:34px;flex:none">${x.n}</span>${esc(x.team)}</td><td>${esc(x.rec)}</td></tr>`).join('')}</tbody></table></section>`).join('')}</div>`);
    } else {
      const nfl = s => {
        const by = {}, seen = new Set(s.stars.map(m => m.id)); s.men.filter(m => !seen.has(m.id)).forEach(m => (by[m.teamName] ||= []).push(m));
        show(`<div class="grid" style="padding:0;margin:0;max-width:none">${s.stars.length ? `<section class="c wide" style="--w:12;animation:none"><h2>${cap(s.label || 'week ' + s.week)}, best days first</h2><div class="men">${s.stars.map(man).join('')}</div></section>` : ''}${Object.keys(by).length ? `<section class="c wide" style="--w:12;animation:none"><h2>Also in the league</h2><div class="men" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:4px 34px">${Object.keys(by).sort().flatMap(k => by[k]).map(man).join('')}</div></section>` : ''}</div>`);
      };
      // Up at once from the list on hand. The full check is 32 team rosters, so it runs behind and only redraws if someone moved.
      const a = await TD('tideSunday')(); nfl(a);
      if (!SAVED) TD('tideSunday')(true).then(b => { if (my === gen && JSON.stringify([a.men, a.stars]) !== JSON.stringify([b.men, b.stars])) nfl(b); }).catch(() => {});
    }
  } catch { show('<p class="soft">That page isn\'t answering. Try again in a minute.</p>'); }
}
let roster = []; const cap = s => s.replace(/^./, c => c.toUpperCase());
on('man', id => { const a = roster.find(x => String(x.id) === id); if (a) modal(`<div style="background:var(--mesh),var(--crimson);color:#fff;display:grid;grid-template-columns:auto 1fr;align-items:end;padding:24px 28px 0;gap:0 10px;position:relative"><span class="big" style="font-size:44px;display:block;grid-column:1/-1;padding-right:54px">${esc(a.name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '').split(' ').pop())}</span><span class="num" style="font-size:clamp(120px,34vw,190px);display:block;margin-top:14px;padding-bottom:26px">${esc(a.no)}</span>${a.photo ? `<img src="${esc(small(a.photo, 700))}" alt="" style="width:100%;max-height:290px;object-fit:contain;object-position:50% 100%">` : ''}<button class="rnd" style="position:absolute;right:16px;top:16px;background:#ffffff26" data-a="close" aria-label="Close">${icon('close')}</button></div><div class="form"><h2>${esc(a.name)}</h2><p class="soft">${esc([cap(a.posName || a.pos), a.year, a.size].filter(Boolean).join(', '))}${a.from ? `<br>From ${esc(a.from)}` : ''}</p></div>`); });

/* ---------- one finished game ---------- */
const evOf = s => { const c = s.header.competitions[0], me = c.competitors.find(x => String(x.id) === BAMA), op = c.competitors.find(x => x !== me); return { id: String(s.header.id), date: c.date, opp: op.team.location, abbr: op.team.abbreviation, home: me.homeAway === 'home', neutral: !!c.neutralSite, us: +me.score, them: +op.score, name: gameName(s.header.gameNote || c.notes?.[0]?.headline), done: true }; };
const build = s => { const g = M.prepare(E.build(s)), c = s.header.competitions[0].competitors.find(x => String(x.id) !== BAMA); g.men = Say.men(s); g.color = '#' + (c?.team.color || '555555'); return g; };
function stars(s) {
  const t = (s.boxscore?.players || []).find(x => String(x.team.id) === BAMA); if (!t) return [];
  const best = (n, f) => { const k = t.statistics.find(x => x.name === n), L = k?.labels || [], l = (k?.athletes || []).map(a => ({ a: a.athlete, v: Object.fromEntries(L.map((x, i) => [x, a.stats[i]])) })).sort((x, y) => (parseFloat(y.v.YDS) || 0) - (parseFloat(x.v.YDS) || 0))[0]; return l && f(l); }, n = (v, w) => +v ? `${v} ${w}${+v === 1 ? '' : 's'}` : '';
  return [best('passing', ({ a, v }) => [a.displayName, a.jersey, [`${v.YDS} yards`, n(v.TD, 'touchdown')].filter(Boolean).join(', '), `${v['C/ATT'].replace('/', ' of ')}, ${+v.INT ? n(v.INT, 'interception') : 'no interceptions'}`]), best('receiving', ({ a, v }) => [a.displayName, a.jersey, `${v.YDS} yards on ${n(v.REC, 'catch').replace('catchs', 'catches')}`, [n(v.TD, 'touchdown'), v.LONG && `longest went ${v.LONG}`].filter(Boolean).join(', ')]), best('rushing', ({ a, v }) => [a.displayName, a.jersey, `${v.YDS} yards rushing`, [n(v.TD, 'touchdown'), n(v.CAR, 'carry').replace('carrys', 'carries')].filter(Boolean).join(', ')])].filter(Boolean);
}
on('box', id => box(id));
async function box(id, pull1) {
  stopGame(); view = 'box'; const my = ++gen; tab = tab === 'watch' || tab === 'today' ? tab : 'team'; page('<div class="wrap soft"><p>Loading…</p></div>'); scrollTo(0, 0); pull(id);
  let s, g; try { s = await get('/summary?event=' + id); g = build(s); } catch { return my === gen && feedDown(); } if (my !== gen) return;
  const ev = sched?.games.find(x => x.id === id) || evOf(s), win = ev.us > ev.them, mineGame = sched?.games.some(x => x.id === id), J = stars(s), clips = News.fromGame(s).filter(c => c.video);
  const c = s.header.competitions[0].competitors, op = c.find(x => String(x.id) !== BAMA), st = i => Object.fromEntries((s.boxscore?.teams || []).find(t => String(t.team.id) === String(i))?.statistics.map(x => [x.name, x.displayValue]) || []), a = st(BAMA), b = st(op.id), cmp = [['totalYards', 'Total yards'], ['netPassingYards', 'Passing yards'], ['rushingYards', 'Rushing yards'], ['firstDowns', 'First downs'], ['turnovers', 'Turnovers']].filter(r => a[r[0]] != null && b[r[0]] != null);
  const doc = new DOMParser().parseFromString((s.article?.story || '').replace(/ -- — /g, ' — ').replace(/<\/p>/g, '\n\n'), 'text/html'), story = doc.body.textContent.split(/\n\s*\n/).map(x => x.trim()).filter(x => x && !/^_+$/.test(x)), pk = mineGame ? picksResult(ev, g, 4) : '';
  actions.story = () => modal(`<div class="form">${top(esc(s.article.headline))}<div class="read">${story.map(p => `<p>${esc(p)}</p>`).join('')}</div></div>`); actions.clip = v => { News.hush(); const k = clips.find(x => x.id === v); modal(`<video controls autoplay playsinline src="${esc(k.video)}" poster="${esc(k.pic)}"></video><p>${esc(k.title)}</p>`, 'vid'); const d = dlg.querySelector('video'); d.addEventListener('error', () => { d.outerHTML = `<div class="nov" style="aspect-ratio:16/9"><p>${SAVED ? 'Clips play in the real app, not in this preview.' : 'This clip won\'t play right now.'}</p></div>`; }, { once: true }); };
  actions.cover = () => sure('Cover the score again?', `${esc(vs(ev))} goes back under the hat, along with the news and stats, until you finish it.`, 'Cover it', 'Never mind', () => { const x = G(id); delete x.status; delete x.seenAt; delete x.kicked; x.pos = -1; delete x.id; saveGames(); go('today'); });
  page(`<section class="hero split"><div class="l"><p class="k">Final, ${esc(ev.name || day(ev, { month: 'long', day: 'numeric', year: 'numeric' }))}</p>${board(ev.opp, ev.us, ev.them, { pull: pull1 })}<p style="margin-top:26px">${pull1 ? win ? 'Roll Tide! ' : 'That one hurts. ' : ''}${day(ev, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}.</p><div class="row"><button class="btn w" data-a="browse" data-v="${id}">See it play by play</button>${!isDad() && mineGame ? `<button class="quiet" data-a="open" data-v="${id}">Leave messages</button>` : ''}</div></div><div class="p">${win ? pic('us', '64% 40%') : pic('fence', '50% 58%')}</div></section>
    <div class="grid"><section class="c wide" style="--w:${pk ? 8 : 12};--i:0"><h2>How it happened</h2>${g.plays.length ? flow(g, ev.opp) : ''}<p class="say" id="say" aria-live="polite">Tap any score to see the play.</p></section>${pk}
    ${J.length ? `<div class="js" style="--n:${J.length}"><h2 style="grid-column:1/-1;margin-top:14px">Players of the game</h2>${J.map(x => jersey(...x)).join('')}</div>` : ''}
    ${clips.length ? `<section style="grid-column:1/-1;min-width:0"><h2 style="margin:14px 0 16px">Watch the highlights</h2><div class="clips">${clips.slice(0, 14).map(k => `<button class="clip" data-a="clip" data-v="${esc(k.id)}"><span class="ph"><img src="${esc(k.pic)}" alt="" loading="lazy" onerror="this.remove()"><span class="pl">${icon('play1')}</span></span><b>${esc(k.title)}</b></button>`).join('')}</div></section>` : ''}
    ${cmp.length ? `<section class="c wide" style="--w:${story.length ? 6 : 12}"><h2>By the numbers</h2><div class="cmp">${cmp.map(([k, t]) => `<div><b class="num">${esc(a[k])}</b><span class="soft">${t}</span><b class="num">${esc(b[k])}</b><i><u class="a" style="flex:${+a[k] || .01}"></u><u style="flex:${+b[k] || .01}"></u></i></div>`).join('')}</div></section>` : ''}
    ${story.length ? `<button class="c wide tap" style="--w:6" data-a="story"><span class="k">The write-up</span><h2>${esc(s.article.headline)}</h2><p class="soft">${esc(story[0].slice(0, 320))}${story[0].length > 320 ? '…' : ''}</p><span class="foot">Read the whole story</span></button>` : ''}</div>${isDad() && mineGame ? '<p class="bill"><button class="link" data-a="cover">Cover the score again</button></p>' : ''}`, true);
  scrollTo(0, 0); focusMain();
}

/* ---------- dad: choose a game ---------- */
const ptoday = () => PLAYS[Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) % PLAYS.length], px = y => 60 + y * 10;
// The play, drawn on a hundred yards: a pass arcs, a run weaves, a kick sails, a stop hits a wall.
function chart(p, live) {
  const a = px(p.f), b = px(p.t), d = b - a, h = p.k === 'kick' ? 150 : p.k === 'pass' ? Math.min(150, 40 + d * .3) : 0;
  const path = h ? `M${a} 150Q${a + d / 2} ${150 - h * 1.7} ${b} 150` : p.k === 'run' ? `M${a} 170C${a + d * .3} 60 ${a + d * .55} 220 ${b} 100` : `M${a} 150H${b}`;
  const end = p.k === 'stop' ? `<path class="wall" d="M${b + 14} 96v108"/>` : `<circle class="at" cx="${b}" cy="${p.k === 'run' ? 100 : 150}" r="13"/>`;
  return `<svg class="pf ${live ? 'live' : ''}" viewBox="0 0 1180 300" aria-hidden="true"><path class="ez" d="M-20 -400h80V1500H-20zM1060 -400h140V1500h-140z"/><path class="yl" d="${Array.from({ length: 21 }, (_, i) => `M${60 + i * 50} ${i % 2 ? '112v76' : '-400v1900'}`).join('')}"/><path class="tr" pathLength="1" d="${path}"/><circle class="st" cx="${a}" cy="${p.k === 'run' ? 170 : 150}" r="9"/>${end}</svg>`;
}
const poster = p => `<button class="pl2" data-a="play" data-v="${p.id}">${chart(p)}<span class="big">${esc(p.n)}</span><span class="who">${esc(p.o)}, ${p.y.slice(-4)}</span></button>`;
const tube = (v, n) => `<iframe src="https://www.youtube-nocookie.com/embed/${v}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${esc(n)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
let reel = null; // the play on screen, and which of its videos we're on
function roll() {
  const { p, n } = reel, v = p.yt[n], scr = dlg.querySelector('.scr'), say = t => { scr.innerHTML = `${chart(p, true)}<p>${t}</p>`; };
  if (SAVED) return say('The video plays right here in the real app.'); if (!navigator.onLine) return say('The video needs Wi-Fi.'); if (!v) return say('This one won\'t play in here. Try Open in YouTube.');
  scr.innerHTML = tube(v, p.n); const f = scr.firstChild; f.addEventListener('load', () => f.contentWindow?.postMessage('{"event":"listening","id":1}', '*'));
}
// YouTube says when a video is gone or can't play here; move on to the next copy of it.
addEventListener('message', e => {
  if (!reel || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || e.source !== dlg.querySelector('.scr iframe')?.contentWindow) return;
  let m; try { m = JSON.parse(e.data); } catch { return; } if (m.event === 'onError') { reel.n++; roll(); }
});
dlg.addEventListener('close', () => { reel = null; });
on('play', id => {
  News.hush(); const i = PLAYS.findIndex(p => p.id === id), p = PLAYS[i], next = PLAYS[(i + 1) % PLAYS.length];
  modal(`<div class="scr"></div><div class="tell"><div class="hd"><h2 class="big">${esc(p.n)}</h2><button class="rnd" data-a="close" aria-label="Close">${icon('close')}</button></div><p class="k">${esc(p.o)}, ${p.y}</p><p>${esc(p.s)}</p><div class="row"><button class="btn w" data-a="play" data-v="${next.id}">Next play</button>${p.g && view !== 'gift' ? `<button class="quiet" data-a="whole" data-v="${p.g}">The whole game</button>` : ''}${view === 'gift' || locked() ? '' : `<a class="quiet yt" href="https://www.youtube.com/watch?v=${p.yt[0]}" target="_blank" rel="noopener">Open in YouTube</a>`}</div></div>`, 'vid tale');
  reel = { p, n: 0 }; roll(); dlg.scrollTop = 0;
});
on('whole', id => { dlg.close(); actions.box(id); });
function watchList() {
  if (!sched) return feedDown();
  const u = unseen().filter((x, i) => !i || !earned(x)), g = u[0], old = sched.games.filter(x => x.done && G(x.id).status === 'seen').reverse(), mid = g && G(g.id).status === 'watching';
  const p = ptoday();
  page(`${g ? `<section class="hero full shade">${pic('lights', '50% 40%')}<p class="k">On your recorder</p>${board(g.opp, 0, 0, { hide: true })}<p style="margin-top:22px">${esc(title(g))}, ${day(g)}</p><div class="row"><button class="btn w" data-a="open" data-v="${g.id}">${mid ? 'Keep watching' : 'Start watching'}</button><button class="quiet" data-a="howwatch">How it works</button></div></section>`
    : `<section class="hero full shade potd">${pic('lights', '50% 40%')}<p class="k">Play of the day</p><h1 class="big">${esc(p.n)}</h1><p>${esc(p.o)}, ${p.y}</p><div class="row"><button class="btn w" data-a="play" data-v="${p.id}">${icon('play1')} Watch it</button></div></section>`}
    <div class="wrap" style="padding-top:26px">${u.length > 1 ? `<h2>Up after that</h2><ul class="rows">${u.slice(1).map(x => `<li><div class="gr"><span class="d">${day(x, { month: 'short' })}<b class="num">${day(x, { day: 'numeric' })}</b></span><span class="o big">${esc(short(x.opp))}</span><span class="hid" role="img" aria-label="Score covered"></span></div></li>`).join('')}</ul>` : ''}
    <div class="sect"><h2>The plays</h2><span class="soft">Tap one to watch it</span></div><div class="plays">${PLAYS.map(poster).join('')}</div>${old.length ? `<div class="sect"><h2>This season</h2><span class="soft">Tap a game for its highlights</span></div><ul class="rows">${old.map(x => row(x, 'box')).join('')}</ul>` : ''}</div>`, true);
}
on('howwatch', () => modal(`<div class="form">${top('How it works')}<p><b>Watch your recording like you always do.</b> Pause it, back it up, skip every commercial.</p><p><b>When you feel like it, look at the clock on your TV.</b> If it's at the time on the button, or past it, tap. You'll get the score and anything ${esc(cfg.other)} said about what you just watched.</p><button class="btn" data-a="close">Got it</button></div>`));

/* ---------- dad: match the clock ---------- */
let W = null, wake = null, fq = 0;
function stopGame() { if (W) { clearTimeout(W.timer); clearInterval(W.poll); W = null; } over.innerHTML = ''; document.body.classList.remove('game'); if (wake) { wake.release().catch(() => {}); wake = null; } }
async function keepAwake() { if (document.querySelector('.wrapd:not(.go1)')) return; try { const l = await navigator.wakeLock.request('screen'); if (!W && view !== 'gift') return l.release(); wake?.release().catch(() => {}); wake = l; } catch {} }
async function openGame(id, browse) {
  stopGame(); view = 'game'; const my = ++gen; document.body.className = 'game'; app.innerHTML = '<div class="gm" style="place-items:center;grid-template-rows:1fr"><p style="font-size:22px">Getting the game ready…</p></div>'; scrollTo(0, 0);
  let s, g; try { s = await get('/summary?event=' + id); g = build(s); } catch { view = null; return my === gen && feedDown(); } await pull(id); if (my !== gen) return;
  const ev = sched?.games.find(x => x.id === id) || evOf(s), st = browse ? { pos: g.plays.length - 1 } : G(id);
  if (!g.plays.length) { document.body.className = ''; return page(`<div class="wrap narrow"><h1>${ev.done ? 'No play-by-play for this one' : 'It hasn\'t kicked off yet'}</h1><p class="soft">${ev.done ? 'The feed doesn\'t have the plays.' : 'Come back when your recording is ready.'}</p><div><button class="btn" data-a="tab" data-v="today">Back</button></div></div>`); }
  if (!browse) {
    if (st.status !== 'seen') st.status = 'watching';
    if (st.id) { const i = g.plays.findIndex(p => p.id === st.id); if (i >= 0) st.pos = i; }
    if (st.pos == null || st.pos >= g.plays.length) Object.assign(st, M.start(Date.now())); st.at ||= Date.now(); saveGames();
  }
  W = { id, g, st, ev, browse, show: browse ? 0 : st.pos, mode: browse ? 'browse' : 'wait', next: null, queue: [] }; offer();
  if (!browse) W.poll = setInterval(async () => {
    const me = W; await pull(id); if (W !== me) return;
    if (!me.g.final) try { const n = build(await get('/summary?event=' + id)); if (W !== me) return; if (n.plays.length >= me.g.plays.length) { const at = me.g.plays[st.pos]?.id, i = n.plays.findIndex(p => p.id === at); me.g = n; if (st.pos >= 0 && i >= 0) { const d = i - st.pos; st.pos = i; me.show += d; me.queue = me.queue.map(x => x + d); } offer(); } } catch {}
    if (me.mode === 'wait') drawGame();
  }, 20000);
  keepAwake(); browse ? drawGame() : cue(st.pos);
}
on('browse', id => openGame(id, true));
// The next clock time on offer. Once shown it stays put, even while a live game is still adding plays.
function offer() {
  if (W.browse) return; const P = W.g.plays, k = W.next && P.findIndex(p => p.id === W.next.id);
  if (W.next && k > W.st.pos) { W.next.i = k; return; }
  const n = M.next(M.stops(W.g), W.st.pos); W.next = n && { ...n, id: P[n.i].id };
}
const Q = q => q > 4 ? q > 5 ? `${q - 4}OT` : 'OT' : ['', '1st', '2nd', '3rd', '4th'][q], stamp = p => p.q > 4 ? Q(p.q) : p.c === 0 ? `the end of the ${Q(p.q)}` : `${Q(p.q)}, ${M.mmss(p.c)}`;
const clockOf = s => s.over ? 'the end of the game' : s.ot ? 'the end of that possession' : s.end ? s.q === 2 ? 'halftime' : `the end of the ${Q(s.q)}` : `${Q(s.q)}, ${M.mmss(s.c)}`;
// A plain tap gets three seconds to take it back. One that comes too soon gets a question instead, and a yes goes straight through.
function catchUp(to, name) { clearTimeout(W.timer); W.since = Date.now(); W.to = to; W.name = name; W.mode = !SAVED && M.check(W.g, W.st, to, Date.now()).ask ? 'ask' : 'catch'; drawGame(); if (W.mode === 'catch') W.timer = setTimeout(reveal, M.UNDO_MS); }
on('tap', () => { if (!W || W.mode !== 'wait' || !W.next) return; catchUp(W.next.i, clockOf(W.next)); });
// The big button changes meaning after a tap. A second tap of the same press must not answer the question or cancel.
const bounce = () => Date.now() - W.since < 700;
on('askyes', () => W?.mode === 'ask' && !bounce() && reveal()); on('notyet', () => { if (!W || bounce()) return; clearTimeout(W.timer); W.mode = 'wait'; drawGame(); });
function reveal() {
  const { g, st, id } = W, from = st.pos, to = W.to; Object.assign(st, M.move(g, st, to, Date.now()), { kicked: true }); delete st.from; saveGames(); offer();
  const p = g.plays[to], end = g.final && to >= g.plays.length - 1; put(id, 'progress', { at: Date.now(), q: p.q, clock: M.mmss(p.c), done: end }); if (end) finish(id);
  const m = mine(id), t0 = E.truth(g, from, BAMA), t1 = E.truth(g, to, BAMA), a = m && E.grade(t0, m), b = m && E.grade(t1, m); W.settled = m ? ASK.filter(([k]) => a[k] == null && b[k] != null).map(([k, , l]) => [b[k], l, k === 'drive' ? t1[k] : side(t1[k], W.ev.opp)]) : [];
  cue(from);
}
// What's worth stopping on: messages he hasn't opened, and Alabama touchdowns since his last tap. The rest he just watched.
const bamaTd = i => { const o = Say.play(W.g, W.g.plays[i]); const us = W.g.home.id === BAMA ? 'home' : 'away'; return o.td && o.side === 'Alabama' && W.g.plays[i][us] - (W.g.plays[i - 1]?.[us] ?? 0) >= 6 && o; };
function cue(from) { const u = heard().filter(n => n.from === 'live' && (n.i > from || !W.st.got?.includes(n.id))).map(n => n.i); W.queue = [...W.g.plays.keys()].filter(i => u.includes(i) || i > from && i <= W.st.pos && bamaTd(i)); nextUp(); }
// Each message opens on its own play and stays until he moves on. With nothing to open, it rests where he said his TV was.
function nextUp() {
  const w = W, i = w.queue.shift(), td = i != null && bamaTd(i); w.since = Date.now(); w.show = i ?? w.st.pos; w.mode = w.queue.length ? 'play' : w.g.final && w.st.pos >= w.g.plays.length - 1 ? 'end' : 'wait'; drawGame();
  const then = () => { if (W !== w || i == null) return; const l = notesAt(i); if (!l.length) return nextUp(); w.since = Date.now(); w.st.got = [...new Set([...w.st.got || [], ...l.map(n => n.id)])]; saveGames(); };
  td ? touchdown(td, i, then) : then();
}
function touchdown(o, i, then) {
  const { g, ev } = W, us = g.home.id === BAMA ? 'home' : 'away', th = us === 'home' ? 'away' : 'home', a = g.plays[i - 1]?.[us] ?? 0, b = g.plays[i][us], nm = (o.man?.name || 'Alabama').replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '').split(' ').pop(); let done = false;
  over.innerHTML = `<div class="td" role="alert"><div class="w big">${[...'Touchdown'].map((l, i) => `${i === 5 ? '<i></i>' : ''}<span style="--i:${i}">${l}</span>`).join('')}</div><div class="d"><div><div class="big nm">${esc(nm)}</div><div class="num n">${esc(o.man?.no || '')}</div></div><h2>${esc(o.text.replace(/ Touchdown, Alabama!.*/, ''))}</h2><div class="num sc"><span class="roll"><b>${a}</b><b>${b}</b></span><span>${g.plays[i][th]}</span></div></div><div class="wipe"></div></div>`;
  const end = () => { if (done) return; done = true; over.innerHTML = ''; over.onclick = null; then(); }; over.onclick = end; W.timer = setTimeout(end, calm ? 2000 : 3600);
}
on('more', () => W?.mode === 'play' && !bounce() && nextUp());
on('prev', () => { if (W && W.show > 0) { W.show--; drawGame(); } }); on('fwd', () => { if (W && W.show < W.st.pos) { W.show++; drawGame(); } });
on('leave', () => W?.browse ? box(W.id) : go('today')); on('finish', () => box(W.id, true));
const heard = () => notes(W.id).map(n => ({ ...n, i: M.noteIndex(W.g, n) })).filter(n => n.i != null && n.i <= (W.mode === 'play' ? W.show : W.st.pos)), notesAt = i => heard().filter(n => n.i === i && n.from === 'live');

/* the field */
const X = y => 100 + y * 10;   // Alabama always drives left to right
const dark = c => { const n = parseInt(c.slice(1), 16); return (.3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255)) < 130 ? c : '#1b1b1d'; };
function turf(opp, color) {
  let s = '', h = ''; for (let i = 0; i < 20; i++) s += `<rect x="${100 + i * 50}" width="50" height="533" fill="${i % 2 ? 'var(--turf)' : 'var(--turf2)'}"/>`; for (let y = 0; y <= 100; y += 5) s += `<path d="M${X(y)} 0V533" stroke="#fff" stroke-opacity=".75" stroke-width="${y % 50 ? 2.4 : 4}"/>`;
  for (let y = 1; y < 100; y++) if (y % 5) for (const t of [4, 200, 318, 514]) h += `M${X(y)} ${t}v15`; s += `<path d="${h}" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>`;
  for (let y = 10; y < 100; y += 10) { const n = y > 50 ? 100 - y : y; s += `<text class="numr" x="${X(y)}" y="478" text-anchor="middle">${n}</text><text class="numr" transform="translate(${X(y)} 58) rotate(180)" text-anchor="middle">${n}</text>`; }
  const L = Math.min(480, opp.length * 48);
  return `<svg viewBox="0 0 1200 533" aria-hidden="true"><defs><radialGradient id="lamp" cx=".5" cy=".55" r=".55"><stop stop-color="#fff6d8" stop-opacity=".2"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient><radialGradient id="edge" cx=".5" cy=".5" r=".72"><stop offset=".45" stop-color="#050806" stop-opacity="0"/><stop offset="1" stop-color="#050806" stop-opacity=".78"/></radialGradient></defs><rect x="-16" y="-16" width="1232" height="565" fill="#fff" opacity=".9"/><rect width="100" height="533" fill="#9e1b32"/><rect x="1100" width="100" height="533" fill="${dark(color)}"/>${s}<text class="ez" transform="translate(80 266) rotate(-90)" text-anchor="middle" textLength="440">ALABAMA</text><text class="ez" transform="translate(1120 266) rotate(90)" text-anchor="middle" textLength="${L}" lengthAdjust="spacingAndGlyphs">${esc(opp.toUpperCase())}</text><rect x="-16" y="-16" width="1232" height="565" fill="url(#lamp)"/><rect x="-16" y="-16" width="1232" height="565" fill="url(#edge)"/></svg>`;
}
const spot = (o, off) => o && o.yardsToEndzone != null && off && o.yardsToEndzone >= 0 && o.yardsToEndzone <= 100 ? off === BAMA ? 100 - o.yardsToEndzone : o.yardsToEndzone : null;
function path(g, i) {   // where play i started and ended, in yards from Alabama's goal line
  const p = g.plays[i], o = Say.play(g, p), endTeam = p.end.team && String(p.end.team.id) || p.team; let a = spot(p.start, p.team), b = spot(p.end, endTeam); const mine1 = p.team === BAMA;
  if (o.td) b = o.side === 'Alabama' ? 101 : -1; else if (p.kind === 'fg') b = mine1 ? 103 : -3; else if (p.scoring && b == null) b = a;
  if (p.kind === 'kickoff') { a = mine1 ? 35 : 65; if (/touchback/i.test(p.text)) b = mine1 ? 100 : 0; }
  return { a: a ?? b ?? 50, b: b ?? a ?? 50, o, p };
}
function overlay(g, i) {
  if (i < 0) return { svg: '<ellipse cx="450" cy="270" rx="17" ry="11" fill="#8a4a26" stroke="#fff" stroke-width="2.500"/>', up: '', pin: '', mid: 35 };
  const { a, b, o, p } = path(g, i), d = g.drives[p.drive], tall = p.kind === 'punt' || p.kind === 'kickoff' || p.kind === 'fg', scrim = p.kind === 'run' || p.kind === 'pass', inc = scrim && o.gain === 0 && /incomplete|broken up/i.test(o.text), far = Math.abs(b - a), x1 = X(a), x2 = X(b), lo = Math.min(x1, x2), hi = Math.max(x1, x2), fwd = p.team === BAMA ? 1 : -1;
  const first = scrim && p.start.down > 0 && p.start.distance ? a + fwd * p.start.distance : null, from = scrim && d.first != null ? path(g, d.first).a : null; let past = '';
  if (from != null && d.first < i && Math.abs(a - from) > .5) { past = `<rect x="${Math.min(X(from), x1)}" y="244" width="${Math.abs(X(from) - x1)}" height="44" fill="#fff" opacity=".28"/>`; for (let k = d.first + 1; k < i; k++) { const q = g.plays[k]; if (q.kind === 'run' || q.kind === 'pass') past += `<path d="M${X(path(g, k).a)} 244v44" stroke="#fff" stroke-width="4"/>`; } }
  const peak = tall ? 178 : p.kind === 'pass' && !/sacked/.test(o.text) && far > .5 ? Math.min(176, 100 + far * 3) : far > .5 && !o.flag ? 26 : 0;
  const lab = o.flag ? 'Flag' : o.turn ? 'Picked off' : p.kind === 'fg' ? (o.fg ? 'Good' : 'No good') : inc ? 'Incomplete' : scrim ? (o.gain > 0 ? '+' + o.gain : o.gain < 0 ? '−' + -o.gain : 'No gain') : '';
  const px = Math.max(120, Math.min(1080, x2 + (peak > 30 ? (b > 90 ? -150 : b < 10 ? 150 : fwd * 74) : 0)));
  return { mid: (a + b) / 2, eye: (x2 + px) / 2, svg: `${past}${scrim || o.flag ? `<rect x="${lo}" y="244" width="${hi - lo}" height="44" fill="${o.flag ? '#ffd23c' : '#fff'}" opacity=".85"/>` : ''}${first != null && first > 0 && first < 100 ? `<path d="M${X(first)} 0V533" stroke="#ffd23c" stroke-width="7"/>` : ''}${scrim ? `<path d="M${x1} 0V533" stroke="#8fd0ff" stroke-width="6"/>` : ''}<ellipse cx="${x2}" cy="272" rx="20" ry="9" fill="#000" opacity=".4"/>${peak ? '' : `<ellipse cx="${x2}" cy="264" rx="17" ry="11" fill="#8a4a26" stroke="#fff" stroke-width="2.500"/>`}`,
    up: peak ? `<svg class="up" style="left:${lo - 30}px;width:${hi - lo + 60}px" viewBox="${lo - 30} 0 ${hi - lo + 60} 190"><path pathLength="1" d="M${x1} 188Q${(x1 + x2) / 2} ${188 - peak * 1.7} ${x2} ${p.kind === 'fg' ? 70 : 188}"/><ellipse cx="${x2}" cy="${p.kind === 'fg' ? 66 : 180}" rx="15" ry="10" fill="#8a4a26" stroke="#fff" stroke-width="2.500"/></svg>` : '',
    pin: lab ? `<span class="pin num ${/^\+|Good/.test(lab) ? '' : 'no'}" style="left:${px}px;top:${peak > 30 ? 262 : 236}px">${lab}</span>` : '' };
}
function drawGame() {
  if (!W) return; const { g, st, mode, ev } = W, i = W.show, p = g.plays[i], us = g.home.id === BAMA ? 'home' : 'away', th = us === 'home' ? 'away' : 'home', w = innerHeight < 500 ? Math.min(innerWidth, 599) : innerWidth, h1 = document.querySelector('.gm .stage') && app.querySelector('.gm')?.dataset.id === W.id;
  if (!h1) app.innerHTML = `<div class="gm" data-id="${esc(W.id)}"><header class="sb"></header><button class="x" data-a="leave" aria-label="Leave the game">${icon('close')}</button><div class="stage" role="img"><div class="plane">${turf(g[th].name, g.color)}<svg class="ov" viewBox="0 0 1200 533"></svg><div class="up1"></div></div></div><section class="call" aria-live="polite"></section><footer class="dock"></footer></div>`;
  const $ = s => app.querySelector(s), nm = w < 900 ? g[th].abbr : short(g[th].name); $('.sb').style.setProperty('--opp', g.color);
  $('.sb').innerHTML = `<div class="t"><span class="big">Alabama</span><b class="num">${p ? p[us] : 0}</b></div><div class="m">${p ? p.q > 4 ? `<b class="num">${Q(p.q)}</b>` : `<span>${w < 600 ? Q(p.q) : Q(p.q) + ' quarter'}</span><b class="num">${M.mmss(p.c)}</b>` : '<span>Kickoff</span><b class="num">15:00</b>'}</div><div class="t a"><span class="big">${esc(nm)}</span><b class="num">${p ? p[th] : 0}</b></div>`;
  const ov = overlay(g, i), z = w < 600 ? 1.3 : w < 900 ? 1.5 : Math.min(1.1, w / 1180 * .93), px = w < 600 ? (600 - Math.max(180, Math.min(1020, ov.eye ?? X(ov.mid)))) * z : w < 900 ? (600 - Math.max(280, Math.min(920, X(ov.mid)))) * 1.15 : 0, key = `${i}|${g.plays.length}`;
  if ($('.plane').dataset.k !== key) { $('.plane').dataset.k = key; $('.ov').innerHTML = ov.svg; $('.up1').innerHTML = ov.up + ov.pin; }
  const o = p && Say.play(g, p); $('.stage').setAttribute('aria-label', o ? o.text : 'The field, before kickoff');
  const msgs = p ? notesAt(i) : [], all = heard().length, set = W.settled || [];
  let k = '', h = '', sub = '', right = '';
  if (mode === 'ask') { h = `Is your TV really at ${esc(W.name)}?`; sub = 'Nothing has been shown yet.'; }
  else if (mode === 'catch') { h = `Catching up to ${esc(W.name)}`; sub = '<div class="cbar"><i></i></div>'; }
  else if (!p) { h = 'Start your recording and enjoy the game'; sub = 'When your TV gets to the time on the button, tap it.'; }
  else { k = mode === 'end' && i >= st.pos ? 'Final' : mode === 'wait' && i === st.pos ? `As of ${stamp(p)}` : (p.kind === 'kickoff' ? 'Kickoff' : Say.down(g, p.start, p.team) || ''); h = esc(o.text); }
  if (mode !== 'ask' && mode !== 'catch') {
    if (msgs.length) right = `<div class="thread">${msgs.map(n => `<div class="msg"><b>${esc(cfg.other)}</b>${esc(n.text)}${n.reply ? `<p class="re">${esc(n.reply)}</p>` : `<div class="chips">${['Ha!', 'I saw it!', 'Roll Tide'].map(r => `<button data-a="reply" data-v="${esc(n.id + '|' + r)}">${r}</button>`).join('')}</div>`}</div>`).join('')}</div>`;
    else if (set.length && mode !== 'browse') right = `<div class="msg pk">${set.map(x => `<b>${x[0] ? 'You called it, +2' : 'Your pick missed'}</b>${esc(x[1])}: ${esc(x[2])}`).join('')}</div>`;
    else if (!p && canPick(ev) && !mine(W.id)) right = `<button class="ml" data-a="picks" data-v="${W.id}">Make your picks first</button>`;
    else if (!W.browse && (DB || all) && mode !== 'play') right = `<button class="ml" data-a="thread">${icon('chat')}${all ? `Messages with ${esc(cfg.other)}` : `Message ${esc(cfg.other)}`}</button>`;
  }
  const D = $('.dock'), draw = (el, t) => { if (el.was !== t) el.innerHTML = el.was = t; };   // the refresh must not swap a button out from under his finger
  draw($('.call'), `<div>${k ? `<p class="k">${k}</p>` : ''}<h1>${h}</h1>${sub ? `<div class="soft">${sub}</div>` : ''}</div>${right || '<span></span>'}`);
  const arrows = mode === 'play' || st.pos < 1 ? '<span></span>' : `<div class="side"><button class="rd" data-a="prev" aria-label="Play before" ${i > 0 ? '' : 'disabled'}>${icon('left')}</button><button class="rd" data-a="fwd" aria-label="Play after" ${i < st.pos ? '' : 'disabled'}>${icon('right')}</button></div>`;
  draw(D, mode === 'ask' ? `<span></span><button class="go no" data-a="notyet">Not yet</button><button data-a="askyes">Yes, it is</button>` : mode === 'catch' ? '<span></span><button class="go no" data-a="notyet">Not yet</button><span></span>'
    : mode === 'play' ? `${arrows}<button class="go" data-a="more">Next</button><span></span>` : mode === 'end' ? `${arrows}<button class="go" data-a="finish">See how it happened</button><span></span>`
    : mode === 'browse' ? `<button class="rd" data-a="prev" aria-label="Play before" ${i > 0 ? '' : 'disabled'}>${icon('left')}</button><button class="go" data-a="fwd" ${i < st.pos ? '' : 'disabled'}>Next play</button><button data-a="jump">Next score</button>`
    : `${arrows}${W.next ? `<button class="go" data-a="tap">${esc(M.label(W.next))}${W.next.end || W.next.ot || W.next.over ? '' : '<small>or any time after</small>'}</button>` : '<button class="go" disabled>You\'ve caught up</button>'}<button data-a="find">Different time</button><p class="tip">No need to keep up. Check in whenever you feel like it.</p>`);
  const tall = $('.stage').clientHeight; $('.plane').style.setProperty('--cam', `translateX(${px}px) scale(${w < 900 ? z : Math.min(z, z * tall / 440)})`);
}
on('jump', () => { const P = W.g.plays, s = x => P[x].home + '|' + P[x].away; let i = W.show + 1; while (i < P.length && s(i) === s(i - 1)) i++; W.show = Math.min(i, P.length - 1); drawGame(); });
addEventListener('resize', () => W && drawGame());
document.addEventListener('keydown', e => { if (W && !dlg.open) { if (e.key === 'ArrowLeft') actions.prev(); if (e.key === 'ArrowRight') actions.fwd(); } });
on('reply', v => { const i = v.indexOf('|'); put(W.id, `notes/${v.slice(0, i)}/reply`, v.slice(i + 1)); drawGame(); });
function thread() {
  const l = heard(); modal(`<div class="form">${top(`You and ${esc(cfg.other)}`)}<div class="thread">${l.length ? l.map(n => `<p class="${n.from === 'later' ? 'me' : ''}">${esc(n.text)}<small>${esc(stamp(W.g.plays[n.i]))}${pending(W.id, n.id) ? '. Not sent yet' : ''}</small></p>${n.reply ? `<p class="me">${esc(n.reply)}</p>` : ''}`).join('') : `<span class="soft">Anything ${esc(cfg.other)} says about a play shows up here once you've seen it.</span>`}</div><label><span>Message</span><textarea id="wt" maxlength="500"></textarea></label><button class="btn" data-a="sendback">Send</button></div>`);
}
on('thread', thread); on('sendback', () => { const t = document.getElementById('wt').value.trim(); if (!t || !W) return; const p = W.g.plays[Math.max(0, W.st.pos)]; put(W.id, `notes/${uid(12)}`, { from: 'later', text: t, at: Date.now(), play: p.id }); thread(); flush().then(() => { if (W && dlg.open && document.getElementById('wt')?.value === '') thread(); }); });
on('find', () => {
  const cur = W.g.plays[W.st.pos]; fq = fq || (cur ? Math.min(cur.q, 4) : 1); const ot = cur && (cur.q > 4 || W.g.plays[W.st.pos + 1]?.q > 4);
  modal(`<div class="form">${top('What does your TV say?')}<div class="qs">${[1, 2, 3, 4].map(q => `<button data-a="fq" data-v="${q}" aria-pressed="${fq === q}">${Q(q)}</button>`).join('')}</div><h3>Minutes left</h3><p class="soft">For 7:42, tap 7.</p><div class="mins">${Array.from({ length: 15 }, (_, i) => 14 - i).map(m => `<button data-a="fm" data-v="${m}">${m}</button>`).join('')}</div><button class="btn g" data-a="fend">The game's over</button>${ot ? '<p class="soft">In overtime, use the big button.</p>' : ''}</div>`);
});
on('fq', q => { fq = +q; actions.find(); });
on('fm', m => {
  const q = fq, to = M.locate(W.g, q, +m); dlg.close();
  if (to > W.st.pos) return catchUp(to, `${Q(q)} quarter, ${m} minutes`);
  if (to < W.st.pos) { W.st.pos = to; W.st.id = W.g.plays[to]?.id; W.st.at = Date.now(); if (to < 0) delete W.st.id; W.settled = []; saveGames(); W.next = null; offer(); }
  W.show = W.st.pos; W.mode = 'wait'; drawGame();
});
on('fend', () => { if (!W.g.final) { dlg.close(); return; } const w = W; sure('Is it over on your TV?', 'This shows the final score.', 'Yes, it\'s over', 'Not yet', () => { if (W === w) { W.to = W.g.plays.length - 1; reveal(); } }); });

/* ---------- you: the sideline ---------- */
let S = null, sideTimer = null, sided = false, press = false;
addEventListener('pointerdown', () => press = true, true); ['pointerup', 'pointercancel'].forEach(x => addEventListener(x, () => setTimeout(() => { press = false; if (S?.late && view === 'side') drawSide(); }, 80), true));
const said = gid => notes(gid).flatMap(n => n.from === 'later' ? [{ ...n, said: n.text }] : n.reply ? [{ ...n, said: n.reply }] : []);
const QUICK = ['Did you see that?!', 'Roll Tide!', 'Call me after this one'];
function sideList() {
  if (!sched) return feedDown();
  const l = sched.games.filter(started).reverse(), next = sched.games.find(g => !started(g) && !g.off);
  page(`<div class="wrap"><h1 class="big" style="font-weight:800;letter-spacing:0;font-size:clamp(58px,8vw,104px);line-height:.86">The sideline</h1><p class="soft" style="font-size:21px;max-width:36em">Say what you'd text ${esc(cfg.other)}. It stays sealed until that play comes up on the recording.</p>${DB ? '' : '<p class="c" style="animation:none">Messages stay on this device until the shared database is connected. The README has the steps.</p>'}
    <ul class="rows">${[next, ...l].filter(Boolean).map(g => `<li><button class="gr" data-a="open" data-v="${g.id}"><span class="d">${day(g, { month: 'short' })}<b class="num">${day(g, { day: 'numeric' })}</b></span><span class="o big">${esc(short(g.opp))}${g.name ? `<small>${esc(g.name)}</small>` : ''}</span><span class="soft">${started(g) && !g.done ? 'On now' : g === next ? 'Next' : shared(g.id).progress?.done ? 'Watched' : ''}</span></button></li>`).join('')}</ul>${l[0] && !l[0].done ? '' : `<div class="sect"><h2>The plays</h2><span class="soft">Tap one to watch it</span></div><div class="plays">${PLAYS.map(poster).join('')}</div>`}</div>`);
}
async function openSide(id) {
  stopGame(); tab = 'watch'; view = 'side'; const my = ++gen; clearInterval(sideTimer); page('<div class="wrap soft"><p>Loading…</p></div>'); scrollTo(0, 0); S = { id, ev: sched.games.find(g => g.id === id), g: null, play: null };
  const me = S, pullGame = async () => { try { me.g = build(await get('/summary?event=' + id)); } catch {} }; await pullGame(); await pull(id); if (my !== gen) return;
  const d = load('draft', null);
  page(`<div class="wrap side1"><h1>${esc(vs(S.ev))}</h1><p class="soft" id="prog"></p><div class="sl2"><section class="form" style="padding:0"><textarea id="msg" maxlength="500" aria-label="Message for ${esc(cfg.other)}" placeholder="Tell ${esc(cfg.other)}…">${d?.id === id ? esc(d.t) : ''}</textarea><p id="about"></p><button class="btn" data-a="send">Seal it for ${esc(cfg.other)}</button><div class="chips">${QUICK.map(t => `<button data-a="quick" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div><p id="sent" class="soft" role="status"></p><div id="said"></div><div id="dp"></div></section><section id="feed"></section></div></div>`); drawSide();
  let busy = false; const tick = S.tick = async () => { if (my !== gen) return clearInterval(sideTimer); if (busy) return; busy = true; await pull(id); if (!S.g?.final) await pullGame(); busy = false; if (my === gen) drawSide(); };
  sideTimer = setInterval(tick, 15000);
}
function drawSide() {
  const { g, id } = S, $ = x => document.getElementById(x); if (!$('feed')) return; const pr = shared(id).progress, ns = notes(id), done = g?.final, p = g && g.plays.find(x => x.id === S.play), by = {};
  $('prog').textContent = pr ? pr.done ? `${cfg.other} finished this one. A new message shows if he looks back through it.` : `${cfg.other} is at ${Q(pr.q)}${pr.q > 4 ? '' : ', ' + pr.clock}` : `${cfg.other} hasn't started this one yet.`;
  $('dp').innerHTML = done && g.plays.length && (mine(id) || theirs(id)) ? picksResult(S.ev, g, 12) : picksCard(S.ev, 12);
  const sd = said(id).slice(-3).reverse(); $('said').innerHTML = sd.length ? `<div class="nt">${sd.map(n => `<p><b>${esc(cfg.other)}:</b> ${esc(n.said)}${n.from === 'live' ? ` <span class="soft">to "${esc(n.text)}"</span>` : ''}</p>`).join('')}</div>` : '';
  $('about').innerHTML = S.move ? '<b>Tap the play it belongs to.</b> <button class="link" data-a="move" data-v="">Never mind</button>' : p ? `<b>About:</b> ${esc(Say.play(g, p).text)} ${done ? '' : '<button class="link" data-a="about" data-v="">Use right now</button>'}` : `<span class="soft">${done ? 'Tap the play you want to talk about.' : g?.plays.length ? 'It goes with what just happened, even if the list is behind. Or tap an older play.' : 'It opens at kickoff.'}</span>`;
  ns.forEach(n => { const i = g && M.noteIndex(g, n); (by[i ?? 'wait'] ||= []).push(n); });
  const show = n => `<div class="nt"><b>${esc(n.from === 'live' ? 'You' : cfg.other)}:</b> ${esc(n.text)}${n.reply ? `<br><b>${esc(cfg.other)}:</b> ${esc(n.reply)}` : ''}${pending(id, n.id) ? '<br><span class="soft">Not sent yet</span>' : ''}${n.from === 'live' ? `<br><button class="link" data-a="unsend" data-v="${esc(n.id)}">Delete</button>${g?.plays.length ? ` <button class="link" data-a="move" data-v="${esc(n.id)}">Move</button>` : ''}` : ''}</div>`;
  const html = `${by.wait ? `<p class="soft">${g?.plays.length ? 'Waiting for the list to catch up' : 'Waiting for kickoff'}</p>` : ''}${(by.wait || []).map(show).join('')}<ul class="pl1">${g ? g.plays.map((x, i) => `<li><button class="p1" data-a="about" data-v="${x.id}" aria-pressed="${S.play === x.id}">${esc(Say.play(g, x).text)}<small>${esc(stamp(x))}${x.scoring ? `. ${esc(g.away.name)} ${x.away}, ${esc(g.home.name)} ${x.home}` : ''}</small></button>${(by[i] || []).map(show).join('')}</li>`).reverse().join('') : ''}</ul>${g && g.plays.length ? '' : '<p class="soft">Plays show up here after kickoff.</p>'}`;
  S.late = press && html !== S.html; if (html !== S.html && !press) $('feed').innerHTML = S.html = html; // never swap the list under his thumb
}
function sentLine() {
  if (view !== 'side') return; drawSide(); const el = document.getElementById('sent'); if (!el || !S.sent) return;
  el.textContent = !DB ? 'Saved on this device.' : pending(S.id, S.sent) ? 'Not sent yet. It\'s saved here, and goes out when you\'re back online with the app open.' : 'Sealed. It opens when the recording gets there.';
}
on('about', v => {
  if (S.move && v) { const x = S.g.plays.find(q => q.id === v), k = S.move; S.move = null; put(S.id, `notes/${k}/play`, v); put(S.id, `notes/${k}/playAt`, x.at); return drawSide(); }
  S.play = v || null; drawSide(); if (v && innerWidth < 900) scrollTo({ top: 0, behavior: 'smooth' });
}); on('move', id => { S.move = id || null; drawSide(); });
on('quick', t => sealIt(t)); document.addEventListener('input', e => { if (e.target.id === 'msg') save('draft', { id: S.id, t: e.target.value }); }); on('unsend', id => { put(S.id, `notes/${id}`, null); if (id === S.sent) { S.sent = null; const e = document.getElementById('sent'); if (e) e.textContent = ''; } drawSide(); });
on('send', () => { const el = document.getElementById('msg'), t = el.value.trim(); if (!t) return el.focus(); if (sealIt(t)) { el.value = ''; el.blur(); save('draft', null); } });
function sealIt(t) {
  const out = document.getElementById('sent');
  if (!S.play && S.g?.final) { out.textContent = 'Tap a play first, so it shows up at the right moment.'; return false; }
  const p = S.play && S.g.plays.find(x => x.id === S.play), n = { from: 'live', text: t, at: Date.now() }; if (p) { n.play = p.id; n.playAt = p.at; } else if (S.g?.plays.length) n.after = S.g.plays.at(-1).id;
  S.sent = uid(12); if (!S.g?.final) S.play = null; out.textContent = 'Sealing…'; put(S.id, `notes/${S.sent}`, n); if (!DB) sentLine(); return true;
}

/* ---------- the gift: a wrapped box, a letter, a tour he can touch, and the trip ---------- */
const FILM = ['gate', 'topiary', 'quad', 'elephant', 'arms', 'gameday', 'heisman', 'lobby', 'lockerus', 'endzone'], GIFTPICS = ['stands', 'locker', 'walkout', 'board', 'desk', 'lights', ...FILM, 'us'];
let step = 0, nextPic = 0, patience = 5000, show = null, finAt = 0, walkedAt = 0, letterIn = null;
const BOW = `<svg class="bow" viewBox="0 0 400 250" aria-hidden="true"><defs><linearGradient id="bw1" x1="0" y1="0" x2="1" y2=".35"><stop offset="0" stop-color="#e2dcde"/><stop offset=".3" stop-color="#fff"/><stop offset=".72" stop-color="#f3eff0"/><stop offset="1" stop-color="#b5abae"/></linearGradient><linearGradient id="bw2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfc6c9"/><stop offset="1" stop-color="#8f8488"/></linearGradient><linearGradient id="bw3" x1=".9" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#b9afb2"/><stop offset=".25" stop-color="#f1edee"/><stop offset=".6" stop-color="#fff"/><stop offset="1" stop-color="#e3dddf"/></linearGradient><linearGradient id="bw4"><stop offset="0" stop-color="#d3cacd"/><stop offset=".35" stop-color="#fff"/><stop offset=".7" stop-color="#f4f0f1"/><stop offset="1" stop-color="#cbc2c5"/></linearGradient><g id="bwt"><path fill="url(#bw3)" d="M186 92C166 122 128 160 72 186L110 198L116 232C166 200 200 152 212 104Z"/></g><g id="bwl"><path fill="url(#bw2)" d="M190 84C150 40 96 14 58 22C30 30 34 66 62 82C100 98 150 96 190 90Z"/><path fill="url(#bw1)" d="M194 80C160 60 112 52 74 40C52 33 44 26 58 22C28 18 10 44 14 78C18 116 48 136 84 132C126 127 166 112 194 100Z"/><path fill="none" stroke="#a89da1" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" d="M184 84C166 73 148 66 132 63M184 92C166 91 152 91 138 94"/></g></defs><use class="tl" href="#bwt"/><g class="tr2"><use href="#bwt" transform="matrix(-1 0 0 1 400 0)"/></g><g class="ll"><use href="#bwl"/></g><g class="lr"><use href="#bwl" transform="matrix(-1 0 0 1 400 0)"/></g><path class="kn" fill="url(#bw4)" d="M180 68C192 63 208 63 220 68C225 82 225 98 220 113C208 118 192 118 180 113C175 98 175 82 180 68Z"/></svg>`;
const sealed = async id => window.CONFIG.plainPhotos ? (await net(`data/${id}.txt`)).text() : new TextDecoder().decode(await (async () => { const b = await (await net(`photos/${id}.bin`, {}, 30000)).arrayBuffer(); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await (photoKey ||= keyFor(cfg.code)), b.slice(12)); })());
const TOUR = [
  { tab: ['watch'], pic: 'locker', pos: '50% 60%', h: 'Watch it your way', p: () => 'Start your recording whenever you like. The score stays hidden until you\'ve seen it. When the game clock on your TV gets to the time on the button, tap it. Go ahead, try one.', demo: () => '<div id="gd"><button class="gbig" data-a="gtap">My TV says 1st, 10:00<small>or any time after</small></button></div>' },
  { tab: ['watch'], pic: 'walkout', pos: '50% 40%', h: 'Run back the big ones', p: () => `${PLAYS.length} plays every Bama fan remembers, with the video. Tap one now, or save them for later.`, demo: () => `<div class="gplays">${['second26', 'thekick'].map(id => poster(PLAYS.find(p => p.id === id))).join('')}</div>` },
  { tab: ['play'], pic: 'board', pos: '50% 34%', h: 'Play the daily game', p: () => 'It\'s called Deep Ball. Every answer is a spot on the field. Try one: how long was Tua\'s touchdown pass on 2nd & 26? Slide the ball there and throw it.', demo: () => `<div id="gd"><div class="gfield">${[10, 20, 30, 40, 50, 60].map(y => `<u style="--y:${(y - 5) / 55}">${y}</u>`).join('')}<i></i><input type="range" min="5" max="60" value="12" aria-label="Yards" aria-valuetext="12 yards" data-g><output>12</output></div><button class="btn w" data-a="gthrow">Throw it</button></div>` },
  { tab: ['roster'], pic: 'desk', pos: '50% 50%', h: 'Run the front office', p: () => 'See who\'s leaving, who\'s coming in and who\'s staying, plus the players who just signed.', demo: () => { const m = moves, ph = m && phase(m), n = ph === 'before' ? days8(m.window[0]) : ph === 'open' ? days8(m.window[1]) : 0; return `${n ? `<div class="gcount"><span class="num">${n}</span><b>${n === 1 ? 'day' : 'days'} ${ph === 'before' ? 'until the portal opens' : 'until the portal closes'}</b></div>` : ''}${m?.kept?.length ? `<div class="gmen">${m.kept.filter(p => p.pic).slice(0, 4).map(p => `<span><img src="${esc(small(p.pic, 240))}" alt="" onerror="this.parentNode.remove()"><b>${esc(p.name).replace(' ', ' <br>')}</b><small>Staying</small></span>`).join('')}</div>` : ''}`; } },
  { tab: ['today'], pic: 'lights', pos: '46% 50%', h: 'And every day after that', p: () => '', demo: () => `<ul class="glist"><li>${icon('today')}<span><b>Today</b>What's new, first thing in the morning</span></li><li>${icon('team')}<span><b>Team</b>The season, the schedule and Bama players in the NFL</span></li><li>${icon('news')}<span><b>News</b>Stories, video and podcasts, minus the score of any Bama game you haven't seen</span></li></ul>` },
];
const LAST = TOUR.length + 1; // 0 is the letter, then the tour, then the film
function gift(wrapped) {
  stopGame(); Song.stop(); News.hush(); show = null; view = 'gift'; ++gen; app.inert = document.querySelector('nav').inert = true; over.onclick = null; clearTimeout(nextPic); getMoves(); if (!wrapped) keepAwake(); // still wrapped, it may go to sleep: a gift that stays lit is a flat iPad
  step = wrapped ? 0 : Math.min(Math.max(load('gift', 1) - 1, 0), LAST); over.innerHTML = `<div class="gift"><div class="gs"></div></div>`; scene();
  const rest = async () => { for (const id of GIFTPICS) await photo(id).catch(() => {}); }; if (!wrapped) { Song.preload(); rest(); return; }
  over.firstChild.insertAdjacentHTML('beforeend', `${Show.HTML}<button class="wrapd" data-a="unwrap" aria-label="A gift for ${esc(cfg.name)} from ${esc(cfg.other)}. Open it."><i class="hl"></i><i class="hr"></i><i class="rv"></i><i class="rh"></i>${BOW}<span class="tag"><span class="big">${esc(cfg.name)}</span><span>From ${esc(cfg.other)}</span><b class="topen">Tap to open</b></span></button>`); over.querySelector('.gs').inert = true;
  // "Tap to open" appears once the pictures and the sound are in hand, so his tap never waits.
  const s = show = Show.mount(over.firstChild, calm), t0 = Date.now(), pics = Show.PICS.map(async id => { const u = await photo(id); s.im[id].src = u; await s.im[id].decode(); });
  Promise.race([Promise.all([Promise.allSettled(pics), letterIn, Song.preload(), document.fonts.ready]), new Promise(r => setTimeout(r, 20000))]).then(() => { rest(); if (show !== s) return; over.querySelector('.wrapd').classList.add('ready'); if (SAVED && Song.source !== 'song') over.firstChild.insertAdjacentHTML('beforeend', '<button class="nosong" data-a="addsong">Stand-in drums for now. <b>Add the song</b></button>'); }); // preview only: Dad never sees this
}
on('unwrap', (_, b) => {
  const s = show; if (!s || b.classList.contains('go1') || !b.classList.contains('ready')) return;
  const song = Song.source === 'song', p = Show.plan(song ? Song.beat : Song.SYNTH_CUES), box = over.firstChild; Song.start({ at: p.from }); // first, while the tap still counts
  b.disabled = true; b.classList.add('go1'); keepAwake(); box.querySelector('.nosong')?.remove(); const whole = s.im.tunnel.naturalWidth && s.im.stands.naturalWidth && box.querySelector('.gprint img');
  const land = () => { if (show !== s) return; show = null; removeEventListener('resize', turn); s.clear(); box.querySelectorAll('.wrapd,.gskip').forEach(e => e.remove()); box.classList.remove('open1'); const g = box.querySelector('.gs'); g.inert = false; save('gift', 1); g.querySelector('.ltr')?.focus({ preventScroll: true }); };
  const turn = () => { s.measure(); s.draw(last); }; let last = 0, from = null, soft = false;
  if (!whole) { s.clear(); box.classList.add('open1'); setTimeout(land, calm ? 0 : 2100); setTimeout(() => show || Song.fadeOut(5), 2500); return; } // pictures missing: straight to the letter
  if (calm) b.classList.add('gone'); else box.style.setProperty('--t', 1.6);
  const C = s.use(p); s.measure(); addEventListener('resize', turn);
  box.insertAdjacentHTML('beforeend', '<button class="gskip" data-a="gskip">Skip to the letter</button>'); const skip = box.lastChild;
  actions.gskip = () => { if (from === null && skip.classList.contains('on')) { from = performance.now(); soft = true; Song.fadeOut(1.2); } };
  (function tick() {
    if (show !== s) return; last = from === null ? Song.time() : Math.max(C.letter + (performance.now() - from) / 1000, last); s.draw(last);
    skip.classList.toggle('on', last > 5 && last < C.letter - 2); if (last > 4) b.style.visibility = 'hidden';
    if (last >= C.letter && !soft) { soft = true; save('gift', 1); Song.fadeTo(.3, 1); setTimeout(() => { if (Song.state !== 'idle' && step === 0) Song.fadeOut(5); }, 1300); } // down under the letter, then gone
    last > C.letter + 2.7 ? land() : requestAnimationFrame(tick);
  })();
});
const gnav = next => `<div class="gn">${step ? '<button class="quiet" data-a="gback">Back</button>' : ''}<span class="dots" role="img" aria-label="Step ${step + 1} of ${LAST + 1}">${Array.from({ length: LAST + 1 }, (_, i) => `<i ${i === step ? 'class="on"' : ''}></i>`).join('')}</span><button class="btn w" data-a="gnext">${next}</button></div>`;
function scene(lead) {
  clearTimeout(nextPic); const g = over.querySelector('.gs'), t = TOUR[step - 1]; if (!g) return;
  if (!step) {
    g.className = 'gs let'; g.innerHTML = `<div class="ltr" tabindex="-1"><div class="txt"></div></div><div class="gprint">${pic('stands', '50% 50%')}</div>${gnav('Show me around')}`;
    letterIn = sealed('letter').catch(() => `${cfg.name},\n\nThis one's for you.\n\nLove,\n${cfg.other}`).then(x => { const e = g.querySelector('.txt'); if (e) e.innerHTML = x.trim().split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join(''); });
  } else if (t) {
    g.className = 'gs stop'; g.innerHTML = `<div class="gph">${pic(t.pic, t.pos)}</div><div class="gt"><div class="gtabs" aria-label="In the app: ${t.tab.map(k => TABS().find(x => x[0] === k)[1]).join(', ')}">${TABS().map(([k, n]) => `<span ${t.tab.includes(k) ? 'class="on"' : ''}>${n}</span>`).join('')}</div><h1 class="big" tabindex="-1">${t.h}</h1>${t.p() ? `<p>${t.p()}</p>` : ''}${t.demo()}</div>${gnav(step === LAST - 1 ? 'One more thing' : 'Next')}`;
  } else film(g, lead);
  over.firstChild.scrollTop = 0; if (view === 'gift' && !over.querySelector('.wrapd')) g.querySelector('h1,.ltr')?.focus({ preventScroll: true });
}
const walk = d => {
  const t = Date.now(); if (t - walkedAt < 600) return; walkedAt = t; step = Math.min(Math.max(step + d, 0), LAST); save('gift', step + 1); // a double tap is one step
  let lead = 0; if (step === LAST) { const b = (Song.source === 'song' ? Song.beat : Song.SYNTH_CUES) || Show.STUDIO, at = Math.max(0, b.T - 5 * b.gap); lead = b.T - at; Song.start({ at }); } else if (Song.state !== 'idle') Song.fadeOut(.6); scene(lead);
};
on('gnext', () => walk(1)); on('gback', () => walk(-1));
on('gtap', () => { document.getElementById('gd').innerHTML = `<div class="gmsg" tabindex="-1"><b>${esc(cfg.other)}</b>Did you SEE that?! I've been dying to say something.</div><p>That's from me. Next season I'll leave messages on plays while I watch, and they'll stay sealed until you've seen the play yourself.</p>`; document.querySelector('.gmsg').focus({ preventScroll: true }); });
on('gthrow', (_, b) => { const f = over.querySelector('.gfield'), v = +f.querySelector('input').value, off = Math.abs(v - 41); f.querySelector('input').disabled = true; f.classList.add('hit'); b.outerHTML = `<p class="gres" role="status"><b class="big">${off <= 2 ? 'Touchdown' : '41 yards'}</b>${off <= 2 ? 'Forty-one yards to DeVonta Smith, and the title.' : `You were ${off} yards ${v < 41 ? 'short' : 'long'}. There's a game waiting every day.`}</p>`; });
document.addEventListener('input', e => { if (!('g' in e.target.dataset)) return; e.target.setAttribute('aria-valuetext', e.target.value + ' yards'); e.target.nextElementSibling.textContent = e.target.value; e.target.parentNode.style.setProperty('--v', (e.target.value - 5) / 55); });
// The photos he hasn't seen in the app yet land on the table one at a time.
// With music, one lands on each bar and the last picture lands on "Thunder!". lead is the seconds until then.
async function film(g, lead) {
  g.className = 'gs film'; g.innerHTML = '<div class="pile" role="img" aria-label="Photos from the trip"></div>'; const pile = g.firstChild, mine = () => pile.isConnected && step === LAST, wait = ms => new Promise(r => { nextPic = setTimeout(r, ms); if (!lead) pile.onclick = r; }), until = async t => { while (mine() && Song.time() < t) await wait(Math.min(60, Math.max(8, (t - Song.time()) * 1000))); };
  patience = 4000; for (const [i, id] of FILM.entries()) {
    if (lead) await until(i * lead / FILM.length); if (!mine()) return;
    const u = await Promise.race([photo(id), new Promise((_, r) => setTimeout(r, lead ? 800 : patience))]).catch(() => null); if (!mine()) return; if (!u) { patience = 300; continue; }
    const im = new Image(); im.alt = ''; im.src = u; await im.decode().catch(() => {}); if (!mine()) return;
    im.style.setProperty('--a', [-4, 3, -2, 5, -5, 2, -3, 4, -1, 3][i] + 'deg'); im.style.setProperty('--x', [-6, 5, -2, 7, -7, 3, -4, 6, 0, -3][i] + 'vmin'); pile.append(im); if (!lead) await wait(1350); if (!mine()) return;
  }
  if (lead) await until(lead - (calm ? 0 : .42)); if (!mine()) return; if (!calm) { pile.classList.add('off'); await wait(420); if (!mine()) return; }
  finAt = Date.now(); if (lead) setTimeout(() => { if (view === 'gift' && step === LAST && Song.state !== 'idle') Song.fadeOut(8); }, 5000);
  g.className = 'gs fin'; g.innerHTML = `<h1 class="big" tabindex="-1"><span>Roll Tide,</span> <span>${esc(cfg.name)}.</span></h1>${pic('us', '50% 60%')}<button class="btn w" data-a="gdone">Open your app</button>`; g.querySelector('h1').focus({ preventScroll: true });
}
on('gdone', async (_, b) => {
  if (Date.now() - finAt < 1500) return; b.disabled = true; Song.fadeOut(2.5); save('gift', 'done'); save('launched', dayNum()); // a tap left over from hurrying the photos doesn't count
  if (!sched) await Promise.race([loadSched(), new Promise(r => setTimeout(r, 6000))]); over.innerHTML = ''; wake?.release().catch(() => {}); wake = null; app.inert = document.querySelector('nav').inert = false; view = null; ask();
});
// While the gift is new, wrapping it again also forgets what was tapped in rehearsal. Later on it leaves his scores and games alone.
on('rewrap', () => { const fresh = Date.now() - load('born', 0) < 10 * DAY; sure('Wrap the gift up again?', fresh ? 'Anything tapped while trying it out is cleared, so it opens like the first time.' : 'His games and scores stay just as they are.', 'Wrap it up', 'Not now', () => {
  if (fresh) { const g = sched?.games.filter(x => x.done).at(-1); if (g) { delete games[g.id]; saveGames(); forget(g.id); } forget('deep'); Object.keys(localStorage).filter(k => /^wr\.(deep\.|news)/.test(k)).forEach(k => localStorage.removeItem(k)); }
  form = null; save('gift', 0); Song.load().then(r => r ? gift(true) : songStep()); // saved first, so closing the app right away still leaves it wrapped
}); });

/* ---------- the opening song: his copy of it, kept on this device only ---------- */
const mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const HOWTO = `<details><summary>How do I get the file?</summary><ol><li>On a computer, buy the song "Thunderstruck" as an MP3 from Amazon.</li><li>Go to music.amazon.com, then Library, then Purchased. Click the three dots by the song, then Download.</li><li>Send the file to this device: AirDrop it, or email it to yourself, then touch and hold the attachment and choose Save to Files.</li></ol><p>A song saved from Apple Music, Spotify or Amazon's streaming plans is locked and won't work.</p></details>`;
async function songBox(say = '', bad) {
  const e = document.getElementById('song'); if (!e) return; const r = await Song.load(); if (!e.isConnected) return; if (r) Song.preload(); // in hand, so "Hear the start" plays inside the tap
  const set = r && (r.beat || Math.abs(r.duration - 292) < 6), head = view === 'song' ? '' : '<h2>Opening song</h2>';
  e.innerHTML = r ? `${head}<p><b>${esc(r.name)}</b>, ${mmss(r.duration)}<br>${set ? 'Ready. It plays from the first note when the gift is opened, and for a bit after a Deep Ball win.' : 'It plays from the first note when the gift is opened. This isn\'t the 4:52 album version, so line it up once to land the pictures on "Thunder!"'}</p><div class="row">${set ? '' : '<button class="btn" data-a="songline">Line it up</button>'}<button class="btn ${set ? '' : 'g'}" data-a="songhear">Hear the start</button><button class="btn g" data-a="songpick">Change the song</button></div>${set ? '<div><button class="link" data-a="songline">Off the beat? Line it up</button></div>' : ''}<p class="${bad ? 'err' : 'soft'}" role="status">${esc(say)}</p>`
    : `${head}<p><b>No song yet.</b> The app can't come with "Thunderstruck", so it needs the copy you bought. Until then, the gift opens to stand-in drums that aren't AC/DC.</p><div class="row"><button class="btn" data-a="songpick">Choose the song</button></div><p class="${bad ? 'err' : 'soft'}" role="status">${esc(say)}</p>${HOWTO}`;
  const w = document.querySelector('[data-a=wrapit]'); if (w) { w.textContent = r ? 'Wrap the gift' : 'Wrap it without the song'; w.classList.toggle('g', !r); }
}
on('songpick', async () => {
  const f = await Song.pick(); if (!f) return; const st = document.querySelector('#song [role=status]'); if (st) { st.className = 'soft'; st.textContent = 'Checking the song…'; } document.querySelectorAll('#song .btn,#song .link,[data-a=wrapit]').forEach(b => b.disabled = true);
  try { await Song.save(f, { beat: Show.hear, session: !!SAVED }); await songBox(); } catch (e) { await songBox(e.code ? e.message : 'That didn\'t work. Try choosing the song again.', true); }
  const w = document.querySelector('[data-a=wrapit]'); if (w) w.disabled = false;
});
on('songhear', (_, b) => {
  if (Song.state !== 'idle') { Song.stop(); b.textContent = 'Hear the start'; return; }
  b.textContent = 'Stop'; const back = () => { if (b.isConnected) b.textContent = 'Hear the start'; };
  Song.start({ onend: back }).ready.then(s => { if (s === 'silent' && b.isConnected) { Song.stop(); songBox('No sound came out. Turn the volume up and try again.', true); } });
});
// The last step before it's wrapped, so nobody wraps it with the stand-in by accident.
function songStep() {
  stopGame(); Song.stop(); show = null; clearTimeout(nextPic); view = 'song'; ++gen; over.innerHTML = ''; app.inert = false; const n = document.querySelector('nav'); if (n) n.inert = false; save('gift', 'song');
  app.innerHTML = `<div class="lid"></div><main><div class="wrap form narrow"><h1>Add the opening song</h1><p class="soft">When ${esc(cfg.name)} taps the gift, "Thunderstruck" starts from its first note.${SAVED ? ' This is a preview on your own device. The song also has to be added on the iPad itself.' : ''}</p><section id="song"></section><div class="row" style="margin:0"><button class="btn g" data-a="wrapit">Wrap it without the song</button></div></div></main>`; songBox(); scrollTo(0, 0);
}
on('wrapit', async () => {
  const wrap = () => { save('gift', 0); gift(true); }; if (await Song.load()) return wrap();
  sure('Wrap it without the song?', `"Thunderstruck" isn't on this device yet, so ${esc(cfg.name)} would hear stand-in drums instead.`, 'Wrap it anyway', 'Go back', wrap);
}); on('addsong', songStep);

on('songline', async (_, b) => {
  b.disabled = true; await Song.preload(); b.disabled = false; if (Song.source !== 'song') return songBox('The song didn\'t load. Choose it again.', true);
  modal(`<div class="form line">${top('Line up the song')}<p class="soft">Press Play. The guitar goes first. Then tap the big button each time they shout "Thunder!", five in a row. Don't skip any.</p><button class="btn" data-a="lineplay">Play</button><button class="btn thunder" disabled>Thunder!</button><p class="soft" id="lst" role="status"></p></div>`, 'sheet', true); // held open, so a tap that misses the button doesn't close it
  let taps = []; const st = dlg.querySelector('#lst'), big = dlg.querySelector('.thunder'), go = dlg.querySelector('[data-a=lineplay]');
  actions.lineplay = () => { taps = []; Song.start(); big.disabled = false; go.textContent = 'Start over'; st.textContent = 'Listening…'; };
  big.onpointerdown = async () => {
    if (big.disabled || Song.state === 'idle') return; taps.push(Song.time()); st.textContent = `${taps.length} of 5`; if (taps.length < 5) return;
    big.disabled = true; Song.fadeOut(1); const beat = Show.fit(taps); if (!beat) { go.textContent = 'Try again'; st.textContent = 'Those taps weren\'t evenly spaced, so one may have been missed. Try once more.'; return; }
    try { await Song.setBeat(beat); dlg.close(); songBox('Lined up.'); } catch { st.textContent = 'That didn\'t save. Try once more.'; }
  };
  dlg.addEventListener('close', () => { if (view !== 'gift') Song.stop(); }, { once: true });
});

/* ---------- setup ---------- */
let form = null;
on('mineagain', () => location.reload());
on('tryit', async () => {
  if (!sched) await loadSched(); form = null; trying = true; cfg = { ...cfg, role: 'later', name: cfg.other, other: cfg.name };
  games = {}; sched?.games.filter(g => g.done).slice(0, -1).forEach(g => G(g.id).status = 'seen'); gift(true);
});
function settings() {
  stopGame(); view = 'settings'; ++gen; const h = new URLSearchParams(location.hash.slice(1)), dad = h.get('for') === 'dad';
  form ||= cfg ? { ...cfg } : { role: dad ? 'later' : null, name: dad ? 'Dad' : '', other: h.get('from') || (dad ? '' : 'Dad'), code: h.get('code') || '' }; const f = form;
  if (trying) return page(`<div class="wrap form narrow"><h1>You're trying ${esc(cfg.name)}'s version</h1><p class="soft">Closing the app takes you back to yours too.</p><div class="row" style="margin:0"><button class="btn" data-a="mineagain">Back to mine</button><button class="btn g" data-a="tab" data-v="today">Keep looking</button></div></div>`);
  const roles = `<div class="two2"><button class="opt" data-a="role" data-v="later" aria-pressed="${f.role === 'later'}">Records games<small>Hides every score until the game is watched</small></button><button class="opt" data-a="role" data-v="live" aria-pressed="${f.role === 'live'}">Watches live<small>Leaves messages on plays for later</small></button></div>`;
  const body = `<div class="wrap form narrow"><h1>${cfg ? 'Settings' : 'Set up this device'}</h1>${!cfg && navigator.standalone === false ? '<p class="soft"><b>Do this first:</b> tap Share, then Add to Home Screen, and open the app from its new icon. Then fill this in there, so it\'s saved in the app itself. If you don\'t see Share, tap the ••• button first.</p>' : !cfg && /Android/.test(navigator.userAgent) && !matchMedia('(display-mode:standalone)').matches ? '<p class="soft">To keep it as an app, tap the ⋮ menu, then Add to Home screen.</p>' : ''}${cfg && !f.swap ? '' : roles}
    <label><span>Who uses this device?</span><input data-f="name" maxlength="20" autocomplete="off" value="${esc(f.name)}"></label><label><span>Who's on the other one?</span><input data-f="other" maxlength="20" autocomplete="off" value="${esc(f.other)}"></label>
    <label><span>Family code</span><input data-f="code" maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(f.code)}" placeholder="12 letters and numbers"></label><p class="soft">Both devices use the same code. It opens your photos and your messages.${cfg && !DB ? ' The shared database isn\'t connected yet.' : ''}</p>${cfg && DB ? '<p class="soft" id="dbsay" role="status">Checking the shared database…</p>' : ''}
    ${cfg?.role === 'live' && !f.swap ? `<section><h2>${esc(cfg.other)}'s gift</h2><p>Open it the way ${esc(cfg.other)} will, then look around the app. Nothing you tap is saved or sent, though Deep Ball counts as your own game. To stop, close the app.</p><button class="btn g" data-a="tryit">Try ${esc(cfg.other)}'s version</button></section>` : ''}${cfg && f.role === 'later' || cfg?.role === 'live' && !f.swap ? '<section id="song"></section>' : ''}<p class="err" id="ferr" role="alert"></p><div class="row" style="margin:0"><button class="btn" data-a="savecfg">${cfg ? 'Save' : 'Finish setup'}</button>${cfg ? '<button class="btn g" data-a="cancelcfg">Cancel</button>' : ''}</div>${cfg && !f.swap ? '<div><button class="link" data-a="swap">This device is used differently now</button></div>' : ''}${cfg && !f.swap && f.role === 'later' ? '<div><button class="link" data-a="rewrap">Wrap the gift up again</button></div>' : ''}</div>`;
  if (cfg) page(body); else app.innerHTML = `<div class="lid"></div><main>${body}</main>`; songBox(); dbCheck();
}
document.addEventListener('input', e => { if (e.target.dataset.f && form) form[e.target.dataset.f] = e.target.value; });
on('role', v => { if (form.role && form.role !== v) [form.name, form.other] = [form.other, form.name]; form.role = v; settings(); }); on('cancelcfg', () => { form = null; Song.stop(); go('today'); });
on('swap', () => sure('Change how this device works?', 'A device set to "Watches live" shows every score right away.', 'Change it', 'Leave it alone', () => { form.swap = true; settings(); }));
on('savecfg', async (_, b) => {
  const f = form, err = t => { document.getElementById('ferr').textContent = t; b.disabled = false; if (b.textContent === 'Setting up…') b.textContent = 'Finish setup'; }; f.name = f.name.trim(); f.other = f.other.trim(); f.code = f.code.toUpperCase().replace(/[^A-Z0-9]/g, ''); delete f.swap;
  if (!f.role) return err('Choose who this device is for.'); if (!f.name || !f.other) return err('Fill in both names.'); if (f.code.length !== 12) return err('The family code is 12 letters and numbers.');
  const fresh = !cfg; b.disabled = true; if (fresh) b.textContent = 'Setting up…';
  if (cfg?.code !== f.code && !window.CONFIG.plainPhotos) { let k; try { k = await keyFor(f.code); await net('photos/laugh.bin', {}, 30000); } catch { return err('Can\'t reach the internet. Try again in a moment.'); } try { await openPhoto('laugh', k); } catch { return err('That code doesn\'t open the photos. Check it and try again.'); } }
  if (cfg && cfg.code !== f.code) { outbox = []; save('outbox', outbox); Object.keys(room).forEach(k => delete room[k]); save('room', room); }
  if (cfg?.code !== f.code) { photoKey = null; Object.keys(photos).forEach(k => { delete photos[k]; delete shown[k]; }); }
  cfg = f; form = null; Song.stop(); if (fresh) { save('born', Date.now()); if (isDad()) save('gift', 'song'); } save('cfg', cfg); /* in this order, so closing the app here still comes back to the song */ navigator.storage?.persist?.().catch(() => {}); await loadSched(true); if (fresh && isDad()) return songStep(); fresh ? launch(() => go('today')) : go('today');
});
let askedAt = 0; // a double tap on the button before it must not answer this
// First run on Dad's iPad: has he seen the last game? Nothing about it shows until he answers.
function ask() {
  const g = sched?.games.filter(x => x.done).at(-1); if (!g || G(g.id).status) return go('today'); view = 'ask'; ++gen; askedAt = Date.now();
  app.innerHTML = `<div class="ask1">${pic('night', '50% 16%')}<div><h1 class="big">Seen the ${esc(short(g.opp))} game?</h1><p>${esc(g.name || vs(g))}, ${day(g)}. If it's still on your recorder, the score stays hidden everywhere in here.</p><div class="row"><button class="btn w" data-a="notseen">Not yet, hide it</button><button class="btn" data-a="seenit" data-v="${g.id}">Yes, show me everything</button></div></div></div>`;
}
on('notseen', () => Date.now() - askedAt > 900 && go('today')); on('seenit', id => { if (Date.now() - askedAt < 900) return; G(id).status = 'seen'; saveGames(); go('today'); });
function launch(then) {
  save('launched', dayNum()); let done = false; const end = () => { if (done) return; done = true; if (over.querySelector('.launch')) { over.innerHTML = ''; over.onclick = null; } };
  const start = u => { over.innerHTML = `<div class="launch" role="img" aria-label="Roll Tide Cavanaugh"><img src="${u}" alt=""><h1 class="big">Roll Tide Cavanaugh</h1></div>`; over.onclick = end; setTimeout(then, 700); setTimeout(end, 1900); };
  loadSched(); if (calm) return then(); app.innerHTML = '<div style="position:fixed;inset:0;background:#000"></div>'; Promise.race([photo('tunnel'), new Promise((_, r) => setTimeout(r, 1200))]).then(async u => { const i = new Image(); i.src = u; await i.decode(); start(u); }).catch(then);
}

/* ---------- start ---------- */
gather();
const PAGES = { today, watch: () => isDad() ? watchList() : sideList(), play, team, roster: rosterTab, news };
let hidAt = 0, onDay = dayNum();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hidAt = Date.now(); return; } if (view === 'side') return void S?.tick?.(); if (W || view === 'gift') return void keepAwake(); if (!cfg || view || dlg.open || document.querySelector('dialog[open]') || document.documentElement.classList.contains('deepon')) return;
  if (hidAt && Date.now() - hidAt > 3 * 36e5) return location.reload(); if (dayNum() !== onDay || Date.now() - hidAt > 6e5) { onDay = dayNum(); go(tab); }
});
// A new version is ready: move to it by itself, but only when nothing is going on. Straight away if he hasn't touched anything yet, or else the next time he comes back.
let renewed = false, touched = false; addEventListener('pointerdown', () => touched = true, { once: true, capture: true });
const renew = () => { if (renewed && !document.hidden && cfg && !view && !W && !trying && !dlg.open && !over.innerHTML && !document.querySelector('dialog[open]') && !root.classList.contains('deepon') && !News.playing() && Song.state === 'idle') location.reload(); };
if (navigator.serviceWorker?.controller) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { renewed = true; const go = () => touched || renew(); go(); setTimeout(go, 2500); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; renew(); navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); });
}
if ('serviceWorker' in navigator && location.protocol === 'https:' && !SAVED) navigator.serviceWorker.register('sw.js').catch(() => {});
addEventListener('online', () => { flush(); if (view === 'side') S?.tick?.(); if (cfg && !view && !dlg.open) loadSched(true).then(() => gaps && !view && !dlg.open && !root.classList.contains('deepon') && again()); });
if (!cfg && window.CONFIG.demo) { cfg = { ...window.CONFIG.demo }; save('cfg', cfg); window.CONFIG.demoNote?.(put); save('born', Date.now()); isDad() ? songStep() : go('today'); loadSched(); }
else if (cfg && isDad() && load('gift', 'done') !== 'done') { load('gift') === 'song' ? songStep() : gift(!load('gift', 0)); loadSched(); flush(); }
else if (cfg) { load('launched', 0) !== dayNum() ? launch(() => go('today')) : go('today'); flush(); } else settings();
})();

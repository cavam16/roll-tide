/* Morning news. Pure parts first (no page needed), then the drawing. */
(() => {
const H = 36e5, BAMA = 333;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = u => /^(https?:\/\/|img\/|data:image\/)/.test(u || '') ? u.replace(/^http:/, 'https:') : '';

/* ---------- gather ---------- */
const teams = a => new Set((a.categories || []).map(c => c.teamId).filter(Boolean));
const ours = a => { const t = teams(a); return t.has(BAMA) && (t.size <= 2 || /\b(Alabama|Bama|DeBoer|Crimson Tide)\b/.test(a.headline)); };
// ESPN names the clip after its thumbnail. True for 164 of 174 saved clips; the rest fall back to the page on ESPN.
const clip = thumb => { const m = /^https:\/\/espnmedia-cdn\.akamaized\.net\/espn\/media\/common\/(.+)\.jpg$/.exec(thumb || ''); return m ? `https://espnmedia-cdn.akamaized.net/espn/media/16x9/${m[1]}.mp4` : ''; };
function fromEspn(j) {
  return (j?.articles || []).filter(ours).map(a => {
    const media = a.type === 'Media', im = a.images || [], pic = safe((im.find(i => i.type === 'header') || (media && im[0]) || {}).url);
    return { id: 'e:' + a.id, kind: media ? 'watch' : 'read', title: a.headline, text: media && a.description === a.headline ? '' : (a.description || '').replace(/^—\s*/, ''), source: 'ESPN', url: safe(a.links?.web?.href), pic, video: media ? clip(im[0]?.url) : '', recap: a.type === 'Recap', at: Date.parse(a.published), mod: Math.max(Date.parse(a.published), Date.parse(a.lastModified) || 0) };
  });
}
// The game's own clips and recap: allowed in the browser, with exact video links.
function fromGame(s) {
  return (s?.videos || []).map(v => ({ id: 'e:' + v.id, kind: 'watch', title: v.headline, text: '', source: 'ESPN', url: safe(v.links?.web?.href), pic: safe(v.thumbnail), video: safe(v.links?.source?.HD?.href || v.links?.source?.href), secs: v.duration, at: Date.parse(v.originalPublishDate), mod: Date.parse(v.lastModified || v.originalPublishDate) }));
}
const fromFeeds = f => [...(f?.news || []).map(i => ({ ...i, kind: 'read', text: '', pic: '' })), ...(f?.shows || []).map(i => ({ ...i, kind: 'listen', text: '', source: i.show }))];
function pool(espn, feeds, games = []) {
  const m = new Map(); for (const i of [...fromEspn(espn), ...games.flatMap(fromGame), ...fromFeeds(feeds)]) m.set(i.id, { ...m.get(i.id), ...i, text: i.text || m.get(i.id)?.text || '' });
  return [...m.values()].filter(i => i.at && i.title).sort((a, b) => b.at - a.at);
}

/* ---------- spoilers ---------- */
// Everything published OR rewritten from 15 minutes before the oldest unwatched kickoff on stays out: words, pictures, clips, episodes, counts.
const LIVE = /\b(live|updates?|tracker)\b/i; // pages that keep changing under an old date
const cutoff = unseen => unseen.length ? Math.min(...unseen.map(g => Date.parse(g.date))) - 9e5 : Infinity;
const allowed = (items, cut) => items.filter(i => i.at < cut && (i.mod || i.at) < cut && !(cut < Infinity && LIVE.test(i.title)));

/* ---------- choose ---------- */
const bare = n => n.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '');
function people(roster) {
  return (roster || []).map(a => ({ name: bare(a.name), full: a.name, pic: safe(a.photo), line: [a.no && 'No. ' + a.no, a.posName, [a.year?.toLowerCase(), a.from && 'from ' + a.from].filter(Boolean).join(' ')].filter(Boolean).join(', ') }));
}
// Full name first; then a surname standing alone ("Russell throws four"), if only one player has it and no other first name is in front.
const who = (t, P) => P.find(p => t.includes(p.name)) || P.find(p => { const s = p.name.split(' ').pop(); return s.length > 4 && P.filter(q => q.name.endsWith(' ' + s)).length === 1 && new RegExp(`(^|[a-z,:] )${s}\\b(?! [A-Z])`).test(t); });
const NEWSY = /\b(hires?|fires?|fired|re-signs?|signs|commits?|portal|draft|injur\w*|tears|out for|starting|starter|named|staying|returns?|departs?|departing|parts ways|MVP|award|All-American|beats?|win over)\b/i;
const FILLER = /^(\d+|three|five|ten) |\b(best|greatest|ranking|non-negotiables|obvious call|worn coin|is what \w+ fans|could pay|jumping-off|warning shot|eye-opening|live updates|how to watch|tracker|mailbag)\b/i;
const topic = t => /highlights/i.test(t) ? 'Highlights' : /portal/i.test(t) ? 'Portal' : /draft/i.test(t) ? 'Draft' : /coordinator|coach|DeBoer|Weis/i.test(t) ? 'Staff' : /bowl/i.test(t) ? 'Bowl' : /re-sign|return/i.test(t) ? "Back" : /recruit|commit|class/i.test(t) ? 'Signees' : 'Bama';
const STOP = new Set('alabama crimson tide football after with from into over this that what have will their two years season report says'.split(' '));
const words = t => new Set(t.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).map(w => w.replace(/'s$/, '')).filter(w => w.length > 3 && !STOP.has(w)));
const same = (a, b) => { if (a.p && b.p) return a.p.name === b.p.name && Math.abs(a.at - b.at) < 48 * H; const n = [...a.w].filter(x => b.w.has(x)).length; return n >= 3 && Math.abs(a.at - b.at) < 48 * H; };
function choose(items, { now, roster, seen = {}, game } = {}) {
  const P = people(roster), T = items.map(i => { const p = who(i.title, P); return { ...i, p, w: words(i.title), fresh: !seen[i.id] && now - i.at < 72 * H }; });
  const rate = i => {
    const h = (now - i.at) / H; let s = 6 - h / 10;
    if (i.source === 'ESPN') s += 1.5; if (i.kind === 'read' && NEWSY.test(i.title)) s += 3; if (FILLER.test(i.title)) s -= 5;
    if (i.pic || i.p?.pic) s += 3; if (i.kind === 'listen') s += i.show === 'The Dynasty' ? 4 : 2; if (i.kind === 'watch') s += 1; if (seen[i.id]) s -= 6;
    if (game && i.at > game.end && i.at < game.end + 36 * H) s += i.recap || /full highlights/i.test(i.title) ? 12 : 4;
    return s;
  };
  const best = T.map(i => [rate(i), i]).sort((a, b) => b[0] - a[0]).map(x => x[1]), three = [];
  for (const i of best) {
    if (three.length === 3) break;
    if (i.kind !== 'read' && three.some(t => t.kind === i.kind)) continue;
    if (three.some(t => same(t, i) || (!game && topic(i.title) !== 'Bama' && topic(i.title) === topic(t.title)))) continue; // three different subjects
    const other = three.length === 2 && three.every(t => t.kind === 'read') && i.kind === 'read' && best.find(x => x.kind !== 'read' && x.fresh && rate(x) > rate(i) - 5 && !three.some(t => same(t, x)));
    three.push(other || i); // one of the three is something to watch or hear, if there's a new one
  }
  const ids = new Set(three.map(i => i.id));
  return { three, rest: T.filter(i => i.kind === 'read' && !ids.has(i.id)), watch: T.filter(i => i.kind === 'watch' && (i.p || /Alabama|Bama|Tide|DeBoer/.test(i.title))), listen: T.filter(i => i.kind === 'listen') };
}
window.News = { fromEspn, fromGame, fromFeeds, pool, cutoff, allowed, choose, people, clip, ours };

/* ---------- draw ---------- */
const mins = s => s < 60 ? s + ' sec' : Math.round(s / 60) + ' min', clock = s => { s = Math.max(0, Math.round(s || 0)); const h = s / 3600 | 0, m = (s / 60 | 0) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const I = { play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor"/>', pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.4"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>' };
const ic = n => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
let S = null; // { el, now, items, C, seen, paused, game, last }
const part = () => { const h = new Date(S.now).getHours(); return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'; };
const ago = t => { const d = new Date(t), n = new Date(S.now), days = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? d.toLocaleDateString('en-US', { weekday: 'long' }) : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); };
// Strongest picture we honestly have: the story's photo, then the player's portrait, then the headline itself set large.
const art = (i, big) => { const pic = i.kind === 'listen' ? '' : i.pic, face = i.p?.pic;
  return `<div class="art ${pic ? '' : face ? 'face' : 'type'} ${i.kind}">${face ? `<img class="f" src="${esc(face)}" alt="${esc(i.p.full)}" onerror="this.parentNode.classList.replace('face','type');this.remove()">` : ''}${pic ? `<img class="p" src="${esc(pic)}" alt="" onerror="this.parentNode.classList.add('${face ? 'face' : 'type'}');this.remove()">` : ''}${face ? '' : `<span class="mark" aria-hidden="true">${i.kind === 'listen' ? '<i></i><i></i><i></i><i></i><i></i><i></i><i></i>' : esc(topic(i.title))}</span>`}${i.kind !== 'read' && !big ? `<span class="pb">${ic('play')}</span>` : ''}</div>`; };
const kindLine = i => i.kind === 'listen' ? `Listen, ${mins(i.secs)}` : i.kind === 'watch' ? 'Watch' + (i.secs ? ', ' + mins(i.secs) : '') : i.source;
const say = i => i.kind === 'listen' ? `With ${i.by}.` : i.text || (i.p ? `${i.p.full}: ${i.p.line}.` : '');
const vid = i => `<video controls playsinline autoplay preload="metadata" ${i.pic ? `poster="${esc(i.pic)}"` : ''} src="${esc(i.video)}"></video>`;

function draw() {
  const { C, paused, game } = S, news = C.three.filter(i => i.fresh).length, n = C.three.length, read = C.three.filter(i => S.seen[i.id]).length, done = n && read === n;
  const h = paused ? 'News is paused at kickoff' : game ? `Now you can read about ${esc(game.opp)}` : done ? 'You\'re all caught up' : n === 3 ? 'Three things this ' + part() : 'Alabama news';
  const sub = paused ? `Everything here was written before ${esc(paused.label)}. The rest opens when you finish the game.` : done ? 'Come back tomorrow, or keep looking around below.' : game ? 'We kept these until you\'d seen it for yourself.' : 'About a minute, start to finish.';
  const w = C.watch.filter(i => i.video).slice(0, 7), ep = C.listen[0], all = C.rest, nw = S.last ? all.filter(i => i.at > S.last).length : 0, split = all.slice(0, S.more ? 60 : Math.max(8, Math.min(nw + 3, 14)));
  S.el.innerHTML = `<div class="wrap news"><header class="nh"><div><h1>${h}</h1><p>${sub}</p></div>${paused ? `<button class="btn" data-n="game">Watch the game</button>` : n && !done ? `<button class="btn" data-n="open" data-i="${Math.max(0, C.three.findIndex(i => !S.seen[i.id]))}">${read ? 'Keep going' : 'Start'}</button>` : ''}</header>
  <div class="three">${C.three.map((i, k) => `<button class="story ${S.seen[i.id] ? 'read' : ''}" data-n="open" data-i="${k}">${art(i)}<span class="tt"><b>${esc(i.title)}</b><small>${S.seen[i.id] ? ic('check') + '<em>Done</em>' : `<em>${esc(kindLine(i))}</em>`}<em>${ago(i.at)}</em></small></span></button>`).join('')}</div>
  ${w.length ? `<h2 class="sec">Watch</h2><section class="card vst"><div class="vsc" id="screen">${stage(w[0])}</div><ul class="vup">${w.map((i, k) => `<li><button data-n="play" data-id="${esc(i.id)}" ${k ? '' : 'aria-current="true"'}><b>${esc(i.title)}</b><small>${i.secs ? mins(i.secs) + ', ' : ''}${ago(i.at)}</small></button></li>`).join('')}</ul></section>` : ''}
  ${ep ? `<h2 class="sec">Listen</h2>${listen(ep)}` : ''}
  ${split.length ? `<h2 class="sec">Everything else${nw ? `<span class="new">${nw} new</span>` : ''}</h2><ul class="card also">${split.map((i, k) => `${S.last && i.at <= S.last && k === nw && nw ? '<li class="mark2"><span>You\'ve seen everything below here</span></li>' : ''}<li>${paused && !i.text ? `<div class="row1">${line(i)}</div>` : paused || i.source === 'ESPN' ? `<button class="row1" data-n="one" data-id="${esc(i.id)}">${line(i)}</button>` : `<a class="row1" href="${esc(i.url)}" target="_blank" rel="noopener">${line(i)}</a>`}</li>`).join('')}${all.length > split.length ? '<li><button class="older" data-n="more">Show older stories</button></li>' : ''}</ul>` : ''}
  <p class="nend">${paused ? 'That\'s everything from before the game.' : 'That\'s everything for now.'}</p></div>`;
}
const line = i => { const pic = i.pic || i.p?.pic; return `<span><b>${esc(i.title)}</b><small>${esc(i.source)}, ${ago(i.at)}</small></span>${pic ? `<img class="${i.pic ? 'ph' : ''}" src="${esc(pic)}" alt="" loading="lazy" onerror="this.remove()">` : ''}`; };
const stage = i => `<button class="vbig" data-n="play" data-id="${esc(i.id)}" aria-label="Play ${esc(i.title)}">${art(i, true)}<span class="pb">${ic('play')}</span><span class="tt"><b>${esc(i.title)}</b></span></button>`;
const listen = e => `<section class="pod" data-ep="${esc(e.id)}"><div class="pt"><button class="pp" data-n="pod" data-id="${esc(e.id)}" aria-label="Play ${esc(e.title)}">${ic('play')}</button><div><h3>${esc(e.title)}</h3><p>${esc(e.show)} with ${esc(e.by)}</p></div></div><div class="bar1"><button data-n="skip" data-i="-15" aria-label="Back 15 seconds">−15</button><input type="range" min="0" max="${e.secs}" value="0" step="1" aria-label="Place in the episode"><button data-n="skip" data-i="30" aria-label="Ahead 30 seconds">+30</button></div><p class="tm"><span>0:00</span><span>${clock(e.secs)}</span></p>${e.chapters?.length ? `<div class="chap">${e.chapters.filter(c => !/^intro$/i.test(c[1])).map(c => `<button data-n="chap" data-id="${esc(e.id)}" data-i="${c[0]}">${esc(c[1])}<small>${clock(c[0])}</small></button>`).join('')}</div>` : ''}</section>`;

/* one player for the whole app, so an episode keeps going while he looks around */
const au = new Audio(); au.preload = 'none'; let epId = null;
const podUi = () => { const p = document.querySelector(`[data-ep="${epId && CSS.escape(epId)}"]`); if (!p) return; const r = p.querySelector('input'), d = au.duration || +r.max; if (document.activeElement !== r || !r.matches(':active')) r.value = au.currentTime; r.max = Math.round(d); r.style.setProperty('--f', 100 * au.currentTime / d + '%'); p.querySelector('.tm span').textContent = clock(au.currentTime); p.querySelector('.pp').innerHTML = ic(au.paused ? 'play' : 'pause'); };
['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(e => au.addEventListener(e, podUi));
au.addEventListener('error', () => { const p = document.querySelector('.pod .pt p'); if (p && epId) p.textContent = 'This episode won\'t play right now. Try again in a little while.'; podUi(); });
function pod(id, at) {
  const e = S.items.find(i => i.id === id); if (!e) return;
  document.querySelectorAll('video').forEach(v => v.pause());
  if (epId !== id) { epId = id; au.src = e.audio; mark(id); if ('mediaSession' in navigator && window.MediaMetadata) { navigator.mediaSession.metadata = new MediaMetadata({ title: e.title, artist: e.show }); navigator.mediaSession.setActionHandler('seekbackward', () => au.currentTime -= 15); navigator.mediaSession.setActionHandler('seekforward', () => au.currentTime += 30); } }
  if (at != null) { const go = () => { au.currentTime = at; }; au.readyState ? go() : au.addEventListener('loadedmetadata', go, { once: true }); au.play().catch(() => {}); } else au.paused ? au.play().catch(() => {}) : au.pause();
}
News.playing = () => !au.paused; News.hush = () => au.pause(); // one sound at a time
function mark(id) { if (!S.seen[id]) { S.seen[id] = S.now; S.save?.(S.seen); } }

/* ---------- the one-minute briefing ---------- */
const dlg = document.createElement('dialog'); dlg.className = 'brief'; document.body.append(dlg);
let at = 0, solo = null;
function slide() {
  const L = solo ? [solo] : S.C.three, end = at >= L.length, i = L[at];
  const bars = solo ? '' : `<div class="bars" role="img" aria-label="${end ? 'Finished' : `${at + 1} of ${L.length}`}">${L.map((_, k) => `<i class="${k <= at ? 'on' : ''}"></i>`).join('')}</div>`;
  if (end) dlg.innerHTML = `<div class="sl fin">${bars}<button class="bx" data-n="shut" aria-label="Close">${ic('x')}</button><div><span class="tick">${ic('check')}</span><h2>You're all caught up</h2><p>${S.paused ? 'The rest opens when you finish the game.' : `That's the Alabama news for this ${part()}.`}</p><div class="row"><button class="btn inv" data-n="puzzle">Play today's game</button><button class="link" data-n="shut">See everything else</button></div></div></div>`;
  else { mark(i.id);
    dlg.innerHTML = `<div class="sl"><div class="sp">${art(i, true)}${i.kind === 'watch' && i.video ? `<button class="pb" data-n="inplace" aria-label="Play">${ic('play')}</button>` : i.kind === 'listen' ? `<button class="pb" data-n="pod" data-id="${esc(i.id)}" aria-label="Play or pause">${ic('play')}</button>` : ''}</div>${bars}<button class="bx" data-n="shut" aria-label="Close">${ic('x')}</button>
    <div class="tx"><h2>${esc(i.title)}</h2>${say(i) ? `<p>${esc(say(i))}</p>` : ''}<p class="src">${esc(i.source)}, ${ago(i.at)}</p><div class="row">${solo ? '' : `<button class="btn" data-n="next">${at === L.length - 1 ? 'Finish' : 'Next'}</button>`}${i.kind === 'read' ? S.paused ? `<p class="hold">${ic('lock')}The full story opens after the game. Its page could show the score.</p>` : `<a class="btn quiet" href="${esc(i.url)}" target="_blank" rel="noopener">Read it on ${esc(i.source.replace('Bama Central on SI', 'SI'))}</a>` : ''}</div></div></div>`; }
  if (!dlg.open) dlg.showModal();
}
dlg.addEventListener('close', () => { dlg.innerHTML = ''; if (S.el.isConnected && S.el.querySelector('.news')) draw(); podUi(); });
let sx = null; dlg.addEventListener('pointerdown', e => { sx = e.target.closest('video,input') ? null : e.clientX; }); dlg.addEventListener('pointerup', e => { if (sx == null || solo) return; const d = e.clientX - sx; sx = null; if (d < -60 && at < S.C.three.length) { at++; slide(); } else if (d > 60 && at) { at--; slide(); } });
const fail = (v, i) => v.addEventListener('error', () => { v.outerHTML = `<div class="nov"><p>${S.paused ? 'This clip won\'t play here. You can see it after the game.' : window.CONFIG?.saved ? 'Clips play in the real app, not in this preview.' : 'This clip only plays on ESPN.'}</p>${S.paused ? '' : `<a class="btn inv" href="${esc(i.url)}" target="_blank" rel="noopener">Open ESPN</a>`}</div>`; }, { once: true });
const A = {
  open: b => { solo = null; at = +b.dataset.i; slide(); }, one: b => { solo = S.C.rest.find(i => i.id === b.dataset.id); at = 0; slide(); },
  next: () => { at++; slide(); }, shut: () => dlg.close(),
  play: b => { const i = S.items.find(x => x.id === b.dataset.id), s = document.getElementById('screen'); au.pause(); mark(i.id); s.innerHTML = vid(i); fail(s.firstChild, i); document.querySelectorAll('.vup button').forEach(x => x.toggleAttribute('aria-current', x.dataset.id === i.id)); s.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
  inplace: b => { const i = S.C.three[at], p = b.parentNode; au.pause(); p.innerHTML = vid(i); fail(p.firstChild, i); },
  pod: b => pod(b.dataset.id), chap: b => pod(b.dataset.id, +b.dataset.i), skip: b => { if (epId) au.currentTime = Math.max(0, au.currentTime + +b.dataset.i); },
  more: () => { S.more = true; draw(); },
  puzzle: () => { dlg.close(); S.onPuzzle?.(); }, game: () => S.onGame?.()
};
document.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b && A[b.dataset.n]) A[b.dataset.n](b); });
document.addEventListener('input', e => { if (e.target.matches('.pod input') && epId) { au.currentTime = +e.target.value; podUi(); } });

/* o: { el, espn, feeds, games:[summary], roster, unseen:[{date,label}], game:{opp,end}, seen, last, now, save, onPuzzle, onGame } */
News.show = o => { const now = o.now || Date.now(), items = allowed(pool(o.espn, o.feeds, o.games), cutoff(o.unseen || [])).filter(i => i.at <= now); S = { ...o, now, items, seen: o.seen || {}, paused: o.unseen?.[0] }; S.C = choose(items, { now, roster: o.roster, seen: { ...S.seen }, game: o.game }); draw(); return S; };
})();

// Gathers headlines (title, link, source, time) and podcast episodes. No article text, no pictures.
// Usage: node feeds.mjs <out.json> [previous.json] [fixturesDir]
import { readFile, writeFile } from 'node:fs/promises';
export const NEWS = [
  { id: 'si', name: 'Bama Central on SI', url: 'https://www.si.com/college/alabama/feed' },
  { id: 'bh', name: 'Bama Hammer', url: 'https://bamahammer.com/feed' },
];
export const SHOWS = [
  { id: 'dyn', name: 'The Dynasty', by: 'AJ McCarron, Trent Richardson and Chris Stewart', url: 'https://feeds.megaphone.fm/thedynasty' },
  { id: 'ttl', name: 'Tide Talk Live', by: 'Stacey Blackwood and Jake Thomas', url: 'https://feeds.simplecast.com/uLjIXRsA' },
];
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const text = s => String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m).replace(/\s+/g, ' ').trim();
const tag = (x, t) => (x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1];
const secs = s => String(s || '').split(':').reduce((a, b) => a * 60 + +b, 0);
const https = u => /^https:\/\//.test(u) ? u : '';
export const NOTFOOTBALL = /basketball|hoops|\bNBA\b|\bWNBA\b|softball|baseball|gymnast|volleyball|soccer|\bgolf\b|tennis|swim|rowing|wrestl|track and field|Nate Oats|Final Four|March Madness|\bbuckets\b|non-?conference|\b(5|five|four|three)-star guard|Game Central Rundown|\b\d{2,3}-\d{2,3} (loss|win)|Hawkeyes|Athletes of the Week|Hall of Fame Class/i;
// In winter these phrases mean basketball; in September they mean football.
const HOOPS = /NCAA Tournament|SEC (opener|play)\b|conference play|sports movies|\bseed\b/i, winter = at => [10, 11, 0, 1, 2].includes(new Date(at).getUTCMonth());
export const ball = i => !NOTFOOTBALL.test(i.title) && !(winter(i.at) && HOOPS.test(i.title));
// The blurb and photo caption are read to tell the sport, then thrown away.
const otherSport = x => { const t = text(x) + (x.match(/caption="([^"]*)"/) || [])[1]; return /basketball|Nate Oats|gymnast|softball|baseball|on the hardwood/i.test(t) && !/football|quarterback|linebacker|DeBoer|\bbowl\b/i.test(t); };
export function parseNews(xml, f) {
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(x => ({ id: f.id + ':' + text(tag(x, 'guid') || tag(x, 'link')), title: text(tag(x, 'title')), url: https(text(tag(x, 'link'))), source: f.name, at: new Date(text(tag(x, 'pubDate'))).getTime() }))
    .map((i, n) => ({ ...i, n })).filter(i => i.title && i.url && i.at && ball(i) && !otherSport((xml.match(/<item>[\s\S]*?<\/item>/g))[i.n])).map(({ n, ...i }) => i);
}
export function parseShow(xml, f) {
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).slice(0, 4).map(x => {
    const raw = (tag(x, 'content:encoded') || tag(x, 'description') || '').replace(/<\/(p|li|div)>|<br\s*\/?>/g, '\n');
    const chapters = raw.split('\n').map(l => text(l).match(/^\(?((?:\d+:)?\d{1,2}:\d{2})\)?\s*[-–:]?\s*(.{3,80})$/)).filter(Boolean).map(m => [secs(m[1]), m[2]]);
    return { id: f.id + ':' + text(tag(x, 'guid')), title: text(tag(x, 'title')), show: f.name, by: f.by, audio: https(text((x.match(/<enclosure[^>]*url="([^"]+)"/) || [])[1])), secs: secs(text(tag(x, 'itunes:duration'))), at: new Date(text(tag(x, 'pubDate'))).getTime(), chapters };
  }).filter(e => e.audio && e.at);
}
async function grab(f, dir) {
  if (dir) return readFile(`${dir}/${f.id}.xml`, 'utf8');
  const r = await fetch(f.url, { headers: { 'user-agent': 'rss-reader/1.0', accept: 'application/rss+xml, application/xml' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(r.status); return r.text();
}
export async function build(prev, dir, now = Date.now()) {
  const old = new Map([...(prev.news || []), ...(prev.shows || [])].map(i => [i.id, i])), out = { at: now, news: [], shows: [], failed: [] };
  for (const [key, list, parse] of [['news', NEWS, parseNews], ['shows', SHOWS, parseShow]]) for (const f of list) {
    try {
      const got = parse(await grab(f, dir), f); if (!got.length) throw new Error('empty');
      // A page can be rewritten after the game while keeping its old date. `mod` is when the title last changed; the app hides by the later of the two.
      out[key].push(...got.map(i => { const o = old.get(i.id); return { ...i, mod: o ? (o.title === i.title ? o.mod : now) : prev.at && prev.at > i.at ? now : i.at }; }));
    } catch (e) { // one broken feed never empties the page: keep what we had
      out.failed.push(`${f.id} ${e.message}`); out[key].push(...[...old.values()].filter(i => i.id.startsWith(f.id + ':')));
    }
  }
  out.news = out.news.filter(i => now - i.at < 21 * 864e5).sort((a, b) => b.at - a.at).slice(0, 80);
  out.shows.sort((a, b) => b.at - a.at); return out;
}
if (process.argv[1]?.endsWith('feeds.mjs')) {
  const [, , file, prevFile, dir] = process.argv;
  const prev = await readFile(prevFile || file, 'utf8').then(JSON.parse).catch(() => ({}));
  const o = await build(prev, dir); await writeFile(file, JSON.stringify(o));
  console.log(o.news.length, 'headlines,', o.shows.length, 'episodes', o.failed.length ? 'FAILED: ' + o.failed.join(', ') : '');
  if (o.failed.length === NEWS.length + SHOWS.length) process.exit(1);
}

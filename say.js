// Turns the feed's play text into a sentence a person would say. Anything it can't read falls back to Engine.tidy.
(function (root) {
  const E = root.Engine || (typeof require !== 'undefined' && require('./engine.js'));
  const last = n => n.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/, '').split(/[ .]/).pop().toLowerCase();
  // Everyone in the box score, so "#12 K.Russell" can become Keelon Russell.
  const men = sum => ((sum.boxscore || {}).players || []).flatMap(t => { const m = new Map(); (t.statistics || []).forEach(s => (s.athletes || []).forEach(a => a.athlete && m.set(a.athlete.id, { id: String(a.athlete.id), name: a.athlete.displayName, no: a.athlete.jersey || '', team: String(t.team.id) }))); return [...m.values()]; });
  const TOKEN = /#(\d+) ([A-Z][\w'’-]*\.\s?[A-Z][\w'’-]+(?: (?:Jr\.|Sr\.|II|III|IV)(?=[\s,;)]|$))?)/g;

  function play(g, p) {
    const M = g.men || [], bama = '333', opp = g.home.id === bama ? g.away : g.home, team = id => id === bama ? 'Alabama' : opp.name;
    const at = a => /^(ALA|ALAB|BAMA|ALABAMA)$/i.test(a) ? 'Alabama' : opp.name;
    const find = (no, n) => M.find(m => m.no === no && last(m.name) === last(n)) || M.find(m => last(m.name) === last(n) && m.name[0] === n[0]);
    let t = p.text.split(/The previous play is under|\(Original Play/)[0].replace(/^\(\d+:\d+\)\s*/, '').replace(/No Huddle-?\s?/, '').replace(/^Shotgun\s*/, '').replace(/ , /g, ' ').replace(/\b[A-Z]{3}: /, '');
    t = t.replace(/\b([A-Z][A-Za-z'’-]+(?: (?:Jr\.|Sr\.|II|III|IV))?), ([A-Z][A-Za-z.'’-]+)(?= (?:pass|rush|run)|,? for |, PENALTY|, Penalty|[,.] )/g, (_, a, b) => `${b} ${a[1] === a[1].toUpperCase() ? a[0] + a.slice(1).toLowerCase() : a}`).replace(/^(?:TEAM|Team) (?=pass|run|rush)/, 'Alabama Offense ').replace(/^(?=(?:run|rush|pass) )/, 'Alabama Offense ');
    t = t.replace(TOKEN, (_, no, n) => { const m = find(no, n); return '‹' + (m ? m.name : n.replace(/\.\s?/, '. ')) + '›'; });
    const N = '(?:‹([^›]+)›|([A-Z][\\w.\'’-]+(?: (?!FG|Yd|Penalty|PENALTY)[A-Z][\\w.\'’-]*)+))', nm = re => { const m = new RegExp(re.replace(/NAME/g, N)).exec(t); return m ? (m[1] || m[2] || '').replace(/[.,]$/, x => /Jr\.$|Sr\.$/.test(m[1] || m[2]) ? x : '') : ''; };
    const lead = nm('^\\s*NAME'), who = n => { const m = M.find(m => m.name === n); return n ? m || { name: n, no: '' } : null; };
    const run = m => m ? +m[1] : null;
    const yards = s => { let m; if (/for no gain|no gain/.test(s)) return 0; if (m = /loss of (\d+)/.exec(s) || /for (\d+) yards? loss/.exec(s)) return -m[1]; if (m = /(?:for|gain of) (-?\d+) y(?:ar)?ds?/i.exec(s) || /(\d+) Yd/.exec(s)) return +m[1]; return p.yards; };
    const y = n => `${n} yard${n === 1 ? '' : 's'}`, td = /TOUCHDOWN|for a TD| TD\b|Yd (Run|pass|Rush)|Touchdown/.test(t + p.type) && !/NO PLAY|nullified/i.test(t), first = /1ST down/i.test(t) && !td;
    const side = td && (p.kind === 'pass' && /intercept/i.test(t) ? p.team === bama ? opp.name : 'Alabama' : team(p.team));
    // Whose touchdown it was is read off the scoreboard where it can be. Returns are easy to credit to the wrong team.
    const k = td ? g.plays.indexOf(p) : -1, was = g.plays[k - 1], hb = g.home.id === bama, rise = h => k < 0 ? 0 : (h ? p.home : p.away) - (was ? h ? was.home : was.away : 0), real = rise(hb) >= 6 ? 'Alabama' : rise(!hb) >= 6 ? opp.name : '';
    const cheer = s => td ? ` Touchdown, ${real || s || side}${(real || s || side) === 'Alabama' ? '!' : '.'}` : first ? ' First down.' : '';
    const two = /attempt Successful|Two-point.*GOOD|for Two-Point/i.test(t) ? ' The two-point try is good, too.' : '';
    const fum = /fumble|muffed/i.test(t) ? (() => { const r = /recovered by (\w+)/.exec(t); return r ? ` He loses the ball, and ${at(r[1])} ${at(r[1]) === team(p.team) ? 'gets it back' : 'has it'}.`.replace('He loses the ball', 'Fumble').replace(', and', ':') : ' Fumble.'; })() : '';
    const out = (text, x = {}) => ({ text: text.replace(/Alabama Offense/g, team(p.team)).replace(/[‹›]/g, '').replace(/([JS]r\.)\./g, '$1').replace(/\s+/g, ' ').trim(), td, side: td ? side : '', ...x, ...(real ? { side: real } : {}) });

    const pen = /PENALTY ([A-Za-z]+)\s+([A-Z][A-Za-z' \/-]*?)\s*(?:\([^)]*\))?\s*(\d+) yards?/.exec(t) || (m => m && [m[0], m[1], m[3], m[2]])(/^([A-Za-z& ]+?) penalty (\d+) yard (.+?)(?: on .*)? accepted/i.exec(t)) || (m => m && [m[0], m[1], m[2], m[3]])(/^([A-Za-z& ]+?) Penalty,? ([A-Z][^(]+?)(?: on [^(]*)? \(-?(\d+) Yards?\)/i.exec(t)) || (m => m && [m[0], m[1], m[3] || 0, m[2]])(/penalty ([A-Z]{2,}) ([a-z][a-z ]+?)(?: \([^)]*\))? (\d+) yards/i.exec(t)) || (m => m && [m[0], m[1], 0, m[2]])(/^([A-Za-z&. ]+?) Penalty, ([^(]+?) (?:\(|to the)/i.exec(t));
    if (pen && !/^\d+$/.test(pen[3])) [pen[2], pen[3]] = [pen[3], pen[2]];
    const flag = pen ? `${pen[2].trim().toLowerCase().replace(/^./, c => c.toUpperCase())} on ${/^(ALA|BAMA|ALABAMA|Alab)/i.test(pen[1]) ? 'Alabama' : opp.name}${+pen[3] ? `, ${y(+pen[3])}` : ''}.` : '';
    if (pen && (/NO PLAY/.test(t) || p.kind === 'penalty' || !lead)) return out(flag + (/NO PLAY/.test(t) && !/^PENALTY/.test(t) ? ' That play doesn\'t count.' : ''), { flag: true });
    const more = flag && !/declined/.test(t) ? ' ' + flag : '';

    if (!t.trim()) return out('No details on this one.');
    if (/kneel/i.test(t)) return out(`${team(p.team)} takes a knee.`, { gain: yards(t) });
    if (/kickoff/i.test(t) && p.kind !== 'penalty') {
      const r = nm('(?:to the \\w+ ?-?\\d*,? |by |yds |yards )NAME (?:returns?|for)') , ry = run(/returns?(?:ed)? (?:for )?(\d+)/.exec(t)) ?? run(/return(?:ed)? by .*? for (\d+)/.exec(t));
      if (/touchback/i.test(t)) return out(`${lead} kicks it off. Touchback.`, { man: who(lead) });
      const s = p.scoring ? td && (r && who(r).team ? team(who(r).team) : p.home - 0 ? '' : '') || (td ? team(p.team === bama ? opp.id : bama) : '') : '';
      return r && ry != null ? out(`${r} brings the kick back ${y(ry)}.${td ? cheer(who(r).team ? team(who(r).team) : side) : ''}${fum}${more}`, { man: who(r), side: td ? (who(r).team ? team(who(r).team) : side) : '' }) : out(`${lead} kicks it off.${fum}${more}`, { man: who(lead) });
    }
    if (/\bpunt\b/i.test(t)) {
      const n = run(/punt (?:for )?(\d+)/.exec(t)), r = nm('(?:fair catch by |returned by |yds |to the \\w+ ?\\d+ )NAME(?= return| at|,| for)'), ry = run(/returns? (?:for )?(\d+)/.exec(t)) ?? run(/returned by .*? for (\d+)/.exec(t));
      return out(`${lead} punts it ${n == null ? 'away' : y(n)}.${/block/i.test(t) ? ' Blocked!' : /fair catch/i.test(t) ? ' Fair catch.' : r && ry ? ` ${r} brings it back ${ry}.` : ''}${td ? cheer(team(p.team === bama ? opp.id : bama)) : ''}${fum}${more}`, { man: who(lead), side: td ? team(p.team === bama ? opp.id : bama) : '' });
    }
    if (p.kind === 'fg' || /field goal|yd FG/i.test(t)) {
      const n = run(/from (\d+)/.exec(t)) ?? run(/(\d+) y(?:ar)?d/i.exec(t)), bad = /NO GOOD|MISSED/i.test(t), bl = /BLOCKED/i.test(t);
      return out(`${lead} tries it from ${n} yards. ${bl ? 'Blocked!' : bad ? 'No good.' : 'It\'s good.'}${td ? cheer(team(p.team === bama ? opp.id : bama)) : ''}`, { man: who(lead), fg: !bad && !bl, side: td ? team(p.team === bama ? opp.id : bama) : '' });
    }
    if (/extra point/i.test(t)) return out(`${lead} ${/MISSED/i.test(t) ? 'misses the extra point.' : 'adds the extra point.'}`, { man: who(lead) });
    if (/on-?side/i.test(t)) return out(`Onside kick! ${at((/recovered by (\w+)/.exec(t) || [])[1] || '')} has it.`);
    if (/two.?point/i.test(t) && !/^.{4,30} \d+ Y(ar)?d/.test(t)) return out(`Two-point try. ${/GOOD|for Two-Point/i.test(t) ? 'It\'s good.' : 'No good.'}`);
    if (/intercept/i.test(t)) {
      const r = nm('intercepted (?:by )?NAME'), ry = run(/returned for (\d+)/.exec(t)) ?? run(/return (?:for )?(\d+)/.exec(t));
      return out(`${lead} is picked off by ${r || 'the defense'}.${ry ? ` Brought back ${y(ry)}.` : ''}${cheer()}${fum}${more}`, { man: who(r), turn: true });
    }
    if (/sacked/i.test(t)) {
      const by = nm('sacked by NAME') || nm('\\(NAME'), n = yards(t);
      return out(`${lead} is sacked${by ? ' by ' + by : ''}. ${n ? `Loss of ${Math.abs(n)}.` : 'No gain.'}${td ? cheer(team(p.team === bama ? opp.id : bama)) : ''}${fum}${more}`, { man: who(by), gain: n });
    }
    if (/incomplete/i.test(t)) {
      const r = !/incomplete (short|deep) \w+ thrown to/.test(t) && nm('to NAME'), b = nm('broken up by NAME'), deep = /incomplete deep/.test(t);   // "thrown to ALA30" is a spot, not a man
      return out(`${lead} ${deep ? 'goes deep' : 'throws'}${r ? (deep ? ' for ' : ' to ') + r : ''}. ${b ? `Broken up by ${b}.` : 'Incomplete.'}${more}`, { man: who(lead), gain: 0 });
    }
    const old = new RegExp(`^${N} (\\d+) Yd pass from ${N}`).exec(t);
    if (old) { const a = old[1] || old[2], b = old[4] || old[5]; return out(`${b} to ${a}, ${y(+old[3])}.${cheer()}${two}`, { man: who(a), gain: +old[3] }); }
    if (/pass/i.test(t) && lead) {
      const r = nm('to NAME'), n = yards(t);
      if (r) return out(`${lead} to ${r} ${n > 0 ? `for ${n === 1 ? 'a yard' : y(n)}` : n < 0 ? `for a loss of ${-n}` : 'for no gain'}.${cheer()}${two}${fum}${more}`, { man: who(r), gain: n });
    }
    if (/\b(rush|run|scramble)/i.test(t) && lead) {
      const n = yards(t), w = /rush middle|up the middle/.test(t) ? ' up the middle' : /rush (left|right)/.test(t) ? ` to the ${/rush (left|right)/.exec(t)[1]}` : '';
      return out(`${lead} ${n > 14 ? 'breaks one' : n >= 0 ? 'runs' : 'is dropped'}${n >= 0 ? w : ''} ${n > 0 ? `for ${n === 1 ? 'a yard' : y(n)}` : n < 0 ? `for a loss of ${-n}` : 'for no gain'}.${cheer()}${two}${fum}${more}`, { man: who(lead), gain: n });
    }
    return out(E.tidy(p.text), { gain: p.yards });
  }

  // "1st and 10 at our 26". Alabama is always "our".
  function down(g, s, off) {
    if (!s || !(s.down > 0) || s.yardsToEndzone == null) return '';
    const bama = '333', y = s.yardsToEndzone, own = off === bama, spot = y === 50 ? 'midfield' : (y > 50) === own ? `our ${y > 50 ? 100 - y : y}` : `their ${y > 50 ? 100 - y : y}`;
    return `${['', '1st', '2nd', '3rd', '4th'][s.down]} and ${s.distance && s.distance < y ? s.distance : 'goal'} at ${spot}`;
  }
  const api = { men, play, down };
  if (typeof module !== 'undefined') module.exports = api; else root.Say = api;
})(typeof window !== 'undefined' ? window : globalThis);

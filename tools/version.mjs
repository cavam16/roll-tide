// Run after changing any file the app ships: node tools/version.mjs. It stamps sw.js, which is how devices learn there is a new version.
import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const at = new URL('../', import.meta.url), sw = readFileSync(new URL('sw.js', at), 'utf8'), h = createHash('sha256').update(sw.replace(/V = '[^']*'/, ''));
for (const f of /SHELL = \[(.*?)\]/s.exec(sw)[1].match(/'[^']+'/g).map(x => x.slice(1, -1)).filter(x => x !== './')) h.update(f).update(readFileSync(new URL(f, at)));
const v = 'v-' + h.digest('hex').slice(0, 10);
if (process.argv[2] === 'check') { if (!sw.includes(`V = '${v}'`)) { console.error('sw.js is out of date. Run: node tools/version.mjs'); process.exit(1); } console.log('ok, version', v); }
else { writeFileSync(new URL('sw.js', at), sw.replace(/V = '[^']*'/, `V = '${v}'`)); console.log(v); }

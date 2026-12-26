// Locks the letter Dad reads when he opens the gift. Run it again after every change to the letter.
// Usage: node tools/letter.mjs <letter.txt> <file holding the family code> [trip]  (with "trip", it locks the trip countdown instead)      Keep both files outside this repository.
import { readFile, writeFile } from 'node:fs/promises';
const [, , file, codeFile, name = 'letter'] = process.argv, here = p => new URL('../photos/' + p, import.meta.url), { subtle } = crypto;
const k = JSON.parse(await readFile(here('key.json'), 'utf8')), code = (await readFile(codeFile, 'utf8')).match(/\b[A-Z0-9]{12}\b/)[0], iv = crypto.getRandomValues(new Uint8Array(12));
const raw = await subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
const key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: Buffer.from(k.salt, 'base64'), iterations: k.iterations }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const check = await readFile(here('laugh.bin')); await subtle.decrypt({ name: 'AES-GCM', iv: check.subarray(0, 12) }, key, check.subarray(12)); // stops here if the code is wrong
const text = (await readFile(file, 'utf8')).trim(); await writeFile(here(`${name}.bin`), Buffer.concat([iv, Buffer.from(await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)))]));
console.log(`Locked ${text.length} characters into photos/${name}.bin`);

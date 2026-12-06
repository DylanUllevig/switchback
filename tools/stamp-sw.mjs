// Regenerates the offline file list + version in sw.js. Run after changing app files:
//   node tools/stamp-sw.mjs
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
const root = new URL('..', import.meta.url).pathname;
const include = ['index.html', 'manifest.webmanifest', 'css', 'js', 'vendor', 'icons'];
const files = [];
const walk = p => { const s = statSync(p); if (s.isDirectory()) readdirSync(p).forEach(f => walk(join(p, f))); else files.push(relative(root, p).split('\\').join('/')); };
include.forEach(i => walk(join(root, i)));
files.sort();
const h = createHash('sha1');
files.forEach(f => h.update(f).update(readFileSync(join(root, f))));
const version = h.digest('hex').slice(0, 10);
let sw = readFileSync(join(root, 'sw.js'), 'utf8');
sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
       .replace(/const ASSETS = \[[\s\S]*?\];/, `const ASSETS = [\n  './',\n${files.filter(f => !f.endsWith('LICENSE.txt')).map(f => `  './${f}',`).join('\n')}\n];`);
writeFileSync(join(root, 'sw.js'), sw);
console.log(`sw.js: ${files.length} files, version ${version}`);

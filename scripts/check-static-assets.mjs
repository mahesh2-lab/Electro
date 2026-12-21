import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.isFile()) yield path;
  }
}

const references = new Map();
for await (const file of files('src')) {
  if (!/\.(?:[jt]sx?|css)$/.test(file)) continue;
  const source = await readFile(file, 'utf8');
  for (const [, url] of source.matchAll(/(?:["'`]|url\()((?:\/(?:art|assets|showcase|audiofx)\/[^\s"'`()<>]+)|\/favicon\.svg)(?=["'`)]|\s)/g)) {
    const path = decodeURIComponent(url.split(/[?#]/)[0]);
    if (path.includes('${')) continue;
    if (!references.has(path)) references.set(path, []);
    references.get(path).push(file);
  }
}

const errors = [];
for (const [url, sources] of references) {
  if (!await stat(join('public', url.slice(1))).then(s => s.isFile(), () => false)) errors.push(`Missing ${url} (${sources.join(', ')})`);
}
let bytes = 0, count = 0;
for await (const file of files('public')) {
  count++;
  bytes += (await stat(file)).size;
  if (/\.(html|mjs|js)$/i.test(file)) errors.push(`Unexpected public demo or script: ${relative('.', file)}`);
}
console.log(`Checked ${references.size} asset URLs; ${count} public files (${(bytes / 1024 / 1024).toFixed(2)} MiB).`);
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }

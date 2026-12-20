import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

// Inventory only: file type and dependency license metadata are not proof of rights.
const root = process.cwd();
const entries = [];
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) await walk(path);
    else if (item.isFile()) {
      const data = await readFile(path);
      entries.push({ path: relative(root, path).split('\\').join('/'), sha256: createHash('sha256').update(data).digest('hex'), bytes: data.length, provenance: 'REVIEW_REQUIRED' });
    }
  }
}
await walk(join(root, 'public'));
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
const packages = Object.entries(lock.packages ?? {}).filter(([path, item]) => path && !item.dev).map(([path, item]) => ({ path, version: item.version ?? null, declaredLicense: item.license ?? null }));
entries.sort((a, b) => a.path.localeCompare(b.path));
packages.sort((a, b) => a.path.localeCompare(b.path));
const report = { assets: entries, productionDependencies: packages, disclaimer: 'Metadata only. Confirm source, authorship, redistribution permission, attribution and original license texts independently.' };
const output = process.argv[2];
if (output) await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ assets: entries.length, runtimePackages: packages.length, missingDeclaredLicense: packages.filter(p => !p.declaredLicense).length, output: output ?? null }));

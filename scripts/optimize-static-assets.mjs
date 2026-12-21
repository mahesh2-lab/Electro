import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const source = 'design-assets/originals';

async function optimizeImage(input, output) {
  const original = await readFile(input);
  const webp = await sharp(original).webp({ lossless: true, effort: 6 }).toBuffer();
  const pixels = (data) => sharp(data).ensureAlpha().raw().toBuffer();
  const before = await pixels(original);
  const after = await pixels(webp);
  if (before.length !== after.length) throw new Error(`Image dimensions changed: ${input}`);
  for (let i = 0; i < before.length; i += 4) {
    if (before[i + 3] !== after[i + 3] || (before[i + 3] !== 0 && !before.subarray(i, i + 3).equals(after.subarray(i, i + 3)))) {
      throw new Error(`Visible pixels changed: ${input}`);
    }
  }
  await writeFile(output, webp);
  console.log(`${output}: ${original.length} -> ${webp.length} bytes`);
}

// This specific animation uses only integer M/L/Z polygon paths. Relative
// line coordinates reduce its size without changing geometry or timing.
function decodePath(path) {
  const tokens = path.match(/[MLlZ]|-?\d+/g) ?? [];
  const commands = [];
  let mode, x = 0, y = 0, startX = 0, startY = 0;
  for (let i = 0; i < tokens.length;) {
    if (/^[MLlZ]$/.test(tokens[i])) mode = tokens[i++];
    if (mode === 'Z') {
      commands.push(['Z']); x = startX; y = startY; mode = undefined;
      continue;
    }
    const a = Number(tokens[i++]), b = Number(tokens[i++]);
    if (!Number.isInteger(a) || !Number.isInteger(b) || !mode) throw new Error('Unsupported smoke path');
    x = mode === 'l' ? x + a : a;
    y = mode === 'l' ? y + b : b;
    commands.push([mode === 'M' ? 'M' : 'L', x, y]);
    if (mode === 'M') { startX = x; startY = y; mode = 'L'; }
  }
  return commands;
}

function compactPath(path) {
  if (!/^(?:M-?\d+ -?\d+(?:L-?\d+ -?\d+)*Z)+$/.test(path)) throw new Error('Unexpected smoke vector format');
  const original = decodePath(path);
  let x = 0, y = 0, result = '', drawing = false;
  for (const [command, a, b] of original) {
    if (command === 'M') { result += `M${a} ${b}`; x = a; y = b; drawing = false; }
    else if (command === 'Z') { result += 'Z'; drawing = false; }
    else { result += `${drawing ? ' ' : 'l'}${a - x} ${b - y}`; x = a; y = b; drawing = true; }
  }
  if (JSON.stringify(decodePath(result)) !== JSON.stringify(original)) throw new Error('Smoke path geometry changed');
  return result.length < path.length ? result : path;
}

for (const file of await readdir(join(source, 'showcase'))) {
  if (file.endsWith('.png')) await optimizeImage(join(source, 'showcase', file), join('public/showcase', file.replace(/\.png$/, '.webp')));
}
await optimizeImage(join(source, 'art/login-circuit-raccoon.png'), 'public/art/login-circuit-raccoon.webp');
const smoke = await readFile(join(source, 'art/smoke-cloud.svg'), 'utf8');
const compact = smoke.replace(/ d="([^"]*)"/g, (_, path) => ` d="${compactPath(path)}"`);
await writeFile('public/art/smoke-cloud.svg', compact);
console.log(`public/art/smoke-cloud.svg: ${Buffer.byteLength(smoke)} -> ${Buffer.byteLength(compact)} bytes`);

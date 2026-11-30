import { readFile, readdir, access } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import assert from 'node:assert/strict';
const root = resolve(import.meta.dirname, '../app/dist');
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? walk(resolve(dir, entry.name)) : resolve(dir, entry.name)))).flat();
}
const files = await walk(root);
const html = await readFile(resolve(root, 'index.html'), 'utf8');
assert.match(html, /Nucleus 3D Viewer/);
for (const [, path] of html.matchAll(/(?:src|href)=["'](\/[^"']+)["']/g)) await access(resolve(root, path.slice(1)));
for (const file of ['draco_decoder.js','draco_decoder.wasm','draco_wasm_wrapper.js']) await access(resolve(root, 'draco/gltf', file));
const scripts = files.filter(file => file.endsWith('.js') && relative(root, file).startsWith('assets'));
assert(scripts.length > 0, 'No built application JavaScript');
const text = (await Promise.all(scripts.map(file => readFile(file, 'utf8')))).join('\n');
assert(text.includes('/api/v1'), 'Missing same-origin API route');
assert(!text.includes('192.168.0.230'), 'Private API origin leaked into the browser bundle');
assert(!files.some(file => /\.(glb|gltf|pdf|map)$/i.test(file)), 'Unexpected model, document or source map bundled');
console.log('Deployment artifact verified:', root);

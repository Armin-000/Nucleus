import { ModelApiClient } from '../app/src/model-api/client.ts';
const origin = process.env.MODEL_API_UPSTREAM?.trim();
const slug = process.env.VITE_MODEL_SLUG?.trim();
if (!origin || !slug) throw new Error('Set MODEL_API_UPSTREAM and VITE_MODEL_SLUG in .env.development.local.');
const client = new ModelApiClient({ baseUrl: new URL('/api/v1/', origin).href, modelSlug: slug });
const model = await client.loadModel();
console.log(`Model: ${model.name}\nSlug: ${model.slug}\nUUID: ${model.id}\nComponents: ${model.components.length}\nRevision: ${model.updatedAt ?? 'not supplied'}`);
const response = await fetch(model.fileUrl, { signal: AbortSignal.timeout(60_000), cache: 'no-store' });
if (!response.ok) throw new Error(`GLB download failed: HTTP ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
if (bytes.length < 20 || bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length || bytes.readUInt32LE(16) !== 0x4e4f534a || bytes.readUInt32LE(12) > bytes.length - 20) throw new Error('Invalid GLB 2.0 response.');
const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
const mismatches = [];
for (const component of model.components) {
  const node = json.nodes?.[component.nodeIndex];
  if (!node) mismatches.push(`${component.componentId}: missing node ${component.nodeIndex}`);
  else if (component.primitiveIndex === null && node.extras?.componentId?.toLowerCase() !== component.componentId) mismatches.push(`${component.componentId}: node extras.componentId = ${node.extras?.componentId ?? 'missing'}`);
  else if (component.primitiveIndex !== null && !json.meshes?.[node.mesh]?.primitives?.[component.primitiveIndex]) mismatches.push(`${component.componentId}: missing primitive ${component.primitiveIndex}`);
}
console.log(`GLB: ${(bytes.length / 1024 / 1024).toFixed(2)} MiB\nAnimations: ${(json.animations ?? []).map(item => item.name || '(unnamed)').join(', ') || 'none'}`);
const explodeClips = (json.animations ?? []).filter(item => /^explode(?:_|\s|$)/i.test(item.name ?? ''));
const channels = new Map();
for (const clip of explodeClips) for (const channel of clip.channels ?? []) {
  const target = channel.target;
  const key = `${target.node}:${target.path}`;
  const owners = channels.get(key) ?? [];
  owners.push(clip.name); channels.set(key, owners);
}
console.log(`Explode timeline: ${explodeClips.length} clips, ${channels.size} target channels`);
for (const [key, owners] of channels) if (owners.length > 1) console.warn(`Shared animation target ${key}: ${owners.join(', ')} (runtime checks keyframe compatibility)`);
console.log(`Laravel variant groups: ${model.variants.length}`);
for (const group of model.variants) {
  console.log(`Variant slot ${group.slotName} [${group.slotComponentId}]: ${group.options.map(option => `${option.label} [${option.componentId}]${option.isDefault ? ' (default)' : ''}`).join(', ')}`);
}
const paintNodes = (json.nodes ?? []).filter(node =>
  (json.meshes?.[node.mesh]?.primitives ?? []).some(primitive => json.materials?.[primitive.material]?.name === 'Paint_black'));
console.log(`Product color material Paint_black: ${paintNodes.length} node(s); ${paintNodes.length ? 'available' : 'not found'}`);
if (mismatches.length) throw new Error(`API / GLB UUID mapping errors:\n${mismatches.join('\n')}`);
console.log('API and GLB node UUIDs verified. Browser smoke test still required.');

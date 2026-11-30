import { ModelApiClient } from '../app/src/model-api/client.ts';
const origin = process.env.MODEL_API_UPSTREAM?.trim();
const name = process.env.VITE_MODEL_NAME?.trim();
if (!origin || !name) throw new Error('Set MODEL_API_UPSTREAM and VITE_MODEL_NAME in .env.development.local.');
const client = new ModelApiClient({ baseUrl: new URL('/api/v1/', origin).href, modelName: name });
const model = await client.loadModel();
console.log(`Model: ${model.name}\nUUID: ${model.id}\nComponents: ${model.components.length}\nRevision: ${model.updatedAt ?? 'not supplied'}`);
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
for (const component of model.components) {
  if (component.primitiveIndex !== null) continue;
  const extras = json.nodes?.[component.nodeIndex]?.extras;
  if (/_Slot$/i.test(component.nodeName) || extras?.variantGroup === true || typeof extras?.variantGroup === 'string') {
    const options = model.components.filter(item => item.parentId === component.componentId && item.primitiveIndex === null);
    console.log(`Variant slot ${component.nodeName}: ${options.map(item => `${item.name} [${item.componentId}]`).join(', ') || 'no options'}`);
  }
}
if (mismatches.length) throw new Error(`API / GLB UUID mapping errors:\n${mismatches.join('\n')}`);
console.log('API and GLB node UUIDs verified. Browser smoke test still required.');

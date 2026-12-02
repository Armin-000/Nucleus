import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModel } from '../app/src/model-api/parse.ts';
import { ModelApiClient } from '../app/src/model-api/client.ts';
import { discoverVariantGroups } from '../app/src/engine/ModelVariants.ts';
const modelId = '01900000-0000-7000-8000-000000000001';
const parentId = '01900000-0000-7000-8000-000000000002';
const optionA = '01900000-0000-7000-8000-000000000003';
const optionB = '01900000-0000-7000-8000-000000000004';
const docId = '01900000-0000-7000-8000-000000000005';
const newId = '01900000-0000-7000-8000-000000000006';
const base = 'http://localhost:3000/api/v1/';
const upstream = 'http://192.168.0.230/api/v1/';
const summary = (id = modelId) => ({ id, slug: 'nucleus', name: 'Nucleus', description: null, fileUrl: `${upstream}models/nucleus/file`, updatedAt: '2026-11-30T00:00:00Z' });
const component = (id, parent, index, name) => ({ componentId: id, parentId: parent, nodeIndex: index, primitiveIndex: null, nodeName: name, name, description: null, documents: [] });
const variantGroup = () => ({ slotComponentId: parentId, slotName: 'Battery_Slot', options: [{ label: 'short', componentId: optionA, isDefault: false }, { label: 'long', componentId: optionB, isDefault: true }] });
const fixture = (id = modelId) => ({ ...summary(id), variants: [variantGroup()], components: [component(parentId, null, 0, 'Battery_Slot'), component(optionA, parentId, 1, 'short'), { ...component(optionB, parentId, 2, 'long'), documents: [{ id: docId, name: 'Manual', mimeType: 'application/pdf', url: `${upstream}documents/${docId}/file` }] }] });
const response = data => Response.json({ data });
test('validates slug and hierarchy; derives depths', () => {
  assert.equal(parseModel({ data: fixture() }, base).slug, 'nucleus');
  assert.deepEqual(parseModel({ data: fixture() }, base).components.map(item => item.depth), [0,1,1]);
});
test('rejects duplicate UUIDs, missing parents, cycles, and bad IDs', () => {
  for (const mutate of [m => m.components.push(m.components[0]), m => m.components[1].parentId = newId, m => m.components[0].parentId = optionA, m => m.components[1].componentId = 'not-a-uuid']) {
    const data = fixture(); mutate(data); assert.throws(() => parseModel({ data }, base));
  }
});
test('requests one slug endpoint and rewrites assets to same-origin', async () => {
  const calls = [];
  const client = new ModelApiClient({ baseUrl: base, modelSlug: 'nucleus', fetchImpl: async (url, init) => { calls.push(url); assert.equal(init.cache, 'no-store'); return response(fixture()); } });
  const model = await client.loadModel();
  assert.deepEqual(calls, [`${base}models/nucleus`]);
  assert.deepEqual(model.variants, [variantGroup()]);
  assert.equal(model.fileUrl, `${base}models/nucleus/file`);
  assert.equal(model.components[2].documents[0].url, `${base}documents/${docId}/file`);
});
test('accepts reimported UUID and renamed display name for same slug', async () => {
  const client = new ModelApiClient({ baseUrl: base, modelSlug: 'nucleus', fetchImpl: async () => response({ ...fixture(newId), name: 'Nucleus V2' }) });
  const model = await client.loadModel();
  assert.equal(model.id, newId);
  assert.equal(model.name, 'Nucleus V2');
});
test('rejects invalid configured or returned slugs and mismatched asset route', async () => {
  for (const slug of ['', '../nucleus', 'Nucleus', 'nucleus/other']) {
    assert.throws(() => new ModelApiClient({ baseUrl: base, modelSlug: slug }), /VITE_MODEL_SLUG/);
  }
  for (const slug of [undefined, 'Nucleus', 'wrong']) {
    const client = new ModelApiClient({ baseUrl: base, modelSlug: 'nucleus', fetchImpl: async () => response({ ...fixture(), slug }) });
    await assert.rejects(client.loadModel(), /slug/);
  }
  const client = new ModelApiClient({ baseUrl: base, modelSlug: 'nucleus', fetchImpl: async () => response({ ...fixture(), fileUrl: `${upstream}models/wrong/file` }) });
  await assert.rejects(client.loadModel(), /Unexpected backend asset path/);
});
test('reports slug 404 without catalog or UUID fallback', async () => {
  const calls = [];
  const client = new ModelApiClient({ baseUrl: base, modelSlug: 'nucleus', fetchImpl: async url => { calls.push(url); return new Response('', { status: 404 }); } });
  await assert.rejects(client.loadModel(), /HTTP 404/);
  assert.deepEqual(calls, [`${base}models/nucleus`]);
});
test('uses Laravel labels, option UUIDs and default instead of GLB metadata', () => {
  const data = fixture();
  data.components[1].name = 'Unrelated display name';
  const model = parseModel({ data }, base);
  const registry = { getObject: () => ({ userData: { defaultVariant: 'short', variantGroup: 'Ignored GLB label' } }) };
  const [group] = discoverVariantGroups(model, registry);
  assert.equal(group.label, 'Battery');
  assert.equal(group.defaultId, optionB);
  assert.deepEqual(group.options, [{ id: optionA, label: 'short' }, { id: optionB, label: 'long' }]);
});
test('normalizes a single variant object and respects an explicit empty list', () => {
  const data = fixture();
  data.variants = variantGroup();
  assert.deepEqual(parseModel({ data }, base).variants, [variantGroup()]);
  data.variants = [];
  const model = parseModel({ data }, base);
  assert.deepEqual(discoverVariantGroups(model, { getObject: () => ({ userData: { variantGroup: true } }) }), []);
});
test('rejects missing or malformed variant configuration', () => {
  for (const mutate of [
    m => delete m.variants,
    m => m.variants = null,
    m => m.variants = 'invalid',
    m => m.variants[0].slotComponentId = newId,
    m => m.variants[0].slotName = '',
    m => m.variants.push(variantGroup()),
    m => m.variants[0].options = [],
    m => m.variants[0].options[0].componentId = newId,
    m => m.variants[0].options[0].componentId = parentId,
    m => m.variants[0].options[0].componentId = optionB,
    m => m.variants[0].options[0].label = '',
    m => m.variants[0].options[0].isDefault = 'false',
    m => m.variants[0].options[1].isDefault = false,
    m => m.variants[0].options[0].isDefault = true,
    m => m.components[1].parentId = null,
    m => { m.components[1].nodeIndex = 0; m.components[1].primitiveIndex = 0; },
  ]) {
    const data = fixture(); mutate(data);
    assert.throws(() => parseModel({ data }, base), /variants/);
  }
});
test('rejects variant UUIDs absent from the runtime registry', () => {
  const model = parseModel({ data: fixture() }, base);
  assert.throws(() => discoverVariantGroups(model, { getObject: id => id === optionB ? null : {} }), /missing from the GLB registry/);
});

test('registry binds exact GLB component UUID and rejects a different one', async () => {
  const { ModelComponentRegistry } = await import('../app/src/engine/ModelComponentRegistry.ts');
  const model = parseModel({ data: fixture() }, base);
  const make = id => ({ userData: { componentId: id }, parent: null, children: [], traverse(visitor) { visitor(this); for (const child of this.children) child.traverse(visitor); } });
  const root = make(undefined); const parent = make(parentId); const a = make(optionA); const b = make(optionB);
  root.children = [parent]; parent.parent = root; parent.children = [a,b]; a.parent = parent; b.parent = parent;
  const associations = new Map([[parent,{nodes:0}],[a,{nodes:1}],[b,{nodes:2}]]);
  const registry = new ModelComponentRegistry(root,model,associations);
  assert.equal(registry.getObject(optionB), b);
  assert.equal(registry.getIdForObject(a), optionA);
  assert.deepEqual(registry.getPath(optionB), ['Battery_Slot','long']);
  b.userData.componentId = newId;
  assert.throws(() => new ModelComponentRegistry(root,model,associations), /UUID mismatch/);
});

test('GLB cache is keyed by slug and invalidated by revision or UUID, not display name', async () => {
  const { loadVersionedGlb } = await import('../app/src/model-api/glbCache.ts');
  const originalFetch = globalThis.fetch;
  const originalCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  const entries = new Map();
  let downloads = 0;
  const bytes = new ArrayBuffer(24);
  const view = new DataView(bytes);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, 24, true);
  view.setUint32(12, 4, true);
  view.setUint32(16, 0x4e4f534a, true);
  try {
    Object.defineProperty(globalThis, 'caches', { configurable: true, value: { open: async () => ({
      match: async key => entries.get(key)?.clone(),
      put: async (key, response) => { entries.set(key, response.clone()); },
    }) } });
    globalThis.fetch = async (url, init) => { downloads++; assert.equal(init.cache, 'no-store'); return new Response(bytes); };
    const model = { ...summary(), fileUrl: `${base}models/nucleus/file` };
    const load = value => loadVersionedGlb(value, async data => data.byteLength);
    assert.equal(await load(model), 24);
    await load({ ...model, name: 'Renamed' });
    assert.equal(downloads, 1);
    const revised = { ...model, updatedAt: '2026-12-02T10:35:04Z' };
    await load(revised);
    assert.equal(downloads, 2);
    await load({ ...revised, id: newId });
    assert.equal(downloads, 3);
    assert.equal(entries.size, 1);
    assert.equal([...entries.keys()][0], 'http://localhost:3000/__nucleus_glb_cache__/nucleus');
    await load({ ...model, updatedAt: null });
    await load({ ...model, updatedAt: null });
    assert.equal(downloads, 5);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCaches) Object.defineProperty(globalThis, 'caches', originalCaches);
    else delete globalThis.caches;
  }
});

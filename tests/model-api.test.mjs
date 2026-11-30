import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModel, parseModelList } from '../app/src/model-api/parse.ts';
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
const summary = (id = modelId) => ({ id, name: 'Nucleus', description: null, fileUrl: `${upstream}models/${id}/file`, updatedAt: '2026-11-30T00:00:00Z' });
const component = (id, parent, index, name) => ({ componentId: id, parentId: parent, nodeIndex: index, primitiveIndex: null, nodeName: name, name, description: null, documents: [] });
const fixture = (id = modelId) => ({ ...summary(id), components: [component(parentId, null, 0, 'Battery_Slot'), component(optionA, parentId, 1, 'short'), { ...component(optionB, parentId, 2, 'long'), documents: [{ id: docId, name: 'Manual', mimeType: 'application/pdf', url: `${upstream}documents/${docId}/file` }] }] });
const response = data => Response.json({ data });
test('validates catalog and hierarchy; derives depths', () => {
  assert.equal(parseModelList({ data: [summary()] }, base)[0].id, modelId);
  assert.deepEqual(parseModel({ data: fixture() }, base).components.map(item => item.depth), [0,1,1]);
});
test('rejects duplicate UUIDs, missing parents, cycles, and bad IDs', () => {
  for (const mutate of [m => m.components.push(m.components[0]), m => m.components[1].parentId = newId, m => m.components[0].parentId = optionA, m => m.components[1].componentId = 'not-a-uuid']) {
    const data = fixture(); mutate(data); assert.throws(() => parseModel({ data }, base));
  }
});
test('looks up model by name, then UUID; rewrites asset URLs to same-origin', async () => {
  const calls = [];
  const client = new ModelApiClient({ baseUrl: base, modelName: 'Nucleus', fetchImpl: async (url, init) => { calls.push(url); assert.equal(init.cache, 'no-store'); return calls.length === 1 ? response([{ ...summary(newId), name: 'EcoCube' }, summary()]) : response(fixture()); } });
  const model = await client.loadModel();
  assert.deepEqual(calls, [`${base}models`, `${base}models/${modelId}`]);
  assert.equal(model.fileUrl, `${base}models/${modelId}/file`);
  assert.equal(model.components[2].documents[0].url, `${base}documents/${docId}/file`);
});
test('re-resolves UUID on stale 404; does not choose arbitrary model', async () => {
  let calls = 0;
  const client = new ModelApiClient({ baseUrl: base, modelName: 'Nucleus', fetchImpl: async () => { calls++; return [response([summary()]), new Response('', { status: 404 }), response([summary(newId)]), response(fixture(newId))][calls-1]; } });
  assert.equal((await client.loadModel()).id, newId);
  assert.equal(calls, 4);
  const duplicate = new ModelApiClient({ baseUrl: base, modelName: 'Nucleus', fetchImpl: async () => response([summary(), summary(newId)]) });
  await assert.rejects(duplicate.loadModel(), /2 models named/);
});
test('discovers slot options from API UUIDs, and honors GLB default metadata', () => {
  const model = parseModel({ data: fixture() }, base);
  const registry = { getObject: id => ({ userData: id === parentId ? { defaultVariant: 'long' } : {} }) };
  const [group] = discoverVariantGroups(model, registry);
  assert.equal(group.label, 'Battery');
  assert.equal(group.defaultId, optionB);
  assert.deepEqual(group.options.map(option => option.id), [optionA, optionB]);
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

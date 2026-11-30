import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MODEL_COLORS, ModelColors } from '../app/src/engine/ModelColors.ts';

function setup() {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ name: 'Paint_black', color: 0x191919, metalness: .6, roughness: .4 });
  const hiddenPaint = paint.clone();
  const other = new THREE.MeshStandardMaterial({ name: 'metallic_gold_05', color: 0xd4af37 });
  const geometry = new THREE.BoxGeometry();
  root.add(new THREE.Mesh(geometry, [paint, other]), new THREE.Mesh(geometry, paint));
  const hidden = new THREE.Mesh(geometry, hiddenPaint); hidden.visible = false; root.add(hidden);
  return { root, paint, hiddenPaint, other, hidden };
}

test('changes only the intended material, including hidden variants, and preserves surface properties', () => {
  const { root, paint, hiddenPaint, other, hidden } = setup();
  const originalOther = other.color.clone();
  const colors = new ModelColors(root);
  assert.equal(colors.available, true);
  for (const id of ['brown', 'beige']) {
    colors.apply(id);
    const rgb = MODEL_COLORS.find(option => option.id === id).rgb;
    assert.deepEqual(paint.color.toArray(), [...rgb]);
    assert.deepEqual(hiddenPaint.color.toArray(), [...rgb]);
    assert.ok(other.color.equals(originalOther));
    assert.equal(paint.metalness, .6); assert.equal(paint.roughness, .4);
    assert.equal(hidden.visible, false);
  }
});

test('black restores each original color exactly', () => {
  const { root, paint, hiddenPaint } = setup();
  hiddenPaint.color.setHex(0x222222);
  const original = paint.color.clone(), hiddenOriginal = hiddenPaint.color.clone();
  const colors = new ModelColors(root);
  colors.apply('beige'); colors.apply('black');
  assert.ok(paint.color.equals(original)); assert.ok(hiddenPaint.color.equals(hiddenOriginal));
});

test('a model with no supported paint material has no color controls', () => {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'other' })));
  const colors = new ModelColors(root);
  assert.equal(colors.available, false);
  colors.apply('brown');
});

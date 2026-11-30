import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createExplodeClip, ExplodeTimeline } from '../app/src/engine/ExplodeTimeline.ts';
const setup = () => {
  const root = new THREE.Group();
  const a = new THREE.Object3D(); a.name = 'partA'; root.add(a);
  const b = new THREE.Object3D(); b.name = 'partB'; root.add(b);
  const track = (name, end) => new THREE.VectorKeyframeTrack(`${name}.position`, [0,1], [0,0,0,...end]);
  const clips = [new THREE.AnimationClip('Explode_A', 1, [track('partA',[2,0,0])]), new THREE.AnimationClip('Explode_B', 1, [track('partB',[0,3,0])])];
  return {root,a,b,clips,track};
};
const step = (animation,n=25) => { for(let i=0;i<n;i++) animation.update(.05); };
test('all published explode tracks play together; reverse returns to assembled pose', () => {
  const {root,a,b,clips} = setup(); const animation = new ExplodeTimeline(root,clips);
  assert.equal(animation.available,true); animation.setExploded(true); step(animation);
  assert.deepEqual(a.position.toArray(),[2,0,0]); assert.deepEqual(b.position.toArray(),[0,3,0]);
  animation.setExploded(false); step(animation);
  assert.deepEqual(a.position.toArray(),[0,0,0]); assert.deepEqual(b.position.toArray(),[0,0,0]);
  animation.dispose();
});
test('reversing mid-flight and sampling camera bounds does not jump the model', () => {
  const {root,a,clips} = setup(); const animation = new ExplodeTimeline(root,clips);
  animation.setExploded(true); step(animation,5); const before = a.position.x;
  assert.ok(before > 0 && before < 2);
  assert.equal(animation.measureAt(true, () => a.position.x),2);
  assert.equal(a.position.x,before); animation.setExploded(false); step(animation);
  assert.equal(a.position.x,0); animation.dispose();
});
test('deduplicates identical channels and rejects conflicting channels', () => {
  const {root,clips,track} = setup();
  assert.equal(createExplodeClip([...clips,clips[0]]).tracks.length,2);
  const conflict = new THREE.AnimationClip('Explode_conflict',1,[track('partA',[4,0,0])]);
  const animation = new ExplodeTimeline(root,[...clips,conflict]);
  assert.equal(animation.available,false); assert.match(animation.warning,/Conflicting/); animation.dispose();
  assert.equal(createExplodeClip([]),null);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { capsule, capsuleProfile, mergeParts, part, placed, variantGeometry } from './parts.ts';

test('a tapered capsule runs from its top sphere down to a thinner bottom sphere', () => {
  const profile = capsuleProfile(0.09, 0.06, 0.4);
  const first = profile[0];
  const last = profile[profile.length - 1];
  assert.ok(first && last);
  assert.ok(Math.abs(first[1] + 0.46) < 1e-9);
  assert.ok(Math.abs(last[1] - 0.09) < 1e-9);
  for (let i = 1; i < profile.length; i++) assert.ok((profile[i]?.[1] ?? 0) >= (profile[i - 1]?.[1] ?? 0), 'the profile climbs');
  const position = capsule(0.09, 0.06, 0.4, 14).getAttribute('position');
  let widest = 0;
  for (let i = 0; i < position.count; i++) widest = Math.max(widest, Math.hypot(position.getX(i), position.getZ(i)));
  assert.ok(Math.abs(widest - 0.09) < 0.002, `widest ${widest}`);
});

test('placed parts keep their own turn and offset, then take the group move', () => {
  const [moved] = placed([part(new THREE.BoxGeometry(0.1, 0.1, 0.1), 0xffffff, [0, -1, 0])], [2, 0, 0], [0, 0, Math.PI / 2]);
  assert.ok(moved);
  const centre = new THREE.Box3().setFromBufferAttribute(moved.geometry.getAttribute('position') as THREE.BufferAttribute).getCenter(new THREE.Vector3());
  assert.ok(centre.distanceTo(new THREE.Vector3(3, 0, 0)) < 1e-6, `centre ${centre.toArray()}`);
});

test('variant pieces fold into a hidden point until their morph target opens them', () => {
  const shared = [part(new THREE.BoxGeometry(1, 1, 1), 0xffffff)];
  const first = [part(new THREE.SphereGeometry(0.3, 12, 6), 0xffffff, [0, 2, 0])];
  const second = [part(new THREE.SphereGeometry(0.2, 12, 6), 0xffffff, [0, -2, 0])];
  const tuck = [0, 0.1, 0] as const;
  const geometry = variantGeometry(shared, [first, second], tuck);
  const real = mergeParts([...shared, ...first, ...second]).getAttribute('position');
  const base = geometry.getAttribute('position');
  const targets = geometry.morphAttributes.position;
  assert.ok(targets);
  assert.equal(targets.length, 2);
  assert.ok(geometry.morphTargetsRelative);
  const sharedCount = mergeParts(shared).getAttribute('position').count;
  const firstCount = mergeParts(first).getAttribute('position').count;
  for (let i = 0; i < base.count; i++) {
    const inShared = i < sharedCount;
    const inFirst = !inShared && i < sharedCount + firstCount;
    if (inShared) assert.equal(base.getY(i), real.getY(i));
    else assert.ok(Math.abs(base.getY(i) - tuck[1]) < 1e-6);
    const open = inFirst ? targets[0] : inShared ? null : targets[1];
    const shown = base.getY(i) + (open ? open.getY(i) : 0);
    assert.ok(Math.abs(shown - real.getY(i)) < 1e-6);
  }
});

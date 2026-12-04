import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createFlaggerView, FLAGGER, type FlaggerView } from './flagger-view.ts';

const DT = 1 / 60;

function part(view: FlaggerView, name: string): THREE.Object3D {
  const found = view.object.getObjectByName(name);
  assert.ok(found, `no ${name}`);
  return found;
}

function flagHeight(view: FlaggerView): number {
  view.object.updateMatrixWorld(true);
  const flag = part(view, 'flag');
  assert.ok(flag instanceof THREE.Mesh);
  const centre = flag.geometry.boundingSphere;
  assert.ok(centre);
  return flag.localToWorld(centre.center.clone()).y;
}

test('the starter is a few meshes placed where she is told', () => {
  const view = createFlaggerView();
  const meshes: THREE.Mesh[] = [];
  view.object.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });
  assert.equal(meshes.length, 5, 'body, two legs, the flag arm and the flag');
  assert.equal(meshes.filter((mesh) => mesh.castShadow).length, 2, 'only the body and the flag cast shadows');
  view.object.updateMatrixWorld(true);
  const height = new THREE.Box3().setFromObject(part(view, 'figure')).max.y;
  assert.ok(height > 1.72 && height < 1.85, `${height} m with her cap on`);
  view.place(4, -20, Math.PI / 2);
  assert.deepEqual(view.object.position.toArray(), [4, 0, -20]);
});

test('she raises the flag, sweeps it down at go, then steps aside and waves it overhead', () => {
  const view = createFlaggerView();
  for (let t = 0; t < 1; t += DT) view.update('ready', 3, 0, DT);
  const ready = flagHeight(view);
  assert.ok(ready > 1.8, `flag at ${ready} m when ready`);
  let shaken = 0;
  let previous = part(view, 'flag-arm').rotation.x;
  for (let left = 3; left > 0; left -= DT) {
    view.update('countdown', left, 0, DT);
    const now = part(view, 'flag-arm').rotation.x;
    shaken = Math.max(shaken, Math.abs(now - previous));
    previous = now;
  }
  assert.ok(shaken > 0.02, 'the flag gives a shake each second');
  let lowest = Infinity;
  for (let t = 0; t < FLAGGER.sweepHold; t += DT) {
    view.update('running', 0, t, DT);
    lowest = Math.min(lowest, flagHeight(view));
  }
  assert.ok(lowest < ready - 1, `the sweep only dropped the flag to ${lowest} m`);
  for (let t = FLAGGER.sweepHold; t < 3; t += DT) view.update('running', 0, t, DT);
  assert.ok(Math.abs(part(view, 'figure').position.x - FLAGGER.stepAside) < 0.2);
  assert.ok(flagHeight(view) > 1.8);
  for (let t = 0; t < 2; t += DT) view.update('over', 0, 3 + t, DT);
  assert.ok(Math.abs(part(view, 'figure').position.x - FLAGGER.stepAside) < 0.2);
  const rest = flagHeight(view);
  assert.ok(rest > 0 && rest < 1.2, `flag rests at ${rest} m`);
});

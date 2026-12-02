import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROPS, propFootprint } from './props.ts';
import { buildTown, insideRect, LAYOUT, slabHeightAt, TOWN } from './town.ts';

const town = buildTown();

test('the town is the same every time for the same seed', () => {
  assert.deepEqual(buildTown(), town);
  assert.notDeepEqual(buildTown(7).props, town.props);
});

test('every block in the layout is built', () => {
  assert.equal(town.blocks.length, LAYOUT.length * LAYOUT.length);
  assert.ok(town.buildings.length >= 30, `${town.buildings.length} buildings`);
  assert.ok(town.ramps.length >= 4);
});

test('the car spawns on open road', () => {
  const { x, z } = town.spawn;
  assert.equal(slabHeightAt(town, x, z), 0);
  assert.ok(!town.buildings.some((building) => insideRect(building, x, z, 3)));
  for (const prop of town.props) assert.ok(Math.hypot(prop.x - x, prop.z - z) > 8, `${prop.kind} at ${prop.x}, ${prop.z} crowds the spawn`);
});

test('there is plenty to smash, of every kind', () => {
  assert.ok(town.props.length > 250, `${town.props.length} props`);
  for (const kind of Object.keys(PROPS)) assert.ok(town.props.some((prop) => prop.kind === kind), `no ${kind}`);
});

test('no prop starts inside a building, a pillar or another prop', () => {
  for (const prop of town.props) {
    const reach = propFootprint(PROPS[prop.kind]);
    assert.ok(!town.buildings.some((building) => insideRect(building, prop.x, prop.z, reach - 0.01)), `${prop.kind} inside a building`);
    assert.ok(!town.pillars.some((pillar) => Math.hypot(prop.x - pillar.x, prop.z - pillar.z) < pillar.radius + reach), `${prop.kind} inside a pillar`);
    assert.ok(Math.abs(prop.x) < town.size / 2 && Math.abs(prop.z) < town.size / 2);
  }
  for (let i = 0; i < town.props.length; i++) {
    for (let j = i + 1; j < town.props.length; j++) {
      const a = town.props[i], b = town.props[j];
      if (!a || !b) continue;
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= propFootprint(PROPS[a.kind]) + propFootprint(PROPS[b.kind]), `${a.kind} overlaps ${b.kind}`);
    }
  }
});

test('buildings sit inside their block with room for the sidewalk', () => {
  for (const building of town.buildings) {
    const block = town.blocks.find((candidate) => insideRect(candidate, building.x, building.z));
    assert.ok(block);
    assert.ok(Math.abs(building.x - block.x) + building.w / 2 <= TOWN.blockSize / 2 - TOWN.inset + 0.01);
    assert.ok(Math.abs(building.z - block.z) + building.d / 2 <= TOWN.blockSize / 2 - TOWN.inset + 0.01);
  }
});

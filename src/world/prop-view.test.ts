import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROPS } from '../../sim/props.ts';
import { mergeParts } from './parts.ts';
import { PROP_LOOK, parkedParts } from './prop-view.ts';

const PARKED = { triangles: 3400, slack: 0.15 } as const;

test('a parked car stays cheap because the town draws many of them', () => {
  const geometry = mergeParts(parkedParts());
  const count = (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
  assert.ok(count <= PARKED.triangles, `${count}`);
});

test('a parked car splits into paint and fittings and fits its physics box', () => {
  const parts = parkedParts();
  assert.ok(parts.some((piece) => piece.colour === PROP_LOOK.bodyWhite));
  assert.ok(parts.some((piece) => piece.colour !== PROP_LOOK.bodyWhite));
  const shape = PROPS.parked.shape;
  assert.ok(shape.type === 'box');
  const geometry = mergeParts(parts);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box);
  assert.ok(box.max.x <= shape.halfX + PARKED.slack && box.max.z <= shape.halfZ + PARKED.slack, 'footprint');
  assert.ok(box.max.y <= shape.halfY + PARKED.slack && box.min.y >= -shape.halfY - PARKED.slack, 'height');
});

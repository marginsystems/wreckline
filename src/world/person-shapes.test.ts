import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { mergeParts, type Part } from './parts.ts';
import { armParts, BODY, capParts, HAIR_STYLES, hairParts, headParts, legParts, skirtParts, torsoParts } from './person-shapes.ts';

const W = 0xffffff;

function bounds(parts: readonly Part[]): THREE.Box3 {
  return new THREE.Box3().setFromBufferAttribute(mergeParts(parts).getAttribute('position') as THREE.BufferAttribute);
}

function widthAt(parts: readonly Part[], y: number): number {
  const position = mergeParts(parts).getAttribute('position');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let widest = 0;
  for (let i = 0; i < position.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      a.fromBufferAttribute(position, i + k);
      b.fromBufferAttribute(position, i + ((k + 1) % 3));
      if ((a.y - y) * (b.y - y) > 0 || a.y === b.y) continue;
      widest = Math.max(widest, Math.abs(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)));
    }
  }
  return widest;
}

const torso = torsoParts({ shirt: W, collar: W, belt: W, buckle: W });
const head = headParts({ skin: W, ink: W });

test('a standing figure is about 1.75 m from sole to crown', () => {
  const crown = bounds(head).max.y;
  const sole = bounds(legParts({ trousers: W, shoe: W, sole: W, boot: null })).min.y + BODY.hipY;
  assert.ok(Math.abs(sole) < 0.005, `sole at ${sole}`);
  assert.ok(crown - sole > 1.72 && crown - sole < 1.8, `${crown - sole} m tall`);
});

test('the torso is a shaped body: chest wider than waist, hips and shoulders rounded', () => {
  const body = torso.slice(0, 1);
  const chest = widthAt(body, BODY.torso.chestY);
  const waist = widthAt(body, BODY.torso.waistY);
  assert.ok(chest > waist * 1.25, `chest ${chest} waist ${waist}`);
  assert.ok(widthAt(body, 1.46) < chest * 0.8, 'the shoulders round in towards the neck');
});

test('limbs taper: upper arm over forearm, thigh over shin, with big mitts and shoes', () => {
  const arm = armParts({ sleeve: W, hand: W, cuff: null });
  const leg = legParts({ trousers: W, shoe: W, sole: W, boot: null });
  const upper = widthAt(arm.slice(0, 1), -0.08);
  const fore = widthAt(arm.slice(1, 2), -0.4);
  assert.ok(upper > fore, `upper ${upper} fore ${fore}`);
  const thigh = widthAt(leg.slice(1, 2), -0.15);
  const shin = widthAt(leg.slice(2, 3), -0.6);
  assert.ok(thigh > shin * 1.2, `thigh ${thigh} shin ${shin}`);
  assert.ok(BODY.arm.hand.radii[1] > BODY.arm.fore.bottom * 1.5, 'the hand is a touch big');
  const shoe = bounds(leg.slice(3));
  assert.ok(shoe.max.z > BODY.leg.shin.bottom * 2.5, 'the toe sticks forward');
  assert.ok(bounds(leg.slice(4, 5)).max.z >= shoe.max.z - 1e-6, 'the sole runs to the toe');
});

test('the head is an egg with a nose, ears and ink eyes', () => {
  const skull = head.slice(0, 1);
  const h = BODY.head;
  const brow = widthAt(skull, h.centre + h.height * 0.4);
  const jaw = widthAt(skull, h.centre - h.height * 0.4);
  assert.ok(brow > jaw, `cranium ${brow} jaw ${jaw}`);
  const box = bounds(head);
  assert.ok(box.max.z > bounds(skull).max.z + 0.015, 'the nose stands off the face');
  assert.ok(box.max.x > bounds(skull).max.x, 'the ears stand off the sides');
});

test('each hair style covers the crown and has its own shape', () => {
  const crown = bounds(head).max.y;
  const shapes = HAIR_STYLES.map((style) => bounds(hairParts(style, W)));
  for (const box of shapes) assert.ok(box.max.y > crown, 'hair sits over the crown');
  const keys = new Set(shapes.map((box) => [box.min.y, box.min.z, box.max.z].map((n) => n.toFixed(3)).join()));
  assert.equal(keys.size, HAIR_STYLES.length);
  assert.ok(bounds(capParts(W, W)).max.z > bounds(head).max.z, 'the cap peak sticks out over the face');
});

test('the skirt flares out from the waist past the hips', () => {
  const skirt = bounds(skirtParts(W));
  assert.ok(skirt.max.x > widthAt(torso.slice(0, 1), BODY.torso.waistY) * 1.5);
  assert.ok(skirt.min.y > 0.45 && skirt.min.y < 0.65);
});

test('round pieces use 12 to 22 sides', () => {
  for (const sides of Object.values(BODY.segments)) assert.ok(sides >= 12 && sides <= 22, `${sides} sides`);
});

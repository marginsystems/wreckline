import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ROSTER } from '../../sim/roster.ts';
import { HERO_DETAIL, HERO_WHEEL, PROP_DETAIL, PROP_WHEEL, bodyForm, bodyShellGeometry, carBodyParts, glassGeometry, wheelParts, type BodyColours } from './car-shape.ts';
import { FLEET_KINDS, bodyStyle } from './fleet-shapes.ts';
import { mergeParts } from './parts.ts';

const COLOURS: BodyColours = { paint: 0xff0000, trim: 0x222222, glass: 0x223344, lamp: 0xffffcc, tail: 0xcc2222, chrome: 0xdddddd, bumper: 0x222222, lip: 0x222222, roof: 0xff0000 };
const SLACK = 0.02;

function bounds(geometry: THREE.BufferGeometry): THREE.Box3 {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box);
  return box;
}

const triangles = (geometry: THREE.BufferGeometry): number => (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;

test('every body shell stays inside its length and its width plus the wheel flares', () => {
  for (const kind of FLEET_KINDS) {
    const style = bodyStyle(kind);
    const box = bounds(bodyShellGeometry(bodyForm(style)));
    assert.ok(box.max.z <= style.length / 2 + SLACK && box.min.z >= -style.length / 2 - SLACK, `${kind} length`);
    assert.ok(box.max.x <= style.width / 2 + style.flare + SLACK && box.min.x >= -style.width / 2 - style.flare - SLACK, `${kind} width`);
    assert.ok(box.max.x >= style.width / 2, `${kind} fills its width`);
  }
});

test('the cabin is narrower than the body and leans in toward the roof', () => {
  for (const kind of FLEET_KINDS) {
    const form = bodyForm(bodyStyle(kind));
    const glass = bounds(glassGeometry(form)), shell = bounds(bodyShellGeometry(form));
    assert.ok(glass.max.x < shell.max.x - SLACK, `${kind} cabin width`);
    const mid = (form.style.roofRear + form.style.roofFront) / 2;
    const cabin = form.cabin(mid);
    const base = form.section(mid);
    assert.ok(cabin.halfWidth < base.halfWidth - form.style.tumblehome, `${kind} cabin sits on the deck`);
    assert.ok(cabin.tumble > 0 && cabin.top > cabin.bottom, `${kind} roof leans in`);
  }
});

test('the wheel arches clear the tyres', () => {
  for (const kind of FLEET_KINDS) {
    const style = bodyStyle(kind);
    const radius = ROSTER[kind].frame.wheelRadius;
    const position = bodyShellGeometry(bodyForm(style)).getAttribute('position');
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      for (const wheelZ of [style.frontWheelZ, style.rearWheelZ]) {
        assert.ok(Math.hypot(point.y - style.wheelCentreY, point.z - wheelZ) > radius, `${kind} vertex ${i} sits inside a tyre`);
      }
    }
  }
});

test('a wheel is the same on both faces and stays within its radius and width', () => {
  const radius = 0.42, width = 0.34;
  const box = bounds(mergeParts(wheelParts(radius, width, { tyre: 0x111111, rim: 0xcccccc, hub: 0x555555 })));
  assert.ok(Math.abs(box.max.x + box.min.x) < 1e-6);
  assert.ok(box.max.x <= width / 2 + SLACK * 2);
  assert.ok(Math.abs(box.max.y - radius) < SLACK && Math.abs(box.max.z - radius) < SLACK);
});

test('the prop detail level costs far fewer triangles than the hero level', () => {
  const style = bodyStyle('sledge');
  const hero = triangles(mergeParts(carBodyParts(style, COLOURS, HERO_DETAIL)));
  const prop = triangles(mergeParts(carBodyParts(style, COLOURS, PROP_DETAIL)));
  assert.ok(prop * 2 < hero, `${prop} against ${hero}`);
  const heroWheel = triangles(mergeParts(wheelParts(0.4, 0.3, { tyre: 0, rim: 0, hub: 0 }, [0, 0, 0], HERO_WHEEL)));
  const propWheel = triangles(mergeParts(wheelParts(0.4, 0.3, { tyre: 0, rim: 0, hub: 0 }, [0, 0, 0], PROP_WHEEL)));
  assert.ok(propWheel < heroWheel);
});

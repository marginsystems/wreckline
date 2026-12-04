import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAST, castOf, hashUnit, paletteOf, paletteRow, REGION, REGION_COUNT, WARDROBE } from './crowd-paint.ts';

const people = Array.from({ length: 400 }, (_, id) => ({ id, look: id % 8, build: id % 3 }));

test('hashes are stable and spread over the unit range', () => {
  assert.equal(hashUnit(7, 3), hashUnit(7, 3));
  assert.notEqual(hashUnit(7, 3), hashUnit(8, 3));
  const values = people.map((person) => hashUnit(person.id, 5));
  assert.ok(values.every((v) => v >= 0 && v < 1));
  const low = values.filter((v) => v < 0.5).length;
  assert.ok(low > 160 && low < 240, `${low} of 400 below a half`);
});

test('every cast member shows up in a crowd, in roughly equal numbers', () => {
  const counts = CAST.map((_, variant) => people.filter((person) => castOf(person) === variant).length);
  for (const count of counts) assert.ok(count > 60, `${counts}`);
});

test('the crowd wears a spread of skin tones, tops and bottoms', () => {
  const palettes = people.map(paletteOf);
  assert.equal(new Set(palettes.map((p) => p.skin)).size, WARDROBE.skins.length);
  assert.ok(new Set(palettes.map((p) => p.top)).size >= WARDROBE.tops.length - 1);
  assert.ok(new Set(palettes.map((p) => p.bottoms)).size >= WARDROBE.bottoms.length - 1);
  assert.ok(new Set(palettes.map((p) => p.hair)).size >= WARDROBE.hairs.length - 1);
});

test('nobody walks around in underwear: tops and bottoms are clothes, sleeves and shins are cloth or skin', () => {
  for (const person of people) {
    const p = paletteOf(person);
    assert.ok(WARDROBE.tops.includes(p.top));
    assert.ok(WARDROBE.bottoms.includes(p.bottoms));
    assert.ok(p.sleeve === p.top || p.sleeve === p.skin);
    assert.ok(p.shin === p.bottoms || p.shin === p.skin || WARDROBE.tights.includes(p.shin));
  }
  const short = people.filter((person) => paletteOf(person).sleeve !== paletteOf(person).top).length;
  assert.ok(short > 80 && short < 320, `${short} short sleeves`);
});

test('skirts only on the skirt cast; trouser casts mostly wear trousers', () => {
  CAST.forEach((member, variant) => {
    const group = people.filter((person) => castOf(person) === variant).map(paletteOf);
    const trousers = group.filter((p) => p.shin === p.bottoms).length;
    if (member.skirt) assert.ok(trousers < group.length / 2);
    else assert.ok(trousers > group.length / 2, `${member.hair}: ${trousers}/${group.length}`);
  });
});

test('a palette row holds one colour per region', () => {
  const p = paletteOf({ id: 1, look: 2, build: 0 });
  const row = paletteRow(p);
  assert.equal(row.length, REGION_COUNT);
  assert.equal(row[REGION.skin], p.skin);
  assert.equal(row[REGION.top], p.top);
  assert.equal(row[REGION.shoes], p.shoes);
  assert.equal(row[REGION.pupil], WARDROBE.pupil);
});

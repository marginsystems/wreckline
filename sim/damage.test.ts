import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAMAGE, attackShare, damageOf, weaponFactor, zoneOf, type Blow } from './damage.ts';
import { ROSTER } from './roster.ts';

const frame = ROSTER.brawler.frame;
const bare = { front: 0, side: 0, rear: 0 };

const blow = (overrides: Partial<Blow> = {}): Blow => ({ speedChange: 10, attackerLoadout: bare, attackerZone: 'front', share: 0.5, victimArmour: 1, ...overrides });

test('a contact point is front, side or rear by where it sits on the body', () => {
  assert.equal(zoneOf(frame, 0, frame.halfLength), 'front');
  assert.equal(zoneOf(frame, 0.3, -frame.halfLength), 'rear');
  assert.equal(zoneOf(frame, frame.halfWidth, 0.4), 'side');
  assert.equal(zoneOf(frame, -frame.halfWidth, -0.8), 'side');
});

test('nose hits beat side swipes beat rear taps when nothing is fitted', () => {
  assert.ok(weaponFactor(bare, 'front') > weaponFactor(bare, 'side'));
  assert.ok(weaponFactor(bare, 'side') > weaponFactor(bare, 'rear'));
});

test('a weapon on a zone multiplies the damage dealt with that zone only', () => {
  const ram = { front: 2, side: 0, rear: 0 };
  assert.ok(damageOf(blow({ attackerLoadout: ram })) > damageOf(blow()) * 1.8);
  assert.equal(damageOf(blow({ attackerLoadout: ram, attackerZone: 'side' })), damageOf(blow({ attackerZone: 'side' })));
  const blades = { front: 0, side: 3, rear: 0 };
  assert.ok(damageOf(blow({ attackerLoadout: blades, attackerZone: 'side' })) > damageOf(blow({ attackerZone: 'front' })));
});

test('armour divides the damage taken', () => {
  assert.ok(Math.abs(damageOf(blow({ victimArmour: 2 })) - damageOf(blow()) / 2) < 1e-9);
});

test('nudges do nothing and big hits are capped', () => {
  assert.equal(damageOf(blow({ speedChange: DAMAGE.freeSpeed })), 0);
  assert.equal(damageOf(blow({ speedChange: 200, attackerLoadout: { front: 3, side: 0, rear: 0 }, share: 1 })), DAMAGE.maxPerHit);
});

test('the car driving into the other deals the larger share', () => {
  assert.ok(attackShare(15, 0) > 0.8);
  assert.ok(attackShare(0, 15) <= 0.2);
  assert.equal(attackShare(5, 5), 0.5);
});

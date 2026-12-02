import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROPS } from './props.ts';
import { awardAir, awardSmash, createRound, isLowTime, ROUND, startCountdown, stepRound } from './round.ts';

function running() {
  const round = createRound();
  startCountdown(round);
  stepRound(round, ROUND.countdownSeconds + 0.01);
  return round;
}

test('the countdown hands over to a running clock', () => {
  const round = createRound();
  startCountdown(round);
  assert.equal(round.phase, 'countdown');
  stepRound(round, 1);
  assert.equal(round.timeLeft, ROUND.startSeconds);
  stepRound(round, ROUND.countdownSeconds);
  assert.equal(round.phase, 'running');
});

test('nothing scores before the clock runs or after it stops', () => {
  const round = createRound();
  assert.equal(awardSmash(round, 'crate'), null);
  startCountdown(round);
  assert.equal(awardSmash(round, 'crate'), null);
  assert.equal(round.score, 0);
});

test('a smash adds points and buys back time', () => {
  const round = running();
  stepRound(round, 10);
  const award = awardSmash(round, 'lamp');
  assert.ok(award);
  assert.equal(round.score, PROPS.lamp.points);
  assert.equal(round.timeLeft, ROUND.startSeconds - 10 + PROPS.lamp.seconds);
  assert.equal(round.smashed, 1);
});

test('smashes inside the combo window multiply, and the combo drops after it', () => {
  const round = running();
  awardSmash(round, 'cone');
  awardSmash(round, 'cone');
  const third = awardSmash(round, 'cone');
  assert.equal(third?.multiplier, 3);
  assert.equal(round.score, PROPS.cone.points * 6);
  stepRound(round, ROUND.comboWindow + 0.01);
  assert.equal(round.combo, 0);
  assert.equal(awardSmash(round, 'cone')?.multiplier, 1);
  assert.equal(round.bestCombo, 3);
});

test('the multiplier is capped', () => {
  const round = running();
  for (let i = 0; i < 20; i++) awardSmash(round, 'cone');
  assert.equal(awardSmash(round, 'cone')?.multiplier, ROUND.maxMultiplier);
});

test('short hops earn nothing, real air earns points and time', () => {
  const round = running();
  assert.equal(awardAir(round, ROUND.airMinSeconds - 0.1), null);
  const award = awardAir(round, 2);
  assert.equal(award?.points, 2 * ROUND.airPointsPerSecond);
  assert.equal(award?.seconds, 2 * ROUND.airTimePerSecond);
});

test('the round ends when the clock runs out, and time can run low first', () => {
  const round = running();
  stepRound(round, ROUND.startSeconds - ROUND.lowTimeSeconds + 1);
  assert.ok(isLowTime(round));
  stepRound(round, ROUND.lowTimeSeconds);
  assert.equal(round.phase, 'over');
  assert.equal(round.timeLeft, 0);
  assert.ok(!isLowTime(round));
});

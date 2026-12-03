import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addTime, awardDamage, awardPedestrian, awardWreck, createRound, isLowTime, judgeRound, ROUND, startCountdown, stepRound } from './round.ts';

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
  assert.equal(awardDamage(round, 'Hornet', 20), null);
  startCountdown(round);
  assert.equal(awardWreck(round, 'Hornet'), null);
  assert.equal(round.score, 0);
});

test('damage dealt to a race car scores points and buys back time', () => {
  const round = running();
  stepRound(round, 10);
  const award = awardDamage(round, 'Brick', 25);
  assert.ok(award);
  assert.equal(round.score, 25 * ROUND.pointsPerDamage);
  assert.equal(round.timeLeft, ROUND.startSeconds - 10 + 25 * ROUND.secondsPerDamage);
  assert.equal(round.damageDealt, 25);
  assert.equal(awardDamage(round, 'Brick', 0), null);
});

test('a wreck is the big prize and counts', () => {
  const round = running();
  const award = awardWreck(round, 'Hornet');
  assert.equal(award?.points, ROUND.wreckPoints);
  assert.equal(award?.label, 'Wrecked Hornet');
  assert.equal(round.wrecks, 1);
});

test('hits inside the combo window multiply, and the combo drops after it', () => {
  const round = running();
  awardDamage(round, 'Hornet', 10);
  awardDamage(round, 'Hornet', 10);
  const third = awardDamage(round, 'Hornet', 10);
  assert.equal(third?.multiplier, 3);
  stepRound(round, ROUND.comboWindow + 0.01);
  assert.equal(round.combo, 0);
  assert.equal(awardDamage(round, 'Hornet', 10)?.multiplier, 1);
  assert.equal(round.bestCombo, 3);
  for (let i = 0; i < 20; i++) awardDamage(round, 'Hornet', 1);
  assert.equal(awardDamage(round, 'Hornet', 1)?.multiplier, ROUND.maxMultiplier);
});

test('wrecking every rival wins, losing your car loses', () => {
  const won = running();
  judgeRound(won, { playerWrecked: false, rivalsLeft: 2 });
  assert.equal(won.phase, 'running');
  judgeRound(won, { playerWrecked: false, rivalsLeft: 0 });
  assert.equal(won.phase, 'over');
  assert.equal(won.outcome, 'won');
  const lost = running();
  judgeRound(lost, { playerWrecked: true, rivalsLeft: 0 });
  assert.equal(lost.outcome, 'wrecked');
});

test('the round ends when the clock runs out, and time can run low first', () => {
  const round = running();
  stepRound(round, ROUND.startSeconds - ROUND.lowTimeSeconds + 1);
  assert.ok(isLowTime(round));
  stepRound(round, ROUND.lowTimeSeconds);
  assert.equal(round.timeLeft, 0);
  judgeRound(round, { playerWrecked: false, rivalsLeft: 2 });
  assert.equal(round.phase, 'over');
  assert.equal(round.outcome, 'time');
  assert.equal(round.timeLeft, 0);
  assert.ok(!isLowTime(round));
});

test('a wreck on the step the clock runs out still counts and wins the round', () => {
  const round = running();
  stepRound(round, ROUND.startSeconds + 1);
  assert.equal(round.timeLeft, 0);
  assert.equal(round.phase, 'running');
  const award = awardWreck(round, 'Hornet');
  assert.ok(award);
  judgeRound(round, { playerWrecked: false, rivalsLeft: 0 });
  assert.equal(round.outcome, 'won');
  assert.equal(round.wrecks, 1);
});

test('a wreck bonus on the last step buys more time instead of ending the round', () => {
  const round = running();
  stepRound(round, ROUND.startSeconds + 1);
  awardWreck(round, 'Hornet');
  judgeRound(round, { playerWrecked: false, rivalsLeft: 3 });
  assert.equal(round.phase, 'running');
  assert.equal(round.timeLeft, ROUND.wreckSeconds);
});

test('knocking a pedestrian over scores, adds time and counts toward the combo', () => {
  const round = createRound();
  assert.equal(awardPedestrian(round), null);
  startCountdown(round);
  stepRound(round, ROUND.countdownSeconds + 0.01);
  const time = round.timeLeft;
  const first = awardPedestrian(round);
  assert.ok(first);
  assert.equal(first.points, ROUND.pedestrianPoints);
  assert.equal(first.source.type, 'pedestrian');
  assert.equal(round.timeLeft, time + ROUND.pedestrianSeconds);
  const second = awardPedestrian(round);
  assert.equal(second?.points, ROUND.pedestrianPoints * 2);
  assert.equal(round.pedestrians, 2);
});

test('a time pickup adds seconds only while the round runs, with no points', () => {
  const round = createRound();
  assert.equal(addTime(round, 8), false);
  assert.equal(round.timeLeft, ROUND.startSeconds);
  startCountdown(round);
  stepRound(round, ROUND.countdownSeconds + 0.01);
  const before = round.timeLeft;
  assert.equal(addTime(round, 8), true);
  assert.equal(round.timeLeft, before + 8);
  assert.equal(round.score, 0);
  assert.equal(round.combo, 0);
});

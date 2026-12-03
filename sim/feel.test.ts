import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comboMeter, FEEL, hitStopFor, popupScale } from './feel.ts';
import { awardDamage, createRound, ROUND, startCountdown, stepRound, type RoundState } from './round.ts';

function running(): RoundState {
  const round = createRound();
  startCountdown(round);
  stepRound(round, ROUND.countdownSeconds + 0.01);
  return round;
}

test('small smashes do not stop time and big ones stop it longer, up to a cap', () => {
  assert.equal(hitStopFor(25), 0);
  assert.equal(hitStopFor(FEEL.hitStopMinPoints - 1), 0);
  const car = hitStopFor(400);
  assert.ok(car > hitStopFor(180) && car <= FEEL.hitStopMaxSeconds);
  assert.equal(hitStopFor(100000), FEEL.hitStopMaxSeconds);
});

test('pop-ups grow with points between the minimum and maximum scale', () => {
  assert.equal(popupScale(0), FEEL.popupMinScale);
  assert.ok(popupScale(100) < popupScale(400));
  assert.equal(popupScale(100000), FEEL.popupMaxScale);
});

test('the combo meter drains with the window and turns urgent near the end', () => {
  const round = running();
  assert.deepEqual(comboMeter(round), { fraction: 0, urgent: false });
  awardDamage(round, 'Hornet', 10);
  assert.deepEqual(comboMeter(round), { fraction: 1, urgent: false });
  awardDamage(round, 'Hornet', 10);
  assert.equal(comboMeter(round).urgent, false);
  stepRound(round, ROUND.comboWindow * (1 - FEEL.urgentFraction / 2));
  const late = comboMeter(round);
  assert.ok(late.fraction < FEEL.urgentFraction);
  assert.equal(late.urgent, true);
  stepRound(round, ROUND.comboWindow);
  assert.deepEqual(comboMeter(round), { fraction: 0, urgent: false });
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutShadowRefresh } from './ink-pass.ts';

test('the normal pass draws with the shadow map frozen and leaves it as it found it', () => {
  const shadows = { autoUpdate: true };
  let seen: boolean | null = null;
  withoutShadowRefresh(shadows, () => {
    seen = shadows.autoUpdate;
  });
  assert.equal(seen, false);
  assert.equal(shadows.autoUpdate, true);
  const frozen = { autoUpdate: false };
  withoutShadowRefresh(frozen, () => undefined);
  assert.equal(frozen.autoUpdate, false);
});

test('a draw that throws still restores shadow refresh', () => {
  const shadows = { autoUpdate: true };
  assert.throws(() => withoutShadowRefresh(shadows, () => {
    throw new Error('lost context');
  }));
  assert.equal(shadows.autoUpdate, true);
});

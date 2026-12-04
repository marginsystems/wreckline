import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withSection } from './assets-file.ts';

test('a new section goes after the intro', () => {
  const text = withSection('', 'Sounds', ['| a |']);
  assert.match(text, /^# Assets\n\nEverything else[^\n]*\n\n## Sounds\n\n\| a \|\n$/);
});

test('rewriting one section keeps the others in place', () => {
  const first = withSection(withSection('', 'Sounds', ['| old sound |']), 'People', ['| person |']);
  const second = withSection(first, 'Sounds', ['| new sound |', '| another |']);
  assert.ok(second.indexOf('## Sounds') < second.indexOf('## People'));
  assert.ok(second.includes('| new sound |\n| another |'));
  assert.ok(!second.includes('old sound'));
  assert.ok(second.includes('| person |'));
  assert.equal(withSection(second, 'People', ['| person |']), second);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTheme } from './theme.ts';

test('saved light or dark choice overrides the device preference', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
});

test('with no saved choice, the device preference decides the theme', () => {
  assert.equal(resolveTheme(null, true), 'dark');
  assert.equal(resolveTheme(undefined, false), 'light');
  assert.equal(resolveTheme('sepia', true), 'dark');
});

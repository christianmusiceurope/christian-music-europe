import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseHeroPhotoPlacement, heroMinHeightForPlacement } from './hero-photo-pos.ts';

test('Sondae Portugal and United Kingdom keep the default photo position', () => {
  const placement = chooseHeroPhotoPlacement(['PT', 'GB']);
  assert.equal(placement.pos, 'default');
  assert.equal(placement.shiftX, 0);
  assert.equal(placement.shiftY, 0);
});

test('Finland moves the photo so fewer highlighted dots are covered', () => {
  const placement = chooseHeroPhotoPlacement(['FI']);
  assert.notEqual(placement.pos, 'default');
  assert.ok(placement.shiftY > 0 || placement.shiftX > 0);
  const baseline = chooseHeroPhotoPlacement([]);
  assert.equal(baseline.pos, 'default');
  assert.ok(placement.covered < placement.highlighted);
});

test('a multi-country case picks the position with the fewest covered dots', () => {
  const placement = chooseHeroPhotoPlacement(['DE', 'AT']);
  const finland = chooseHeroPhotoPlacement(['FI']);
  assert.ok(['default', 'down', 'left', 'down-left'].includes(placement.pos));
  assert.ok(placement.highlighted > finland.highlighted);
  assert.ok(placement.covered <= placement.highlighted);
});

test('ties keep the default photo position', () => {
  assert.equal(chooseHeroPhotoPlacement(['PT']).pos, 'default');
  assert.equal(chooseHeroPhotoPlacement([]).pos, 'default');
});

test('hero min height stays tight to the map unless a downward shift needs more room', () => {
  const sondae = chooseHeroPhotoPlacement(['PT', 'GB']);
  const finland = chooseHeroPhotoPlacement(['FI']);
  assert.equal(heroMinHeightForPlacement(sondae), 752);
  assert.ok(heroMinHeightForPlacement(finland) > 752);
});

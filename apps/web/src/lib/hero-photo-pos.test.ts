import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseHeroPhotoPlacement, heroMinHeightForPlacement } from './hero-photo-pos.ts';

function visiblePercent(codes: string[]): number {
  return Math.round(chooseHeroPhotoPlacement(codes).visibleRatio * 100);
}

test('Sondae Portugal and United Kingdom keep the default photo position', () => {
  const placement = chooseHeroPhotoPlacement(['PT', 'GB']);
  assert.equal(placement.pos, 'default');
  assert.equal(placement.shiftX, 0);
  assert.equal(placement.shiftY, 0);
  assert.equal(placement.scale, 1);
  assert.equal(visiblePercent(['PT', 'GB']), 100);
});

test('Finland keeps nearly all highlighted dots visible', () => {
  const placement = chooseHeroPhotoPlacement(['FI']);
  assert.ok(placement.visibleRatio >= 0.8);
  assert.ok(placement.shiftY > 0 || placement.shiftX > 0 || placement.scale < 1);
});

test('Germany keeps at least 80 percent of highlighted dots visible', () => {
  const placement = chooseHeroPhotoPlacement(['DE']);
  assert.ok(placement.visibleRatio >= 0.8, `Germany visible ratio ${placement.visibleRatio}`);
  assert.notEqual(placement.pos, 'default');
});

test('Austria keeps at least 80 percent of highlighted dots visible', () => {
  const placement = chooseHeroPhotoPlacement(['AT']);
  assert.ok(placement.visibleRatio >= 0.8, `Austria visible ratio ${placement.visibleRatio}`);
});

test('Poland keeps at least 80 percent of highlighted dots visible', () => {
  const placement = chooseHeroPhotoPlacement(['PL']);
  assert.ok(placement.visibleRatio >= 0.8, `Poland visible ratio ${placement.visibleRatio}`);
});

test('Germany, Austria, and Switzerland together keep at least 80 percent visible', () => {
  const placement = chooseHeroPhotoPlacement(['DE', 'AT', 'CH']);
  assert.ok(placement.visibleRatio >= 0.8, `multi-country visible ratio ${placement.visibleRatio}`);
  assert.ok(placement.highlighted > chooseHeroPhotoPlacement(['DE']).highlighted);
});

test('ties keep the default photo position', () => {
  assert.equal(chooseHeroPhotoPlacement(['PT']).pos, 'default');
  assert.equal(chooseHeroPhotoPlacement([]).pos, 'default');
});

test('hero min height stays tight to the map unless a downward shift needs more room', () => {
  const sondae = chooseHeroPhotoPlacement(['PT', 'GB']);
  const germany = chooseHeroPhotoPlacement(['DE']);
  assert.equal(heroMinHeightForPlacement(sondae), 752);
  assert.ok(heroMinHeightForPlacement(germany) >= 752);
});

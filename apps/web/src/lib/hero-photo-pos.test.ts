import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseHeroPhotoPlacement, heroMinHeightForPlacement } from './hero-photo-pos.ts';

function assertVisible(codes: string[]) {
  const placement = chooseHeroPhotoPlacement(codes);
  assert.ok(placement.visibleRatio >= 0.8, `${codes.join('+')} visible ratio ${placement.visibleRatio}`);
  return placement;
}

test('Sondae Portugal and United Kingdom keep at least 80 percent visible on a tight hero', () => {
  const placement = assertVisible(['PT', 'GB']);
  assert.ok(placement.shiftY <= 0);
  assert.ok(heroMinHeightForPlacement(placement) < 720);
});

test('Finland keeps at least 80 percent of highlighted dots visible', () => {
  const placement = assertVisible(['FI']);
  assert.ok(heroMinHeightForPlacement(placement) > 0);
});

test('Germany keeps at least 80 percent visible and stays on the top row when that is enough', () => {
  const placement = assertVisible(['DE']);
  const sondae = chooseHeroPhotoPlacement(['PT', 'GB']);
  assert.equal(heroMinHeightForPlacement(placement), heroMinHeightForPlacement(sondae));
  assert.ok(placement.shiftY <= 0);
});

test('Austria keeps at least 80 percent of highlighted dots visible', () => {
  const placement = assertVisible(['AT']);
  assert.ok(heroMinHeightForPlacement(placement) > 0);
});

test('Poland keeps at least 80 percent of highlighted dots visible', () => {
  const placement = assertVisible(['PL']);
  assert.ok(heroMinHeightForPlacement(placement) > 0);
});

test('Germany, Austria, and Switzerland together keep at least 80 percent visible', () => {
  const placement = assertVisible(['DE', 'AT', 'CH']);
  assert.ok(placement.highlighted > chooseHeroPhotoPlacement(['DE']).highlighted);
  assert.ok(heroMinHeightForPlacement(placement) > 0);
});

test('an already clear country stays on the top row', () => {
  const placement = assertVisible(['PT']);
  assert.ok(placement.shiftY <= 0);
  assert.equal(chooseHeroPhotoPlacement([]).visibleRatio, 1);
});

test('hero height follows the photo stack and does not reserve the full map height', () => {
  const sondae = chooseHeroPhotoPlacement(['PT', 'GB']);
  assert.ok(heroMinHeightForPlacement(sondae) < 720);
});

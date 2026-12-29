import grid from '../data/europe-dots.json';

export type HeroPhotoPos = 'default' | 'down' | 'left' | 'down-left';

export type HeroPhotoPlacement = {
  pos: HeroPhotoPos;
  shiftX: number;
  shiftY: number;
  covered: number;
  highlighted: number;
};

const DESIGN_WIDTH = 1440;
const MAP_WIDTH = 710;
const MAP_HEIGHT = 720;
const MAP_LEFT = DESIGN_WIDTH - MAP_WIDTH;
const PHOTO_WIDTH = 440;
const PHOTO_HEIGHT = 356;
const CREDIT_HEIGHT = 22;
const TAPES_HEIGHT = 54;
const STACK_GAP = 10;
const PHOTO_TOP = 98;
const CONTENT_RIGHT = DESIGN_WIDTH - 42;
const LEFT_LIMIT = 730;
const SHIFT_LEFT = 180;
const SHIFT_DOWN = 190;

const CANDIDATES: Array<{ pos: HeroPhotoPos; shiftX: number; shiftY: number }> = [
  { pos: 'default', shiftX: 0, shiftY: 0 },
  { pos: 'down', shiftX: 0, shiftY: SHIFT_DOWN },
  { pos: 'left', shiftX: SHIFT_LEFT, shiftY: 0 },
  { pos: 'down-left', shiftX: SHIFT_LEFT, shiftY: SHIFT_DOWN },
];

type Rect = { left: number; top: number; right: number; bottom: number };

function highlightDots(countryCodes: string[]): Array<{ x: number; y: number }> {
  const codes = new Set(
    countryCodes.map((code) => {
      const iso = code.trim().toUpperCase();
      return iso === 'UK' ? 'GB' : iso;
    }),
  );
  const dots: Array<{ x: number; y: number }> = [];
  for (const [code, cells] of Object.entries(grid.dots as Record<string, number[]>)) {
    if (!codes.has(code)) continue;
    for (let n = 0; n < cells.length; n += 2) {
      dots.push({
        x: MAP_LEFT + ((cells[n] + 0.5) / grid.nx) * MAP_WIDTH,
        y: ((cells[n + 1] + 0.5) / grid.ny) * MAP_HEIGHT,
      });
    }
  }
  return dots;
}

function stackRects(shiftX: number, shiftY: number): Rect[] {
  const right = CONTENT_RIGHT - shiftX;
  const left = right - PHOTO_WIDTH;
  const photoTop = PHOTO_TOP + shiftY;
  const photoBottom = photoTop + PHOTO_HEIGHT;
  const creditTop = photoBottom + STACK_GAP;
  const creditBottom = creditTop + CREDIT_HEIGHT;
  const tapesTop = creditBottom + STACK_GAP;
  const tapesBottom = tapesTop + TAPES_HEIGHT;
  return [
    { left, top: photoTop, right, bottom: photoBottom },
    { left: right - 140, top: creditTop, right, bottom: creditBottom },
    { left, top: tapesTop, right, bottom: tapesBottom },
  ];
}

function covers(rects: Rect[], dot: { x: number; y: number }): boolean {
  return rects.some((rect) => dot.x >= rect.left && dot.x <= rect.right && dot.y >= rect.top && dot.y <= rect.bottom);
}

function candidateFits(shiftX: number, shiftY: number): boolean {
  const right = CONTENT_RIGHT - shiftX;
  const left = right - PHOTO_WIDTH;
  return left >= LEFT_LIMIT && right <= CONTENT_RIGHT && shiftY >= 0;
}

/** Choose a desktop photo offset that leaves the most highlighted country dots visible. */
export function chooseHeroPhotoPlacement(countryCodes: string[] | undefined): HeroPhotoPlacement {
  const dots = highlightDots(countryCodes ?? []);
  let best: HeroPhotoPlacement = {
    pos: 'default',
    shiftX: 0,
    shiftY: 0,
    covered: dots.length,
    highlighted: dots.length,
  };

  for (const candidate of CANDIDATES) {
    if (!candidateFits(candidate.shiftX, candidate.shiftY)) continue;
    const rects = stackRects(candidate.shiftX, candidate.shiftY);
    const covered = dots.filter((dot) => covers(rects, dot)).length;
    if (covered < best.covered) {
      best = { ...candidate, covered, highlighted: dots.length };
    }
  }

  return best;
}

export function heroMinHeightForPlacement(placement: HeroPhotoPlacement): number {
  const stackBottom =
    PHOTO_TOP + placement.shiftY + PHOTO_HEIGHT + STACK_GAP + CREDIT_HEIGHT + STACK_GAP + TAPES_HEIGHT;
  return Math.max(MAP_HEIGHT + 32, Math.ceil(stackBottom + 44));
}

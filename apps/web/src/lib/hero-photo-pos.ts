import grid from '../data/europe-dots.json';

export type HeroPhotoPlacement = {
  pos: string;
  shiftX: number;
  shiftY: number;
  scale: number;
  narrowCopy: boolean;
  covered: number;
  highlighted: number;
  visibleRatio: number;
};

const MAP_WIDTH = 710;
const MAP_HEIGHT = 720;
const PHOTO_TOP = 98;
const PHOTO_HEIGHT = 378;
const CREDIT_HEIGHT = 22;
const TAPES_HEIGHT = 54;
const STACK_GAP = 10;
const SCALES = [1, 0.8];
const SHIFT_X = [-20, -12, -8, 0, 40, 80, 120, 160, 200, 240];
const TOP_SHIFT_Y = [-24, -16, 0, 24, 48, 72, 96, 120];
const LOW_SHIFT_Y = [160, 200, 250, 310, 370, 430, 490];
const VIEWPORTS = [1200, 1280, 1440];
const VISIBLE_TARGET = 0.8;

type Rect = { left: number; top: number; right: number; bottom: number };

type Candidate = {
  shiftX: number;
  shiftY: number;
  scale: number;
  narrowCopy: boolean;
};

function highlightDots(countryCodes: string[], viewport: number): Array<{ x: number; y: number }> {
  const codes = new Set(
    countryCodes.map((code) => {
      const iso = code.trim().toUpperCase();
      return iso === 'UK' ? 'GB' : iso;
    }),
  );
  const scale = viewport / 1440;
  const mapWidth = viewport >= 1440 ? MAP_WIDTH : MAP_WIDTH * scale;
  const mapHeight = viewport >= 1440 ? MAP_HEIGHT : MAP_HEIGHT * scale;
  const mapLeft = viewport - mapWidth;
  const dots: Array<{ x: number; y: number }> = [];
  for (const [code, cells] of Object.entries(grid.dots as Record<string, number[]>)) {
    if (!codes.has(code)) continue;
    for (let n = 0; n < cells.length; n += 2) {
      dots.push({
        x: mapLeft + ((cells[n] + 0.5) / grid.nx) * mapWidth,
        y: ((cells[n + 1] + 0.5) / grid.ny) * mapHeight,
      });
    }
  }
  return dots;
}

function mediaWidth(viewport: number, scale: number): number {
  const base = Math.min(440, Math.max(339, 339 + (viewport - 1200) * (101 / 240)));
  return base * scale;
}

function leftLimit(narrowCopy: boolean): number {
  return narrowCopy ? 652 : 714;
}

function stackRects(candidate: Candidate, viewport: number): Rect[] {
  const scale = viewport / 1440;
  const shiftX = candidate.shiftX * scale;
  const shiftY = candidate.shiftY * scale;
  const width = mediaWidth(viewport, candidate.scale);
  const right = viewport - 39 - shiftX;
  const left = right - width;
  const photoTop = PHOTO_TOP * scale + shiftY;
  const photoHeight = PHOTO_HEIGHT * candidate.scale;
  const photoBottom = photoTop + photoHeight;
  const creditTop = photoBottom + STACK_GAP;
  const creditBottom = creditTop + CREDIT_HEIGHT;
  const tapesTop = creditBottom + STACK_GAP;
  const tapesBottom = tapesTop + TAPES_HEIGHT;
  return [
    { left, top: photoTop, right, bottom: photoBottom },
    { left: right - 150, top: creditTop, right, bottom: creditBottom },
    { left: left + 10, top: tapesTop, right, bottom: tapesBottom },
  ];
}

function covers(rects: Rect[], dot: { x: number; y: number }): boolean {
  return rects.some((rect) => dot.x >= rect.left && dot.x <= rect.right && dot.y >= rect.top && dot.y <= rect.bottom);
}

function candidateFits(candidate: Candidate): boolean {
  return VIEWPORTS.every((viewport) => {
    const rects = stackRects(candidate, viewport);
    const photo = rects[0];
    return photo.left >= leftLimit(candidate.narrowCopy) && photo.right <= viewport - 14 && photo.top >= 8;
  });
}

function coveredAt(candidate: Candidate, countryCodes: string[], viewport: number): { covered: number; highlighted: number } {
  const dots = highlightDots(countryCodes, viewport);
  const rects = stackRects(candidate, viewport);
  return {
    covered: dots.filter((dot) => covers(rects, dot)).length,
    highlighted: dots.length,
  };
}

function visibleRatio(candidate: Candidate, countryCodes: string[]): number {
  let worst = 1;
  for (const viewport of VIEWPORTS) {
    const { covered, highlighted } = coveredAt(candidate, countryCodes, viewport);
    const ratio = highlighted === 0 ? 1 : (highlighted - covered) / highlighted;
    worst = Math.min(worst, ratio);
  }
  return worst;
}

function stackBottom(candidate: Candidate): number {
  return (
    PHOTO_TOP +
    candidate.shiftY +
    PHOTO_HEIGHT * candidate.scale +
    STACK_GAP +
    CREDIT_HEIGHT +
    STACK_GAP +
    TAPES_HEIGHT
  );
}

function heroHeight(candidate: Candidate): number {
  const aligned = { ...candidate, shiftY: Math.max(0, candidate.shiftY) };
  return Math.ceil(stackBottom(aligned) + 28);
}

function isTopRow(candidate: Candidate): boolean {
  return heroHeight(candidate) <= heroHeight({ shiftX: 0, shiftY: 0, scale: 1, narrowCopy: false });
}

function positionName(candidate: Candidate): string {
  if (candidate.shiftX === 0 && candidate.shiftY === 0 && candidate.scale === 1) return 'default';
  const parts = [];
  if (candidate.shiftY > 0) parts.push('down');
  if (candidate.shiftY < 0) parts.push('up');
  if (candidate.shiftX > 0) parts.push('left');
  if (candidate.shiftX < 0) parts.push('right');
  if (candidate.scale < 1) parts.push('small');
  return parts.join('-') || 'default';
}

function candidates(shiftYs: number[]): Candidate[] {
  const list: Candidate[] = [];
  for (const scale of SCALES) {
    for (const shiftY of shiftYs) {
      for (const shiftX of SHIFT_X) {
        for (const narrowCopy of shiftX > 0 ? [false, true] : [false]) {
          const candidate = { shiftX, shiftY, scale, narrowCopy };
          if (candidateFits(candidate)) list.push(candidate);
        }
      }
    }
  }
  return list;
}

function distanceFromDefault(candidate: Candidate): number {
  return (
    Math.abs(candidate.shiftX) +
    Math.abs(candidate.shiftY) +
    (candidate.scale < 1 ? 8 : 0) +
    (candidate.narrowCopy ? 4 : 0)
  );
}

function pickClosest(pool: Candidate[], countryCodes: string[], preferHeight: boolean): Candidate {
  return pool.reduce((best, candidate) => {
    if (preferHeight) {
      const heightDelta = heroHeight(candidate) - heroHeight(best);
      if (heightDelta !== 0) return heightDelta < 0 ? candidate : best;
    } else {
      const ratioDelta = visibleRatio(candidate, countryCodes) - visibleRatio(best, countryCodes);
      if (ratioDelta !== 0) return ratioDelta > 0 ? candidate : best;
      const heightDelta = heroHeight(candidate) - heroHeight(best);
      if (heightDelta !== 0) return heightDelta < 0 ? candidate : best;
    }
    const distanceDelta = distanceFromDefault(candidate) - distanceFromDefault(best);
    if (distanceDelta !== 0) return distanceDelta < 0 ? candidate : best;
    if (candidate.scale !== best.scale) return candidate.scale > best.scale ? candidate : best;
    return best;
  });
}

/** Choose a tight desktop photo placement that keeps at least 80% of highlighted dots visible when possible. */
export function chooseHeroPhotoPlacement(countryCodes: string[] | undefined): HeroPhotoPlacement {
  const codes = countryCodes ?? [];
  const top = candidates(TOP_SHIFT_Y).filter((candidate) => isTopRow(candidate));
  const topOk = top.filter((candidate) => visibleRatio(candidate, codes) >= VISIBLE_TARGET);
  let best: Candidate;
  if (topOk.length > 0) {
    best = pickClosest(topOk, codes, true);
  } else {
    const lower = candidates([...TOP_SHIFT_Y, ...LOW_SHIFT_Y]);
    const lowerOk = lower.filter((candidate) => visibleRatio(candidate, codes) >= VISIBLE_TARGET);
    best = lowerOk.length > 0 ? pickClosest(lowerOk, codes, true) : pickClosest(lower, codes, false);
  }
  const at1440 = coveredAt(best, codes, 1440);
  return {
    pos: positionName(best),
    shiftX: best.shiftX,
    shiftY: best.shiftY,
    scale: best.scale,
    narrowCopy: best.narrowCopy,
    covered: at1440.covered,
    highlighted: at1440.highlighted,
    visibleRatio: visibleRatio(best, codes),
  };
}

export function heroMinHeightForPlacement(placement: HeroPhotoPlacement, viewport = 1440): number {
  if (viewport >= 1440) return heroHeight(placement);
  const scale = viewport / 1440;
  const stack =
    PHOTO_TOP +
    placement.shiftY * scale +
    PHOTO_HEIGHT * placement.scale +
    STACK_GAP +
    CREDIT_HEIGHT +
    STACK_GAP +
    TAPES_HEIGHT;
  return Math.ceil(stack + 28);
}

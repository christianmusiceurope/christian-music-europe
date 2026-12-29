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
const PHOTO_HEIGHT = 356;
const CREDIT_HEIGHT = 22;
const TAPES_HEIGHT = 54;
const STACK_GAP = 10;
const COVER_PAD = 6;
const SCALES = [1, 0.8];
const SHIFT_X = [0, 80, 140, 200, 260, 320];
const SHIFT_Y = [0, 140, 190, 250, 310, 370, 430, 490];
const VIEWPORTS = [1200, 1280, 1440];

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
  const right = viewport - 42 - shiftX;
  const left = right - width;
  const photoTop = PHOTO_TOP * scale + shiftY;
  const photoHeight = PHOTO_HEIGHT * candidate.scale * Math.min(1, width / (440 * candidate.scale));
  const photoBottom = photoTop + Math.max(photoHeight, 240 * candidate.scale);
  const creditTop = photoBottom + STACK_GAP;
  const creditBottom = creditTop + CREDIT_HEIGHT;
  const tapesTop = creditBottom + STACK_GAP;
  const tapesBottom = tapesTop + TAPES_HEIGHT;
  return [
    { left: left - COVER_PAD, top: photoTop - 8, right: right + COVER_PAD, bottom: photoBottom + 8 },
    { left: right - 160, top: creditTop, right, bottom: creditBottom },
    { left: left - 8, top: tapesTop, right: right + 8, bottom: tapesBottom + 8 },
  ];
}

function covers(rects: Rect[], dot: { x: number; y: number }): boolean {
  return rects.some((rect) => dot.x >= rect.left && dot.x <= rect.right && dot.y >= rect.top && dot.y <= rect.bottom);
}

function candidateFits(candidate: Candidate): boolean {
  return VIEWPORTS.every((viewport) => {
    const rects = stackRects(candidate, viewport);
    return rects[0].left >= leftLimit(candidate.narrowCopy);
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

function heroHeight(candidate: Candidate): number {
  const photoHeight = PHOTO_HEIGHT * candidate.scale;
  const stackBottom = PHOTO_TOP + candidate.shiftY + photoHeight + STACK_GAP + CREDIT_HEIGHT + STACK_GAP + TAPES_HEIGHT;
  return Math.max(MAP_HEIGHT + 32, Math.ceil(stackBottom + 44));
}

function positionName(candidate: Candidate): string {
  if (candidate.shiftX === 0 && candidate.shiftY === 0 && candidate.scale === 1) return 'default';
  const parts = [];
  if (candidate.shiftY > 0) parts.push('down');
  if (candidate.shiftX > 0) parts.push('left');
  if (candidate.scale < 1) parts.push('small');
  return parts.join('-') || 'default';
}

function candidates(): Candidate[] {
  const list: Candidate[] = [];
  for (const scale of SCALES) {
    for (const shiftY of SHIFT_Y) {
      for (const shiftX of SHIFT_X) {
        for (const narrowCopy of shiftX === 0 ? [false] : [false, true]) {
          const candidate = { shiftX, shiftY, scale, narrowCopy };
          if (candidateFits(candidate)) list.push(candidate);
        }
      }
    }
  }
  return list;
}

function better(next: Candidate, current: Candidate, countryCodes: string[]): boolean {
  const nextRatio = visibleRatio(next, countryCodes);
  const currentRatio = visibleRatio(current, countryCodes);
  if (nextRatio !== currentRatio) return nextRatio > currentRatio;
  const nextHeight = heroHeight(next);
  const currentHeight = heroHeight(current);
  if (nextHeight !== currentHeight) return nextHeight < currentHeight;
  if (next.scale !== current.scale) return next.scale > current.scale;
  if (next.narrowCopy !== current.narrowCopy) return !next.narrowCopy;
  const nextShift = next.shiftX + next.shiftY;
  const currentShift = current.shiftX + current.shiftY;
  if (nextShift !== currentShift) return nextShift < currentShift;
  return next.shiftY < current.shiftY;
}

/** Choose a desktop photo placement that keeps the artist's highlighted countries visible. */
export function chooseHeroPhotoPlacement(countryCodes: string[] | undefined): HeroPhotoPlacement {
  const codes = countryCodes ?? [];
  const fallback: Candidate = { shiftX: 0, shiftY: 0, scale: 1, narrowCopy: false };
  let best = fallback;
  for (const candidate of candidates()) {
    if (better(candidate, best, codes)) best = candidate;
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
  const mapHeight = MAP_HEIGHT * scale;
  const photoHeight = PHOTO_HEIGHT * placement.scale;
  const stackBottom =
    PHOTO_TOP + placement.shiftY * scale + photoHeight + STACK_GAP + CREDIT_HEIGHT + STACK_GAP + TAPES_HEIGHT;
  return Math.max(Math.ceil(mapHeight + 32), Math.ceil(stackBottom + 36));
}

import { todayInHelsinki } from './dates';
import {
  MAX_TRIES,
  applyFinish,
  clueLabel,
  clueGroups,
  countriesSentence,
  decodePool,
  formatPlayDate,
  hintFor,
  nameTiles,
  parseSave,
  pickDailyRound,
  puzzleLabel,
  rosterKey,
  sanitizeRound,
  shareText,
  statusOf,
  summarizeRound,
  type PlayArtist,
  type PlayGeo,
  type PlaySave,
} from './play';
import { badgeUrl, pickBadge, resultTier, streakBadge } from './play-badges';

/**
 * Browser side of /play: ten artists a day, three tries each. State lives in
 * localStorage ("cme-play-v2"): today's guesses per artist plus the streak.
 * Nothing is sent anywhere.
 */

const STORAGE_KEY = 'cme-play-v2';

type PageData = { blob: string; countries: Array<{ code: string; name: string }>; geo: PlayGeo };

/**
 * Analytics hook. Nothing is wired yet: every event is dispatched as a DOM
 * CustomEvent ("cme:analytics") that a future Plausible or other script can
 * listen to. Events: play_start, play_guess, play_artist_finish, play_finish,
 * play_share, play_open_artist. Start and guess events carry the artist's place
 * in the round (0 to 9), never a slug, so a log of them is not a spoiler.
 */
function track(name: string, props: Record<string, string | number | boolean> = {}): void {
  document.dispatchEvent(new CustomEvent('cme:analytics', { detail: { name, props } }));
}

function q<T extends Element>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector);
  if (!node) throw new Error(`play: missing ${selector}`);
  return node;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function readSave(): PlaySave {
  try {
    return parseSave(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseSave(null);
  }
}

function writeSave(save: PlaySave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    /* private mode or storage full: the game still works, progress just will not persist */
  }
}

function start(): void {
  const root = document.querySelector<HTMLElement>('[data-play]');
  const dataNode = document.getElementById('play-data');
  if (!root || !dataNode?.textContent) return;

  const data = JSON.parse(dataNode.textContent) as PageData;
  const board = q<HTMLElement>(root, '[data-board]');
  const confirm = q<HTMLElement>(root, '[data-confirm]');
  const results = q<HTMLElement>(root, '[data-results]');
  const empty = q<HTMLElement>(root, '[data-empty]');

  let pool: PlayArtist[] = [];
  try {
    pool = decodePool(data.blob);
  } catch {
    pool = [];
  }
  const date = todayInHelsinki();
  const round = pickDailyRound(pool, date);
  if (!round.length) {
    empty.hidden = false;
    return;
  }
  // The pool and every artist outside today's ten are dropped from scope here.
  pool = [];

  const total = round.length;
  const answers = round.map((a) => a.countries.map((c) => c.code));
  const primaries = round.map((a) => a.countries.find((c) => c.primary)?.code ?? a.countries[0]!.code);
  const countryNames = new Map(data.countries.map((c) => [c.code, c.name]));
  const known = new Set(countryNames.keys());
  const roster = rosterKey(round.map((a) => a.slug));

  let save = readSave();
  const resumed = save.day?.date === date && save.day.roster === roster ? save.day : null;
  let guesses = sanitizeRound(resumed?.guesses ?? [], answers, known);
  let seen = Math.min(resumed?.seen ?? 0, summarizeRound(guesses, answers).finished);
  let started = guesses.some((g) => g.length > 0);

  const map = q<SVGSVGElement>(board, '[data-map]');
  const select = q<HTMLSelectElement>(board, '[data-select]');
  const pick = q<HTMLFormElement>(board, '[data-pick]');

  function persist(): void {
    save = { ...save, day: { date, roster, guesses, seen } };
    writeSave(save);
  }

  const dateLabel = formatPlayDate(date).replace(/ \d{4}$/, '');

  function fraction(target: HTMLElement, n: number): void {
    target.replaceChildren(document.createTextNode(`${n} `), el('span', undefined, '/'), document.createTextNode(` ${total}`));
    target.setAttribute('aria-label', `Artist ${n} of ${total}`);
  }

  function renderTrack(target: HTMLElement, current: number | null): void {
    const { statuses } = summarizeRound(guesses, answers);
    target.replaceChildren(
      ...statuses.map((status, i) => {
        const cls = status === 'won' ? 'is-ok' : status === 'lost' ? 'is-miss' : i === current ? 'is-cur' : '';
        return el('i', cls);
      }),
    );
  }

  function renderBoard(index: number): void {
    const artist = round[index]!;
    const mine = guesses[index]!;
    const misses = mine.length;
    const left = MAX_TRIES - misses;
    const primary = primaries[index]!;

    q<HTMLElement>(board, '[data-date]').textContent = dateLabel;
    fraction(q<HTMLElement>(board, '[data-frac]'), index + 1);
    renderTrack(q<HTMLElement>(board, '[data-track]'), index);
    q<HTMLElement>(board, '[data-tries]').textContent = `${left} ${left === 1 ? 'try' : 'tries'} left`;

    const pips = q<HTMLElement>(board, '[data-pips]');
    pips.replaceChildren(
      ...Array.from({ length: MAX_TRIES }, (_, i) => el('i', i < misses ? 'play-pip is-miss' : 'play-pip')),
    );

    const chips = q<HTMLElement>(board, '[data-chips]');
    const groups = clueGroups(artist);
    chips.setAttribute('aria-label', clueLabel(groups));
    chips.replaceChildren(
      ...groups.map((group) => {
        const wrap = el('div', 'play-group');
        wrap.append(el('span', 'play-group-label', group.label));
        const row = el('div', 'play-group-chips');
        for (const text of group.chips) {
          row.append(el('span', group.kind === 'type' ? 'play-chip is-type' : 'play-chip', text));
        }
        wrap.append(row);
        return wrap;
      }),
    );

    const tilesBox = q<HTMLElement>(board, '[data-tiles]');
    const words = nameTiles(artist.name, `${date}|${artist.slug}|name`, misses);
    tilesBox.setAttribute('aria-label', `Name with hidden letters: ${puzzleLabel(words)}`);
    tilesBox.replaceChildren(
      ...words.map((word) => {
        const w = el('span', 'play-word');
        for (const tile of word) {
          const letter = /[\p{L}\p{N}]/u.test(tile.text);
          const cls = tile.hidden ? 'play-tile is-hidden' : letter ? 'play-tile' : 'play-tile is-punct';
          // Hidden letters are empty boxes: no text node, nothing masked by CSS.
          w.append(el('span', cls, tile.hidden ? undefined : tile.text));
        }
        return w;
      }),
    );

    const hints = q<HTMLElement>(board, '[data-hints]');
    hints.replaceChildren(
      ...mine.map((code) => {
        const hint = hintFor(code, primary);
        const li = el('li', 'play-hint');
        li.append(el('b', undefined, countryNames.get(code) ?? code));
        const line = el('span');
        if (hint) {
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('class', 'play-arrow');
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('aria-hidden', 'true');
          svg.style.transform = `rotate(${Math.round(hint.bearing)}deg)`;
          for (const d of ['M12 4v16', 'M6 10l6-6 6 6']) {
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', d);
            svg.append(path);
          }
          line.append(svg, el('em', undefined, hint.text));
          line.querySelector('em')!.style.fontStyle = 'normal';
        }
        li.append(line);
        return li;
      }),
    );

    for (const group of map.querySelectorAll<SVGGElement>('[data-cc]')) {
      const code = group.dataset.cc ?? '';
      const missed = mine.includes(code);
      group.classList.toggle('is-miss', missed);
      if (group.getAttribute('role') === 'button') group.setAttribute('aria-disabled', missed ? 'true' : 'false');
    }

    const options = data.countries
      .filter((c) => !mine.includes(c.code))
      .map((c) => {
        const o = el('option', undefined, c.name);
        o.value = c.code;
        return o;
      });
    const placeholder = el('option', undefined, 'Select a country');
    placeholder.value = '';
    select.replaceChildren(placeholder, ...options);
  }

  /** The short stop between artists: name and country sentence only. No photo, no player. */
  function renderConfirm(index: number): void {
    const artist = round[index]!;
    const status = statusOf(guesses[index]!, answers[index]!);
    const tries = guesses[index]!.length;
    q<HTMLElement>(confirm, '[data-date]').textContent = dateLabel;
    fraction(q<HTMLElement>(confirm, '[data-frac]'), index + 1);
    renderTrack(q<HTMLElement>(confirm, '[data-track]'), null);
    q<HTMLElement>(confirm, '[data-found]').textContent =
      status === 'won' ? `Found in ${tries} ${tries === 1 ? 'try' : 'tries'}` : 'Not this time';
    q<HTMLElement>(confirm, '[data-name]').textContent = artist.name;
    q<HTMLElement>(confirm, '[data-countries]').textContent = countriesSentence(artist);
    q<HTMLAnchorElement>(confirm, '[data-open]').href = `/artists/${encodeURIComponent(artist.slug)}`;
    q<HTMLButtonElement>(confirm, '[data-next]').textContent = index + 1 === total ? 'See my results' : 'Next artist';
  }

  function spotifySlot(artist: PlayArtist): HTMLElement | null {
    if (!artist.spotify) return null;
    const box = el('div', 'embed listen-slot');
    box.dataset.embed = '';
    box.dataset.kind = 'spotify';
    box.dataset.src = `https://open.spotify.com/embed/artist/${artist.spotify}`;
    box.dataset.title = `Spotify player for ${artist.name}`;
    box.dataset.placeholder = 'false';
    const inner = el('div');
    const meta = el('div', 'meta', 'Listen');
    meta.style.color = '#fff';
    inner.append(meta, el('b', undefined, artist.name), el('p', 'muted', 'Nothing loads from Spotify until you press play.'));
    const button = el('button', 'btn pur');
    button.type = 'button';
    button.dataset.embedLoad = '';
    button.textContent = '\u25B6\u00A0 Load player';
    box.append(inner, button);
    return box;
  }

  /** One row per artist. Photo and player are built only when the row is opened. */
  function reviewRow(index: number): HTMLElement {
    const artist = round[index]!;
    const status = statusOf(guesses[index]!, answers[index]!);
    const tries = guesses[index]!.length;
    const row = el('details', 'play-row');
    const summary = el('summary');
    summary.append(
      el('i', status === 'won' ? 'play-mark is-ok' : 'play-mark is-miss'),
      el('b', undefined, artist.name),
      el('span', undefined, status === 'won' ? `Found in ${tries} ${tries === 1 ? 'try' : 'tries'}` : 'Not this time'),
    );
    row.append(summary);
    row.addEventListener('toggle', () => {
      if (!row.open || row.querySelector('.play-row-body')) return;
      const body = el('div', 'play-row-body');
      body.append(el('p', 'play-countries', countriesSentence(artist)));
      if (artist.photo) {
        const fig = el('figure', 'play-photo');
        const img = el('img');
        img.src = artist.photo.url;
        img.alt = `Press photo of ${artist.name}`;
        img.width = 1200;
        img.height = 800;
        img.loading = 'lazy';
        img.decoding = 'async';
        fig.append(img, el('figcaption', undefined, `Photo: ${artist.photo.credit}`));
        body.append(fig);
      }
      const link = el('a', 'btn pur', 'Open artist page');
      link.href = `/artists/${encodeURIComponent(artist.slug)}`;
      link.addEventListener('click', () => track('play_open_artist', { artist: artist.slug, from: 'results' }));
      const actions = el('div', 'play-actions');
      actions.append(link);
      const spotify = spotifySlot(artist);
      if (spotify) actions.append(spotify);
      body.append(actions);
      row.append(body);
    });
    return row;
  }

  function currentBadge() {
    const { score } = summarizeRound(guesses, answers);
    return pickBadge(date, score, total);
  }

  function renderResults(): void {
    const summary = summarizeRound(guesses, answers);
    const badge = currentBadge();
    q<HTMLElement>(results, '[data-date]').textContent = dateLabel;
    q<HTMLElement>(results, '[data-you]').textContent = badge.line;
    const img = q<HTMLImageElement>(results, '[data-badge-img]');
    img.src = badgeUrl(badge);
    img.alt = badge.title;

    const score = q<HTMLElement>(results, '[data-score]');
    score.replaceChildren(document.createTextNode(`${summary.score} `), el('span', undefined, '/'), document.createTextNode(` ${total}`));
    score.setAttribute('aria-label', `${summary.score} of ${total} artists found`);
    const grid = q<HTMLElement>(results, '[data-grid]');
    grid.replaceChildren(...summary.statuses.map((s) => el('i', s === 'won' ? 'play-sq is-ok' : 'play-sq is-miss')));

    const extra = streakBadge(save.streak.count);
    const box = q<HTMLElement>(results, '[data-streak-badge]');
    if (extra) {
      const small = q<HTMLImageElement>(box, '[data-streak-badge-img]');
      small.src = badgeUrl(extra);
      small.alt = extra.title;
      box.hidden = false;
    } else {
      box.hidden = true;
    }

    const n = save.streak.count;
    const best = save.streak.best;
    q<HTMLElement>(results, '[data-streak]').textContent =
      `${n} ${n === 1 ? 'day' : 'days'}` + (best > n ? `  \u00B7  Best ${best}` : '');

    q<HTMLElement>(results, '[data-review]').replaceChildren(...round.map((_, i) => reviewRow(i)));
  }

  function render(focusTop = false): void {
    const { finished } = summarizeRound(guesses, answers);
    board.hidden = confirm.hidden = results.hidden = true;
    let shown: HTMLElement;
    if (seen >= total) {
      renderResults();
      shown = results;
    } else if (finished > seen) {
      renderConfirm(seen);
      shown = confirm;
    } else {
      renderBoard(finished);
      shown = board;
    }
    shown.hidden = false;
    if (focusTop) {
      if (shown !== board) shown.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
  }

  function guess(code: string): void {
    const { finished } = summarizeRound(guesses, answers);
    if (seen >= total || finished > seen) return;
    const index = finished;
    const mine = guesses[index]!;
    if (!countryNames.has(code) || mine.includes(code)) return;
    if (!started) {
      started = true;
      track('play_start', { total });
    }
    mine.push(code);
    const status = statusOf(mine, answers[index]!);
    track('play_guess', { artist: index, n: mine.length, correct: status === 'won' });
    if (status !== 'playing') {
      track('play_artist_finish', { artist: index, found: status === 'won', tries: mine.length });
      const now = summarizeRound(guesses, answers);
      if (now.done) {
        const before = save.streak.count;
        save = { ...save, streak: applyFinish(save.streak, date) };
        track('play_finish', {
          score: now.score,
          total,
          tier: resultTier(now.score, total),
          streak: save.streak.count,
          streak_up: save.streak.count > before,
        });
      }
    }
    persist();
    render(status !== 'playing');
  }

  map.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const group = target.closest<SVGGElement>('[data-cc][role="button"]');
    if (group?.dataset.cc) guess(group.dataset.cc);
  });
  map.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const group = target.closest<SVGGElement>('[data-cc][role="button"]');
    if (group?.dataset.cc) {
      event.preventDefault();
      guess(group.dataset.cc);
    }
  });
  pick.addEventListener('submit', (event) => {
    event.preventDefault();
    if (select.value) guess(select.value);
  });

  q<HTMLButtonElement>(confirm, '[data-next]').addEventListener('click', () => {
    if (seen < summarizeRound(guesses, answers).finished) seen += 1;
    persist();
    render(true);
  });

  q<HTMLAnchorElement>(confirm, '[data-open]').addEventListener('click', () => {
    track('play_open_artist', { artist: round[seen]!.slug, from: 'confirm' });
  });

  const shareButton = q<HTMLButtonElement>(results, '[data-share]');
  const shareNote = q<HTMLElement>(results, '[data-share-note]');
  shareButton.addEventListener('click', async () => {
    const summary = summarizeRound(guesses, answers);
    const text = shareText(date, summary.statuses, currentBadge().title);
    const url = new URL('/play', window.location.origin).toString();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text, url });
        track('play_share', { method: 'native', score: summary.score });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const full = `${text}\n${url}`;
    let copied = false;
    try {
      await navigator.clipboard.writeText(full);
      copied = true;
    } catch {
      const area = el('textarea');
      area.value = full;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      area.remove();
    }
    shareNote.textContent = copied ? 'Result copied. Paste it anywhere.' : 'Could not copy. Select and copy the result from the page.';
    track('play_share', { method: copied ? 'copy' : 'failed', score: summary.score });
  });

  // Keep the saved state in step with what is on screen (drops a stale or mismatched save).
  persist();
  render();
}

start();

import { todayInHelsinki } from './dates';
import {
  MAX_TRIES,
  applyResult,
  clueLabel,
  clueParts,
  countriesSentence,
  decodePool,
  formatPlayDate,
  hintFor,
  nameTiles,
  parseSave,
  pickDaily,
  puzzleLabel,
  shareText,
  statusOf,
  type PlayArtist,
  type PlayGeo,
  type PlaySave,
} from './play';

/**
 * Browser side of /play. State lives in localStorage ("cme-play-v1"): today's
 * guesses plus the win streak. Nothing is sent anywhere.
 */

const STORAGE_KEY = 'cme-play-v1';

type PageData = { blob: string; countries: Array<{ code: string; name: string }>; geo: PlayGeo };

/**
 * Analytics hook. Nothing is wired yet: every event is dispatched as a DOM
 * CustomEvent ("cme:analytics") that a future Plausible or other script can
 * listen to. Events: play_start, play_guess, play_finish, play_share, play_open_artist.
 */
function track(name: string, props: Record<string, string | number | boolean> = {}): void {
  document.dispatchEvent(new CustomEvent('cme:analytics', { detail: { name, props } }));
}

function q<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`play: missing ${selector}`);
  return el;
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
    /* private mode or storage full: the game still works, the streak just will not persist */
  }
}

function start(): void {
  const root = document.querySelector<HTMLElement>('[data-play]');
  const dataNode = document.getElementById('play-data');
  if (!root || !dataNode?.textContent) return;

  const data = JSON.parse(dataNode.textContent) as PageData;
  const board = q<HTMLElement>(root, '[data-board]');
  const reveal = q<HTMLElement>(root, '[data-reveal]');
  const empty = q<HTMLElement>(root, '[data-empty]');

  let pool: PlayArtist[] = [];
  try {
    pool = decodePool(data.blob);
  } catch {
    pool = [];
  }
  const date = todayInHelsinki();
  const artist = pickDaily(pool, date);
  if (!artist) {
    empty.hidden = false;
    return;
  }
  // The pool and every other artist are dropped from memory-visible scope here.
  pool = [];

  const answers = artist.countries.map((c) => c.code);
  const countryNames = new Map(data.countries.map((c) => [c.code, c.name]));
  const geo = data.geo;

  let save = readSave();
  let guesses: string[] =
    save.day?.date === date
      ? [...new Set(save.day.guesses)].filter((g) => countryNames.has(g)).slice(0, MAX_TRIES)
      : [];
  // A win ends the game: ignore any guesses saved after it.
  const winAt = guesses.findIndex((g) => answers.includes(g));
  if (winAt >= 0) guesses = guesses.slice(0, winAt + 1);

  const map = q<SVGSVGElement>(board, '[data-map]');
  const select = q<HTMLSelectElement>(board, '[data-select]');
  const pick = q<HTMLFormElement>(board, '[data-pick]');
  let started = guesses.length > 0;

  function persist(): void {
    save = { ...save, day: { date, guesses } };
    writeSave(save);
  }

  function renderBoard(): void {
    const misses = guesses.length;
    const left = MAX_TRIES - misses;
    q<HTMLElement>(board, '[data-date]').textContent = formatPlayDate(date).replace(/ \d{4}$/, '');
    q<HTMLElement>(board, '[data-tries]').textContent = `${left} ${left === 1 ? 'try' : 'tries'} left`;

    const pips = q<HTMLElement>(board, '[data-pips]');
    pips.replaceChildren(
      ...Array.from({ length: MAX_TRIES }, (_, i) => el('i', i < misses ? 'play-pip is-miss' : 'play-pip')),
    );

    const chips = q<HTMLElement>(board, '[data-chips]');
    const parts = clueParts(artist!);
    chips.setAttribute('aria-label', clueLabel(parts));
    const renderPart = (part: (typeof parts)[number]): HTMLElement => {
      if (part.kind === 'type') return el('span', 'play-chip is-type', part.text);
      if (part.kind === 'chip') return el('span', 'play-chip', part.text);
      if (part.kind === 'word') return el('span', 'play-join', part.text);
      if (part.kind === 'comma') return el('span', 'play-comma', ',');
      return el('span');
    };
    const clauses: Array<typeof parts> = [[]];
    for (const part of parts) {
      if (part.kind === 'sep') clauses.push([]);
      else clauses[clauses.length - 1].push(part);
    }
    chips.replaceChildren(
      ...clauses.map((clause, i) => {
        const wrap = el('span', 'play-clause');
        if (i > 0) {
          const sep = el('span', 'play-sep', '\u00b7');
          sep.setAttribute('aria-hidden', 'true');
          wrap.append(sep);
        }
        const nodes: HTMLElement[] = [];
        for (let i = 0; i < clause.length; i += 1) {
          const part = clause[i]!;
          const next = clause[i + 1];
          if (part.kind === 'chip' && next?.kind === 'comma') {
            const item = el('span', 'play-item');
            item.append(renderPart(part), renderPart(next));
            nodes.push(item);
            i += 1;
          } else if (part.kind === 'word' && part.text === 'and' && next?.kind === 'chip') {
            const item = el('span', 'play-item');
            item.append(renderPart(part), renderPart(next));
            nodes.push(item);
            i += 1;
          } else {
            nodes.push(renderPart(part));
          }
        }
        wrap.append(...nodes);
        return wrap;
      }),
    );

    const tilesBox = q<HTMLElement>(board, '[data-tiles]');
    const words = nameTiles(artist!.name, `${date}|${artist!.slug}|name`, misses);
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
      ...guesses.map((code) => {
        const hint = hintFor(code, answers, geo);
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
      const missed = guesses.includes(code);
      group.classList.toggle('is-miss', missed);
      if (group.getAttribute('role') === 'button') group.setAttribute('aria-disabled', missed ? 'true' : 'false');
    }

    const options = data.countries
      .filter((c) => !guesses.includes(c.code))
      .map((c) => {
        const o = el('option', undefined, c.name);
        o.value = c.code;
        return o;
      });
    const placeholder = el('option', undefined, 'Select a country');
    placeholder.value = '';
    select.replaceChildren(placeholder, ...options);
  }

  function renderReveal(status: 'won' | 'lost'): void {
    const tries = guesses.length;
    q<HTMLElement>(reveal, '[data-found]').textContent =
      status === 'won' ? `Found in ${tries} ${tries === 1 ? 'try' : 'tries'}` : 'Not this time';
    q<HTMLElement>(reveal, '[data-name]').textContent = artist!.name;
    q<HTMLElement>(reveal, '[data-countries]').textContent = countriesSentence(artist!);

    const photo = q<HTMLElement>(reveal, '[data-photo]');
    if (artist!.photo) {
      q<HTMLImageElement>(photo, '[data-photo-img]').src = artist!.photo.url;
      q<HTMLElement>(photo, '[data-credit]').textContent = `Photo: ${artist!.photo.credit}`;
      photo.hidden = false;
    } else {
      photo.hidden = true;
    }

    const open = q<HTMLAnchorElement>(reveal, '[data-open]');
    open.href = `/artists/${encodeURIComponent(artist!.slug)}`;

    const spotify = q<HTMLElement>(reveal, '[data-spotify]');
    spotify.replaceChildren();
    if (artist!.spotify) {
      const box = el('div', 'embed listen-slot');
      box.dataset.embed = '';
      box.dataset.kind = 'spotify';
      box.dataset.src = `https://open.spotify.com/embed/artist/${artist!.spotify}`;
      box.dataset.title = `Spotify player for ${artist!.name}`;
      box.dataset.placeholder = 'false';
      const inner = el('div');
      const meta = el('div', 'meta', 'Listen');
      meta.style.color = '#fff';
      inner.append(meta, el('b', undefined, artist!.name), el('p', 'muted', 'Nothing loads from Spotify until you press play.'));
      const button = el('button', 'btn pur');
      button.type = 'button';
      button.dataset.embedLoad = '';
      button.textContent = '\u25B6\u00A0 Load player';
      box.append(inner, button);
      spotify.append(box);
    }

    const n = save.streak.count;
    const best = save.streak.best;
    q<HTMLElement>(reveal, '[data-streak]').textContent =
      `${n} ${n === 1 ? 'day' : 'days'}` + (best > n ? `  \u00B7  Best ${best}` : '');
  }

  function render(focusReveal = false): void {
    const status = statusOf(guesses, answers);
    if (status === 'playing') {
      board.hidden = false;
      reveal.hidden = true;
      renderBoard();
    } else {
      board.hidden = true;
      reveal.hidden = false;
      renderReveal(status);
      if (focusReveal) {
        reveal.focus({ preventScroll: true });
        window.scrollTo({ top: 0 });
      }
    }
  }

  function guess(code: string): void {
    if (statusOf(guesses, answers) !== 'playing') return;
    if (!countryNames.has(code) || guesses.includes(code)) return;
    if (!started) {
      started = true;
      track('play_start');
    }
    guesses.push(code);
    const status = statusOf(guesses, answers);
    track('play_guess', { n: guesses.length, correct: status === 'won' });
    if (status !== 'playing') {
      save = { ...save, streak: applyResult(save.streak, date, status === 'won') };
      track('play_finish', { won: status === 'won', tries: guesses.length, artist: artist!.slug });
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

  const shareButton = q<HTMLButtonElement>(reveal, '[data-share]');
  const shareNote = q<HTMLElement>(reveal, '[data-share-note]');
  shareButton.addEventListener('click', async () => {
    const text = shareText(date, guesses, answers, geo);
    const url = new URL('/play', window.location.origin).toString();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text, url });
        track('play_share', { method: 'native' });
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
    track('play_share', { method: copied ? 'copy' : 'failed' });
  });

  q<HTMLAnchorElement>(reveal, '[data-open]').addEventListener('click', () => {
    track('play_open_artist', { artist: artist!.slug });
  });

  render();
}

start();

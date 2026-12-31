/**
 * Reads a Google Takeout watch history. The format is not documented: these rules come
 * from a real export. The file also lists the YouTube videos, which must not be sent.
 */

export interface TakeoutListen {
  /** Unix timestamp, in seconds. */
  listenedAt: number;
  artist: string;
  title: string;
  videoId: string;
}

export interface TakeoutHistory {
  /** Oldest first. */
  listens: TakeoutListen[];
  /** Tracks left for another one within seconds, oldest first. */
  skipped: TakeoutListen[];
  /** YouTube Music entries without artist, title or date. */
  incomplete: number;
}

export type TakeoutErrorKind = 'html' | 'unreadable' | 'not-a-history' | 'no-music';

export class TakeoutError extends Error {
  readonly kind: TakeoutErrorKind;

  constructor(kind: TakeoutErrorKind) {
    super(kind);
    this.name = 'TakeoutError';
    this.kind = kind;
  }
}

const SKIPPED_SECONDS = 30;
const TOPIC = / - Topic$/;
/** What labels add to the titles of clips: it would hide duplicates with other sources. */
const CLIP_LABEL = /\s*[([][^)\]]*\b(official|officiel|clip|video|vidéo|lyrics?)\b[^)\]]*[)\]]/giu;
/** The channel YouTube uses when it does not know the artist. */
const UNKNOWN_ARTIST = 'Release';
/** What surrounds the title, in the languages we know for sure. */
const KNOWN_AFFIXES = [
  { prefix: 'Vous avez regardé ', suffix: '' },
  { prefix: 'Watched ', suffix: '' },
];
/** Below this, tracks may share a first word by chance. */
const MIN_TITLES_TO_GUESS = 20;

interface Affix {
  prefix: string;
  suffix: string;
}

interface Entry {
  title: string;
  url: URL | null;
  channel: string;
  /** Milliseconds. Infinity when missing, to be sorted last. */
  time: number;
}

/** Google uses non-breaking spaces in some languages. */
const clean = (text: unknown) =>
  typeof text === 'string' ? text.replace(/\s+/gu, ' ').trim() : '';

function parseUrl(value: unknown): URL | null {
  try {
    return typeof value === 'string' ? new URL(value) : null;
  } catch {
    return null;
  }
}

function readEntry(value: unknown): Entry {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const [subtitle] = Array.isArray(raw.subtitles) ? (raw.subtitles as unknown[]) : [];
  const time = typeof raw.time === 'string' ? Date.parse(raw.time) : NaN;
  return {
    title: clean(raw.title),
    url: parseUrl(raw.titleUrl),
    channel: clean((subtitle as Record<string, unknown> | undefined)?.name),
    time: Number.isNaN(time) ? Infinity : time,
  };
}

function parseEntries(text: string): Entry[] {
  if (/^\s*</u.test(text)) throw new TakeoutError('html');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new TakeoutError('unreadable');
  }
  if (!Array.isArray(data)) throw new TakeoutError('not-a-history');
  const entries = data.map(readEntry);
  if (!entries.some((entry) => entry.url && Number.isFinite(entry.time))) {
    throw new TakeoutError('not-a-history');
  }
  return entries;
}

function commonStart(texts: string[]): string {
  return texts.reduce((common, text) => {
    let length = 0;
    while (length < common.length && common[length] === text[length]) length += 1;
    return common.slice(0, length);
  });
}

const reverse = (text: string) => [...text].reverse().join('');

/** The words Google adds around each title, such as "Vous avez regardé". */
function findAffix(titles: string[]): Affix {
  const known = KNOWN_AFFIXES.find(
    ({ prefix }) => titles.filter((t) => t.startsWith(prefix)).length > titles.length / 2,
  );
  if (known) return known;
  if (new Set(titles).size < MIN_TITLES_TO_GUESS) return { prefix: '', suffix: '' };
  // Whole words only: titles may start or end with the same letters.
  const start = commonStart(titles);
  const end = reverse(commonStart(titles.map(reverse)));
  return {
    prefix: start.slice(0, start.lastIndexOf(' ') + 1),
    suffix: end.includes(' ') ? end.slice(end.indexOf(' ')) : '',
  };
}

function toListen({ title, url, channel, time }: Entry, affix: Affix): TakeoutListen | null {
  const videoId = url?.searchParams.get('v') ?? '';
  // Google repeats the address when the track no longer exists.
  if (!videoId || !channel || !Number.isFinite(time) || title.includes('://')) return null;

  let artist = channel.replace(TOPIC, '');
  let name = title;
  if (name.startsWith(affix.prefix)) name = name.slice(affix.prefix.length);
  if (name.endsWith(affix.suffix)) name = name.slice(0, name.length - affix.suffix.length);
  name = name.trim();
  if (!TOPIC.test(channel)) {
    // A video clip: the channel may be a label, and the title often names the artist.
    name = name.replace(CLIP_LABEL, '').trim() || name;
    artist = artist.replace(/VEVO$/, '');
    const separator = name.indexOf(' - ');
    if (separator > 0) {
      artist = name.slice(0, separator).trim();
      name = name.slice(separator + 3).trim();
    }
  } else if (artist === UNKNOWN_ARTIST) {
    return null;
  }
  if (!artist || !name) return null;
  return { listenedAt: Math.floor(time / 1000), artist, title: name, videoId };
}

export function parseTakeout(text: string): TakeoutHistory {
  const entries = parseEntries(text).sort((a, b) =>
    a.time === b.time ? 0 : a.time < b.time ? -1 : 1,
  );
  const isMusic = (entry: Entry) => entry.url?.hostname === 'music.youtube.com';
  const titles = entries
    .filter((entry) => isMusic(entry) && entry.channel)
    .map((entry) => entry.title);
  if (titles.length === 0) throw new TakeoutError('no-music');
  const affix = findAffix(titles);

  const history: TakeoutHistory = { listens: [], skipped: [], incomplete: 0 };
  entries.forEach((entry, index) => {
    if (!isMusic(entry)) return;
    const listen = toListen(entry, affix);
    if (!listen) {
      history.incomplete += 1;
      return;
    }
    // A video started right after also means that the track was left.
    const following = entries[index + 1]?.time ?? Infinity;
    const skipped = following - entry.time < SKIPPED_SECONDS * 1000;
    (skipped ? history.skipped : history.listens).push(listen);
  });
  return history;
}

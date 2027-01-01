import { type AlbumKind, fetchTracks, type Period } from '../artists/api';
import type { ApiClient } from '../api/client';
import type { Credit } from '../listens/api';

const { compare } = new Intl.Collator('fr', { sensitivity: 'base', ignorePunctuation: true });

export type Kind = 'artist' | 'album' | 'track';
export type Status = 'to_discover' | 'listened' | 'loved';
export type Medium = 'cd' | 'vinyl' | 'file';

/** What the user typed. Null or empty when they did not. */
export interface Typed {
  /** Out of 5, by halves. */
  rating: number | null;
  /** Only when chosen, see `statusOf`. */
  status: Status | null;
  tags: string[];
  media: Medium[];
}

export interface Personal extends Typed {
  kind: Kind;
  id: string;
  listenCount: number;
  /** The user marked the album of this track as listened. */
  albumListened?: boolean;
}

export interface Item extends Personal {
  name: string;
  artists: Credit[];
  genres: string[];
  latest: number | null;
}

/** A track, with what surrounds it. */
export interface TrackItem extends Item {
  kind: 'track';
  /** Those that its listens belong to, the latest heard first. */
  albums: { id: string; name: string }[];
  /** The members of its band when its album came out. Null when nobody knows. */
  lineup: { year: number; musicians: Musician[] } | null;
}

export interface Musician {
  id: string;
  name: string;
  roles: string[];
  /** What is known of their time in the band, when it may not cover that year. */
  doubt: Period | null;
}

export interface Named {
  name: string;
  artists: Credit[];
}

export interface Result extends Named {
  kind: 'artist' | 'album';
  id: string;
  country?: string | null;
  details?: string | null;
  albumKind?: AlbumKind;
  released?: string | null;
}

export type Changes = Partial<Typed> & { added?: true };

/** Without a choice, the listens decide, or the album of a track. */
export function statusOf({ status, listenCount, albumListened }: Personal): Status {
  return status ?? (listenCount > 0 || albumListened ? 'listened' : 'to_discover');
}

export const isLocal = (id: string) => id.startsWith('local:');

const PAGES: Record<Kind, string> = {
  artist: 'groupes',
  album: 'albums',
  track: 'morceaux',
};
export const pagePath = (kind: Kind, id: string) => `/${PAGES[kind]}/${encodeURIComponent(id)}`;

const path = (kind: Kind, id: string) => `/api/library/${kind}/${encodeURIComponent(id)}`;
const albumPath = (id: string, action: string) =>
  `/api/library/albums/${encodeURIComponent(id)}/${action}`;

export async function fetchLibrary(api: ApiClient): Promise<Item[]> {
  return ((await api.get('/api/library')) as { items: Item[] }).items;
}

export async function fetchItem(api: ApiClient, kind: Kind, id: string): Promise<Item> {
  return (await api.get(path(kind, id))) as Item;
}

/** The track may have another identifier on the album: they are then told apart by title. */
export async function fetchLength(
  api: ApiClient,
  { id, name, albums }: TrackItem,
): Promise<number | null> {
  const isNamed = (title: string) => compare(title, name) === 0;
  for (const album of albums) {
    const tracks = await fetchTracks(api, album.id);
    const track =
      tracks.find(({ mbid, personal }) => mbid === id || personal.id === id) ??
      tracks.find(({ title }) => isNamed(title));
    if (track?.milliseconds) return track.milliseconds;
  }
  return null;
}

export async function saveChanges(
  api: ApiClient,
  { kind, id }: Pick<Personal, 'kind' | 'id'>,
  { name, artists }: Named,
  changes: Changes,
): Promise<Typed> {
  return (await api.patch(path(kind, id), {
    name,
    artists,
    ...changes,
  })) as Typed;
}

export async function fetchTags(api: ApiClient): Promise<string[]> {
  return ((await api.get('/api/tags')) as { tags: string[] }).tags;
}

export async function search(api: ApiClient, kind: Result['kind'], q: string): Promise<Result[]> {
  const query = new URLSearchParams({ kind, q }).toString();
  return ((await api.get(`/api/search?${query}`)) as { results: Result[] }).results;
}

export async function createAlbum(api: ApiClient, artist: string, title: string): Promise<string> {
  return ((await api.post('/api/library/albums', { artist, title })) as { id: string }).id;
}

export async function attachAlbum(api: ApiClient, id: string, target: Result): Promise<void> {
  const { id: known, name, artists } = target;
  await api.post(albumPath(id, 'attachment'), { id: known, name, artists });
}

export async function addListen(
  api: ApiClient,
  id: string,
  medium: Medium,
  listenedAt?: number,
): Promise<void> {
  await api.post(albumPath(id, 'listens'), {
    medium,
    ...(listenedAt && { listenedAt }),
  });
}

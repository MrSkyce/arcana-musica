import type { ApiClient } from '../api/client';
import type { Personal } from '../library/api';

export interface Period {
  begin: string | null;
  end: string | null;
  ended: boolean;
}

export interface Relation {
  kind: 'member' | 'alias' | 'subgroup';
  id: string;
  name: string;
  /** The other one is a person. */
  solo: boolean;
  /**
   * For a member: true when the artist of the page belongs to the other one.
   * For an alias: true when the artist of the page performs under the other name.
   */
  outgoing: boolean;
  roles: string[];
  periods: Period[];
  current: boolean;
  otherBands: { id: string; name: string }[];
  /** On stage: they tell who the member is, and lead nowhere. */
  otherNames: { id: string; name: string }[];
}

/** The person behind the name of the page. A band may also have another name, which is a project. */
export const isRealName = ({ kind, outgoing, solo }: Relation) =>
  kind === 'alias' && !outgoing && solo;

export type AlbumKind = 'album' | 'ep' | 'single' | 'live' | 'compilation' | 'other';

export interface Album {
  mbid: string;
  title: string;
  kind: AlbumKind;
  released: string | null;
  personal: Personal;
}

export interface Artist {
  id: string;
  name: string;
  /** Its details have not been read yet. */
  pending: boolean;
  solo: boolean;
  country: string | null;
  genres: string[];
  summary: { text: string; url: string; language: string } | null;
  relations: Relation[];
  albums: Album[];
  personal: Personal;
  /** Of the ratings of its albums and tracks. */
  average: { rating: number; count: number } | null;
  listenCount: number;
  /** The latest first. The sum of their listens is `listenCount`. */
  heard: Heard[];
}

/** A track, or an album heard as a whole. */
export interface Heard {
  kind: 'track' | 'album';
  /** Null for a track that no source knows, of a band chosen by the user. */
  id: string | null;
  name: string;
  listenCount: number;
  latest: number;
}

export interface Track {
  mbid: string;
  title: string;
  disc: number;
  position: number;
  milliseconds: number | null;
  personal: Personal;
}

export async function fetchArtist(api: ApiClient, id: string): Promise<Artist> {
  return (await api.get(`/api/artists/${encodeURIComponent(id)}`)) as Artist;
}

export async function refreshArtist(api: ApiClient, id: string): Promise<void> {
  await api.post(`/api/artists/${encodeURIComponent(id)}/refresh`);
}

export async function fetchTracks(api: ApiClient, albumId: string): Promise<Track[]> {
  const path = `/api/albums/${encodeURIComponent(albumId)}/tracks`;
  return ((await api.get(path)) as { tracks: Track[] }).tracks;
}

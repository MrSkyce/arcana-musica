import type { ApiClient } from '../api/client';

export interface Listen {
  id: string;
  /** Unix timestamp, in seconds. */
  listenedAt: number;
  artist: string;
  title: string;
  album: string | null;
  source: string;
  /** "pending" until the listen has been searched. */
  recognition: 'pending' | 'matched' | 'unmatched' | 'corrected' | 'typed';
  artists: Credit[];
  trackId: string | null;
  /** For the listen of a whole album, typed by the user. */
  albumId: string | null;
  loved: boolean;
}

export interface Credit {
  /** Null for an artist typed by hand: there is no page about them. */
  id: string | null;
  name: string;
}

export interface UnmatchedTrack {
  artist: string;
  title: string;
  listenCount: number;
  latest: number;
}

export interface Suggestion {
  id: string;
  title: string;
  artists: Credit[];
  album: string | null;
}

export interface ListenPage {
  listens: Listen[];
  next: string | null;
}

export interface SyncStatus {
  running: boolean;
  succeededAt: number | null;
  error: string | null;
  historyComplete: boolean;
}

export async function fetchListens(api: ApiClient, before: string | null): Promise<ListenPage> {
  const query = before ? `?${new URLSearchParams({ before }).toString()}` : '';
  return (await api.get(`/api/listens${query}`)) as ListenPage;
}

export async function deleteListen(api: ApiClient, id: string): Promise<void> {
  await api.delete(`/api/listens?${new URLSearchParams({ id }).toString()}`);
}

export async function fetchSyncStatus(api: ApiClient): Promise<SyncStatus> {
  return (await api.get('/api/sync')) as SyncStatus;
}

export async function startSync(api: ApiClient): Promise<void> {
  await api.post('/api/sync');
}

export async function fetchUnmatched(api: ApiClient): Promise<UnmatchedTrack[]> {
  const { tracks } = (await api.get('/api/listens/unmatched')) as {
    tracks: UnmatchedTrack[];
  };
  return tracks;
}

export async function fetchSuggestions(
  api: ApiClient,
  artist: string,
  title: string,
): Promise<Suggestion[]> {
  const query = new URLSearchParams({ artist, title }).toString();
  const answer = (await api.get(`/api/tracks/suggestions?${query}`)) as {
    tracks: Suggestion[];
  };
  return answer.tracks;
}

export async function saveCorrection(
  api: ApiClient,
  artist: string,
  title: string,
  recordingId: string,
): Promise<void> {
  await api.put('/api/corrections', { artist, title, recordingId });
}

/** What the user decided about a track name. */
export interface Correction {
  kind: 'track' | 'erased';
  artist: string;
  title: string;
  /** Null when the track is erased. */
  chosen: Suggestion | null;
}

export async function fetchCorrections(api: ApiClient): Promise<Correction[]> {
  return ((await api.get('/api/corrections')) as { corrections: Correction[] }).corrections;
}

export async function cancelCorrection(
  api: ApiClient,
  { kind, artist, title }: Pick<Correction, 'kind' | 'artist' | 'title'>,
): Promise<void> {
  await api.delete(`/api/corrections?${new URLSearchParams({ kind, artist, title }).toString()}`);
}

/** Hides the listens of a track, past and future. */
export async function eraseTrack(
  api: ApiClient,
  { artist, title }: Pick<UnmatchedTrack, 'artist' | 'title'>,
): Promise<void> {
  await api.put('/api/erasures', { artist, title });
}

export function correctionPath(artist: string, title: string): string {
  return `/ecoutes/correction?${new URLSearchParams({ artiste: artist, titre: title }).toString()}`;
}

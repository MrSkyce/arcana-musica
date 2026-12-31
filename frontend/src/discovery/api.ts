import type { ApiClient } from '../api/client';
import type { AlbumKind } from '../artists/api';

interface Band {
  id: string;
  name: string;
}

export interface Proposal extends Band {
  /** The bands of the library that it is close to. */
  because: Band[];
}

export interface Release {
  id: string;
  title: string;
  kind: AlbumKind;
  /** A year, a month or a day, depending on what is known. */
  date: string;
  /** Only those of the library. */
  artists: Band[];
}

export interface Discovery {
  /** The library has no band yet. */
  empty: boolean;
  /** Null until the first search. */
  updatedAt: number | null;
  /** The best ones first. */
  artists: Proposal[];
  releases: Release[];
}

export async function fetchDiscovery(api: ApiClient): Promise<Discovery> {
  return (await api.get('/api/discovery')) as Discovery;
}

export async function dismiss(
  api: ApiClient,
  { id, name }: Band,
  dismissed: boolean,
): Promise<void> {
  await api.put(`/api/discovery/artists/${encodeURIComponent(id)}`, { name, dismissed });
}

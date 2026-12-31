import type { ApiClient } from '../api/client';

export interface Listen {
  id: string;
  /** Unix timestamp, in seconds. */
  listenedAt: number;
  artist: string;
  title: string;
  album: string | null;
  source: string;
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

export async function fetchSyncStatus(api: ApiClient): Promise<SyncStatus> {
  return (await api.get('/api/sync')) as SyncStatus;
}

export async function startSync(api: ApiClient): Promise<void> {
  await api.post('/api/sync');
}

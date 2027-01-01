import type { ApiClient } from '../api/client';

export interface Family {
  id: string;
  name: string;
  /** The family that it divides. */
  parent: string | null;
}

/** How the genres are gathered. */
export interface Sorting {
  families: Family[];
  /** The families and subfamilies of each genre. */
  genres: Record<string, string[]>;
}

export async function fetchSorting(api: ApiClient): Promise<Sorting> {
  return (await api.get('/api/genres')) as Sorting;
}

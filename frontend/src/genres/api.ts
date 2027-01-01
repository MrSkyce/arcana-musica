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
  /** The genres that the user moved. */
  changed: string[];
}

export async function fetchSorting(api: ApiClient): Promise<Sorting> {
  return (await api.get('/api/genres')) as Sorting;
}

/** Replaces all the families of a genre. `null` gives back the original ones. */
export async function moveGenre(
  api: ApiClient,
  genre: string,
  families: string[] | null,
): Promise<Sorting> {
  return (await api.put('/api/genres', { genre, families })) as Sorting;
}

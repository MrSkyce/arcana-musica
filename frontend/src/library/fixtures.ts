import type { Item, Kind, Personal } from './api';

/** Invented data only: this repository is public. */
export function nothing(kind: Kind, id: string): Personal {
  return {
    kind,
    id,
    rating: null,
    status: null,
    tags: [],
    media: [],
    listenCount: 0,
  };
}

export function item(kind: Kind, name: string, more: Partial<Item> = {}): Item {
  const artists = kind === 'artist' ? [] : [{ id: 'band-1', name: 'Les Phares' }];
  return {
    ...nothing(kind, `id-${name}`),
    name,
    artists,
    genres: [],
    latest: null,
    ...more,
  };
}

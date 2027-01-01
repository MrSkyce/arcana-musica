import { searchFor } from '../ui/search';
import { type Item, type Kind, type Medium, type Status, statusOf } from './api';

export interface Filters {
  words: string;
  kind: Kind | '';
  status: Status | '';
  tag: string;
  genre: string;
  owned: Medium | 'any' | '';
}

const ORDER: Kind[] = ['artist', 'album', 'track'];
const { compare } = new Intl.Collator('fr', {
  sensitivity: 'base',
  numeric: true,
});

export function filterItems(items: Item[], filters: Filters): Item[] {
  const isNamed = searchFor(filters.words);
  return items
    .filter((item) => {
      return (
        isNamed(item.name, ...item.artists.map(({ name }) => name)) &&
        (!filters.kind || item.kind === filters.kind) &&
        (!filters.status || statusOf(item) === filters.status) &&
        (!filters.tag || item.tags.includes(filters.tag)) &&
        (!filters.genre || item.genres.includes(filters.genre)) &&
        (!filters.owned ||
          (filters.owned === 'any' ? item.media.length > 0 : item.media.includes(filters.owned)))
      );
    })
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || compare(a.name, b.name));
}

export const distinct = (values: string[]) => [...new Set(values)].sort(compare);

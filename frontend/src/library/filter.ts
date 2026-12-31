import { type Item, type Kind, type Medium, type Status, statusOf } from './api';

export interface Filters {
  words: string;
  kind: Kind | '';
  status: Status | '';
  tag: string;
  genre: string;
  owned: Medium | 'any' | '';
}

/** Without case nor accents. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

const ORDER: Kind[] = ['artist', 'album', 'track'];
const { compare } = new Intl.Collator('fr', {
  sensitivity: 'base',
  numeric: true,
});

export function filterItems(items: Item[], filters: Filters): Item[] {
  const words = fold(filters.words).split(/\s+/);
  return items
    .filter((item) => {
      const text = fold([item.name, ...item.artists.map(({ name }) => name)].join(' '));
      return (
        words.every((word) => text.includes(word)) &&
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

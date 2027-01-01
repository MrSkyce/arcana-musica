import type { ChoiceGroup } from '../ui/Picker';
import type { Family, Sorting } from './api';

const METAL = 'metal';
/** Tells a genre from a family that has the same name, such as rock. */
const GENRE = 'genre:';
const { compare } = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

interface Band {
  genres: string[];
}
/** A style is a family, a subfamily, or a genre. */
export interface Style {
  value: string;
  name: string;
  bands: number;
}
export interface StyleGroup extends Style {
  /** Its subfamilies, without the empty ones. */
  parts: Style[];
}

const mostBands = (a: Style, b: Style) => b.bands - a.bands || compare(a.name, b.name);

const familiesOf = ({ genres }: Band, sorting: Sorting) =>
  new Set(genres.flatMap((genre) => sorting.genres[genre] ?? []));

/** What the menu of styles offers: metal first, then the families with the most bands. */
export function styleGroups(bands: Band[], sorting: Sorting): StyleGroup[] {
  const counts = new Map<string, number>();
  for (const band of bands) {
    for (const family of familiesOf(band, sorting)) {
      counts.set(family, (counts.get(family) ?? 0) + 1);
    }
  }
  const under = (parent: string | null): Style[] =>
    sorting.families
      .filter((family) => family.parent === parent && counts.has(family.id))
      .map(({ id, name }) => ({ value: id, name, bands: counts.get(id) ?? 0 }))
      .sort(mostBands);
  return under(null)
    .map((family) => ({ ...family, parts: under(family.value) }))
    .sort((a, b) => Number(b.value === METAL) - Number(a.value === METAL));
}

/** The same, for a panel. A divided family has its own title, and also offers all of it. */
export function styleChoices(groups: StyleGroup[]): ChoiceGroup[] {
  const shelves: ChoiceGroup[] = [];
  for (const { parts, ...family } of groups) {
    const last = shelves.at(-1);
    if (parts.length > 0) {
      const all = { ...family, name: `Tout le ${family.name.toLowerCase()}` };
      shelves.push({ title: family.name, choices: [all, ...parts] });
    } else if (last && !last.title) {
      last.choices.push(family);
    } else {
      shelves.push({ choices: [family] });
    }
  }
  return shelves;
}

/** The genres of these bands, the most frequent first. */
export function countGenres(bands: Band[]): Style[] {
  const counts = new Map<string, number>();
  for (const genre of bands.flatMap(({ genres }) => genres)) {
    counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }
  return [...counts]
    .map(([genre, count]) => ({ value: GENRE + genre, name: genre, bands: count }))
    .sort(mostBands);
}

export const genresOf = (family: string, bands: Band[], sorting: Sorting): Style[] =>
  countGenres(bands).filter(({ name }) => sorting.genres[name]?.includes(family));

/** Each family and subfamily with its genres. A divided family only keeps the undivided ones. */
export function genreShelves(bands: Band[], sorting: Sorting): (Style & { genres: Style[] })[] {
  const parents = new Map(sorting.families.map(({ id, parent }) => [id, parent]));
  return styleGroups(bands, sorting)
    .flatMap(({ parts, ...family }) => [family, ...parts])
    .map(({ value, name }) => {
      const familiesIn = (genre: string) => sorting.genres[genre] ?? [];
      const genres = genresOf(value, bands, sorting).filter(
        (genre) => !familiesIn(genre.name).some((id) => parents.get(id) === value),
      );
      const names = new Set(genres.map((genre) => genre.name));
      return {
        value,
        name: [...parents.values()].includes(value) ? `${name}, sans précision` : name,
        bands: bands.filter((band) => band.genres.some((genre) => names.has(genre))).length,
        genres,
      };
    })
    .filter(({ genres }) => genres.length > 0);
}

const familyOf = (style: string, { families }: Sorting): Family | undefined =>
  families.find(({ id }) => id === style);
const genreOf = (style: string) =>
  style.startsWith(GENRE) ? style.slice(GENRE.length) : undefined;

export const isFamily = (style: string, sorting: Sorting) => familyOf(style, sorting) !== undefined;

/** False for what an old address may contain. */
export function isStyle(style: string, sorting: Sorting): boolean {
  const genre = genreOf(style);
  return genre === undefined ? isFamily(style, sorting) : genre in sorting.genres;
}

export const styleName = (style: string, sorting: Sorting) =>
  genreOf(style) ?? familyOf(style, sorting)?.name ?? style;

/** Whether one of these genres belongs to the style. */
export function hasStyle(genres: string[], style: string, sorting: Sorting): boolean {
  const wanted = genreOf(style);
  return genres.some((genre) =>
    wanted === undefined ? sorting.genres[genre]?.includes(style) : genre === wanted,
  );
}

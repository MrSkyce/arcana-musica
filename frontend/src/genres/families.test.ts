import { expect, test } from 'vitest';

import { genreShelves, genresOf, hasStyle, isStyle, styleGroups, styleName } from './families';
import { SORTING } from './fixtures';

const bands = [
  ['rock'],
  ['rock', 'pop rock'],
  ['pop rock', 'rock'],
  ['black metal', 'atmospheric black metal'],
  ['folk metal', 'metal'],
  ['jazz'],
  ['jazz'],
  [],
].map((genres) => ({ genres }));

test('metal comes first, then the families with the most bands', () => {
  const groups = styleGroups(bands, SORTING);

  expect(groups.map(({ name, bands }) => [name, bands])).toEqual([
    ['Metal', 2],
    ['Rock', 3],
    ['Jazz et blues', 2],
    ['Pop', 2],
    ['Folk et country', 1],
  ]);
});

test('a subfamily without any band is left out', () => {
  const [metal, rock] = styleGroups(bands, SORTING);

  expect(metal?.parts.map(({ name, bands }) => [name, bands])).toEqual([
    ['Black metal', 1],
    ['Folk, viking et pagan', 1],
  ]);
  expect(rock?.parts).toEqual([]);
});

test('gives the genres of a family, the most frequent first', () => {
  const names = (family: string) => genresOf(family, bands, SORTING).map(({ name }) => name);

  expect(names('rock')).toEqual(['rock', 'pop rock']);
  expect(names('metal-black')).toEqual(['atmospheric black metal', 'black metal']);
});

test('a genre is not its family', () => {
  expect(hasStyle(['pop rock'], 'rock', SORTING)).toBe(true);
  expect(hasStyle(['pop rock'], 'genre:rock', SORTING)).toBe(false);
  expect(hasStyle(['pop rock'], 'genre:pop rock', SORTING)).toBe(true);
  expect(styleName('genre:rock', SORTING)).toBe('rock');
  expect(styleName('rock', SORTING)).toBe('Rock');
});

test('does not know what old addresses contain', () => {
  expect(isStyle('black metal', SORTING)).toBe(false);
  expect(isStyle('genre:unheard', SORTING)).toBe(false);
  expect(isStyle('genre:black metal', SORTING)).toBe(true);
  expect(isStyle('metal-black', SORTING)).toBe(true);
});

test('puts each genre in its families, and metal alone in its own place', () => {
  const shelves = genreShelves(bands, SORTING).map(({ name, bands, genres }) => [
    name,
    bands,
    genres.map((genre) => genre.name),
  ]);

  expect(shelves).toEqual([
    ['Metal, sans précision', 1, ['metal']],
    ['Black metal', 1, ['atmospheric black metal', 'black metal']],
    ['Folk, viking et pagan', 1, ['folk metal']],
    ['Rock', 3, ['rock', 'pop rock']],
    ['Jazz et blues', 2, ['jazz']],
    ['Pop', 2, ['pop rock']],
    ['Folk et country', 1, ['folk metal']],
  ]);
});

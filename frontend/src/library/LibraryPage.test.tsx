import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { SORTING } from '../genres/fixtures';
import { fakeApi, renderWithApi } from '../test-api';
import type { Item } from './api';
import { item } from './fixtures';
import { LibraryPage } from './LibraryPage';

const ITEMS = [
  item('track', 'Marée basse', { listenCount: 2 }),
  item('album', 'Grandes marées', {
    status: 'loved',
    tags: ['mer'],
    media: ['vinyl'],
    rating: 3.5,
  }),
  item('album', 'Été', { status: 'loved', genres: ['rock'] }),
  item('artist', 'Zoé', { genres: ['pop'] }),
  item('artist', 'Écume', { tags: ['mer'], listenCount: 1 }),
];

async function open(items: Item[] = ITEMS, at = '/') {
  const api = fakeApi();
  api.get.mockResolvedValue({ items, ...SORTING });
  renderWithApi(<LibraryPage />, api, at);
  await screen.findByRole('heading', { name: 'Bibliothèque' });
  if (items.length > 0) await screen.findByRole('search');
}

const names = () =>
  within(screen.getAllByRole('list').at(-1) as HTMLElement)
    .queryAllByRole('link')
    .map((link) => link.textContent);

test('lists bands, then albums, then tracks, by name', async () => {
  await open();

  expect(names()).toEqual(['Écume', 'Zoé', 'Été', 'Grandes marées', 'Marée basse']);
  expect(screen.getByText('Album · Adoré · 3,5 sur 5 · Possédé (Vinyle) · mer')).toBeVisible();
  // The default status depends on the listens.
  expect(screen.getByText('Groupe · Écouté · mer')).toBeVisible();
  expect(screen.getByText('Groupe · À découvrir')).toBeVisible();
});

test('combines filters', async () => {
  await open();
  await userEvent.selectOptions(screen.getByLabelText('Statut'), 'Adoré');
  expect(names()).toEqual(['Été', 'Grandes marées']);

  await userEvent.selectOptions(screen.getByLabelText('Tag'), 'mer');
  expect(names()).toEqual(['Grandes marées']);

  await userEvent.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
  expect(names()).toHaveLength(5);
});

test.each([
  ['Type', 'Groupes', ['Écume', 'Zoé']],
  ['Style', 'Pop (1)', ['Zoé']],
  ['Possession', 'Possédé', ['Grandes marées']],
  ['Possession', 'CD', []],
])('filters by %s: %s', async (label, option, expected) => {
  await open();
  await userEvent.selectOptions(screen.getByLabelText(label), option);

  expect(names()).toEqual(expected);
});

test('searches names and artists without accents nor case', async () => {
  await open();
  await userEvent.type(screen.getByLabelText('Rechercher'), 'MAREE phares');

  expect(names()).toEqual(['Grandes marées', 'Marée basse']);
});

test('tells that nothing matches and offers to clear', async () => {
  await open(ITEMS, '/?q=introuvable');
  expect(screen.getByRole('status')).toHaveTextContent('Aucun élément ne correspond.');

  await userEvent.click(screen.getByRole('button', { name: 'Effacer les filtres' }));

  expect(names()).toHaveLength(5);
});

test('shows a long list step by step', async () => {
  await open(Array.from({ length: 60 }, (_, index) => item('track', `Titre ${String(index)}`)));
  expect(names()).toHaveLength(50);

  await userEvent.click(screen.getByRole('button', { name: 'Afficher la suite' }));

  expect(names()).toHaveLength(60);
});

test('explains an empty library', async () => {
  await open([]);

  expect(await screen.findByText(/se remplit avec les écoutes/)).toBeInTheDocument();
});

const METAL = [
  item('artist', 'Enclume', { genres: ['metal', 'black metal'] }),
  item('artist', 'Forge', { genres: ['folk metal', 'atmospheric black metal'] }),
  item('album', 'Braises', { genres: ['folk metal', 'atmospheric black metal'] }),
  item('artist', 'Galet', { genres: ['rock'] }),
  item('artist', 'Houle', { genres: ['rock'] }),
  item('artist', 'Ressac', { genres: ['rock'] }),
];
const options = (label: string) =>
  within(screen.getByLabelText(label))
    .getAllByRole('option')
    .map((option) => option.textContent);

test('offers metal and its subfamilies first, with their bands', async () => {
  await open(METAL);

  expect(options('Style')).toEqual([
    'Tous',
    'Tout le metal (2)',
    'Black metal (2)',
    'Folk, viking et pagan (1)',
    'Rock (3)',
    'Folk et country (1)',
  ]);
  expect(screen.queryByLabelText('Genre')).not.toBeInTheDocument();
});

test('filters by family, then by genre', async () => {
  await open(METAL);
  await userEvent.selectOptions(screen.getByLabelText('Style'), 'Black metal (2)');
  expect(names()).toEqual(['Enclume', 'Forge', 'Braises']);
  expect(options('Genre')).toEqual(['Tous', 'atmospheric black metal (1)', 'black metal (1)']);

  await userEvent.selectOptions(screen.getByLabelText('Genre'), 'atmospheric black metal (1)');
  expect(names()).toEqual(['Forge', 'Braises']);

  // The genre belonged to the former family.
  await userEvent.selectOptions(screen.getByLabelText('Style'), 'Tout le metal (2)');
  expect(screen.getByLabelText('Genre')).toHaveValue('');
  expect(names()).toEqual(['Enclume', 'Forge', 'Braises']);
});

test('ignores the style of an old address', async () => {
  await open(METAL, '/?style=black+metal');

  expect(names()).toHaveLength(6);
  expect(screen.getByLabelText('Style')).toHaveValue('');
  expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).not.toBeInTheDocument();
});

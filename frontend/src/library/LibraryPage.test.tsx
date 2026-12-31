import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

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
  api.get.mockResolvedValue({ items });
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
  ['Style', 'rock', ['Été']],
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

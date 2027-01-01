import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { item } from '../library/fixtures';
import { fakeApi, renderWithApi } from '../test-api';
import { SORTING } from './fixtures';
import { GenresPage } from './GenresPage';

const ITEMS = [
  item('artist', 'Enclume', { genres: ['metal', 'black metal'] }),
  item('artist', 'Forge', { genres: ['folk metal', 'black metal'] }),
  item('artist', 'Galet', { genres: ['rock'] }),
  // The genres of an album are those of its band.
  item('album', 'Cailloux', { genres: ['rock'] }),
];

async function open({ changed = [] as string[], items = ITEMS } = {}) {
  const api = fakeApi();
  api.get.mockResolvedValue({ items, ...SORTING, changed });
  renderWithApi(<GenresPage />, api);
  if (items.length > 0) await screen.findByRole('search');
  else await screen.findByText(/apparaîtront ici/);
  return api;
}

const search = (words: string) =>
  userEvent.type(screen.getByLabelText('Rechercher un genre'), words);
const row = (genre: string) =>
  within(screen.getByText(genre, { selector: 'li strong' }).closest('li') as HTMLElement);
const edit = (genre: string) =>
  userEvent.click(screen.getByRole('button', { name: `Ranger « ${genre} »` }));
const save = () => userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

test('lists the genres by family, with their bands', async () => {
  await open();

  const shelves = screen.getAllByRole('group').map((shelf) => shelf.querySelector('summary'));
  expect(shelves.map((summary) => summary?.textContent)).toEqual([
    'Metal, sans précision1 genre · 1 groupe',
    'Black metal1 genre · 2 groupes',
    'Folk, viking et pagan1 genre · 1 groupe',
    'Folk et country1 genre · 1 groupe',
    'Rock1 genre · 1 groupe',
  ]);
});

test('finds a genre by a part of its name, with its families', async () => {
  await open();
  await search('FOL');

  expect(screen.getByRole('status')).toHaveTextContent('1 genre');
  // Metal is not repeated next to its subfamily.
  expect(row('folk metal').getByText('Folk, viking et pagan · Folk et country')).toBeVisible();

  await search('zzz');
  expect(screen.getByRole('status')).toHaveTextContent('Aucun genre trouvé.');
});

test('moves a genre, which is then told apart', async () => {
  const api = await open();
  const genres = { ...SORTING.genres, rock: ['rock', 'metal', 'metal-groove'] };
  api.put.mockResolvedValue({ ...SORTING, genres, changed: ['rock'] });
  await search('rock');
  await edit('rock');
  expect(screen.getByLabelText('Rock')).toBeChecked();
  await userEvent.click(screen.getByLabelText('Groove metal'));
  // A subfamily does not go without its family.
  expect(screen.getByLabelText('Metal')).toBeChecked();
  await save();

  expect(api.put).toHaveBeenCalledWith('/api/genres', {
    genre: 'rock',
    families: ['rock', 'metal-groove', 'metal'],
  });
  expect(screen.getByRole('status')).toHaveTextContent('« rock » : Groove metal · Rock');
  expect(row('rock').getByText('1 groupe · Modifié')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Enregistrer' })).not.toBeInTheDocument();
});

test('leaves the subfamilies with their family', async () => {
  await open();
  await search('folk');
  await edit('folk metal');
  await userEvent.click(screen.getByLabelText('Metal'));

  expect(screen.getByLabelText('Folk, viking et pagan')).not.toBeChecked();
  expect(screen.getByLabelText('Folk et country')).toBeChecked();
});

test('refuses a genre without any family', async () => {
  const api = await open();
  await search('rock');
  await edit('rock');
  await userEvent.click(screen.getByLabelText('Rock'));
  await save();

  expect(screen.getByRole('alert')).toHaveTextContent('Choisissez au moins une famille.');
  expect(api.put).not.toHaveBeenCalled();
});

test('gives back the original families of a moved genre only', async () => {
  const api = await open({ changed: ['rock'] });
  api.put.mockResolvedValue(SORTING);
  await search('k');
  await edit('black metal');
  expect(screen.queryByRole('button', { name: /Rétablir/ })).not.toBeInTheDocument();
  await edit('rock');
  await userEvent.click(screen.getByRole('button', { name: /Rétablir/ }));

  expect(api.put).toHaveBeenCalledWith('/api/genres', { genre: 'rock', families: null });
  expect(row('rock').getByText('1 groupe')).toBeVisible();
});

test('keeps the form open when the choice is not saved', async () => {
  const api = await open();
  api.put.mockRejectedValue(new ApiError('offline'));
  await search('rock');
  await edit('rock');
  await save();

  expect(await screen.findByRole('alert')).toHaveTextContent(new ApiError('offline').message);
  expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
});

test('explains an empty library', async () => {
  await open({ items: [] });

  expect(screen.queryByRole('search')).not.toBeInTheDocument();
});

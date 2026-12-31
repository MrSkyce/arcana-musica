import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import { AddPage } from './AddPage';

const BAND = {
  kind: 'artist',
  id: 'b',
  name: 'Les Phares',
  artists: [],
  country: 'FR',
};
const ALBUM = {
  kind: 'album',
  id: 'a',
  name: 'Marées',
  artists: [{ id: 'b', name: 'Les Phares' }],
  albumKind: 'album',
  released: '1991-02',
};

const Where = () => <p>Page {useLocation().pathname}</p>;

function open(at = '/') {
  const api = fakeApi();
  renderWithApi(
    <Routes>
      <Route path="/" element={<AddPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    api,
    at,
  );
  return api;
}

async function find(words: string) {
  await userEvent.type(screen.getByRole('searchbox'), `${words}{Enter}`);
}

test('adds a band and opens its page', async () => {
  const api = open();
  api.get.mockResolvedValue({ results: [BAND] });
  api.patch.mockResolvedValue({});

  await find('phares');
  expect(await screen.findByText('France')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Ajouter « Les Phares »' }));

  expect(await screen.findByText('Page /groupes/b')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('/api/search?kind=artist&q=phares');
  expect(api.patch).toHaveBeenCalledWith('/api/library/artist/b', {
    name: 'Les Phares',
    artists: [],
    added: true,
  });
});

test('creates an album that the sources do not know', async () => {
  const api = open();
  api.get.mockResolvedValue({ results: [] });
  api.post.mockResolvedValue({ id: 'local:1' });
  await userEvent.click(screen.getByLabelText('Un album'));
  expect(screen.queryByText(/n’est pas dans la liste/)).not.toBeInTheDocument();

  await find('démo');
  expect(await screen.findByRole('status')).toHaveTextContent('Aucun résultat');
  await userEvent.click(screen.getByText('L’album n’est pas dans la liste'));
  await userEvent.type(screen.getByLabelText('Artiste'), 'Anonyme');
  await userEvent.type(screen.getByLabelText('Titre de l’album'), 'Démo{Enter}');

  expect(await screen.findByText('Page /albums/local%3A1')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/library/albums', {
    artist: 'Anonyme',
    title: 'Démo',
  });
});

test('attaches an album typed by hand to a known one', async () => {
  const api = open('/?rattacher=local%3A1&q=Phares');
  api.get.mockResolvedValue({ results: [ALBUM] });
  api.post.mockRejectedValueOnce(new ApiError('offline')).mockResolvedValue({ id: 'a' });

  await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }));
  expect(await screen.findByText('Album studio · 1991')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Choisir « Marées »' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion');
  await userEvent.click(screen.getByRole('button', { name: 'Choisir « Marées »' }));

  expect(await screen.findByText('Page /albums/a')).toBeInTheDocument();
  expect(api.post).toHaveBeenLastCalledWith('/api/library/albums/local%3A1/attachment', {
    id: 'a',
    name: 'Marées',
    artists: ALBUM.artists,
  });
});

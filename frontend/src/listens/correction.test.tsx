import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import { albumCorrectionPath, correctionPath } from './api';
import { CorrectionPage } from './CorrectionPage';
import { CorrectionsPage } from './CorrectionsPage';
import { UnmatchedPage } from './UnmatchedPage';

const FOUND = {
  id: 'rec-1',
  title: 'Marée basse',
  artists: [{ id: 'band-1', name: 'Les Phares' }],
  album: 'Grandes marées',
};

test('lists the unmatched tracks with their number of listens', async () => {
  const api = fakeApi();
  api.get.mockResolvedValue({
    tracks: [{ artist: 'A & B', title: 'Démo', listenCount: 3, latest: 1 }],
  });
  renderWithApi(<UnmatchedPage />, api);

  expect(await screen.findByText('3 écoutes')).toBeInTheDocument();
  expect(screen.getByText(/1 morceau introuvable/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Corriger « Démo »' })).toHaveAttribute(
    'href',
    '/ecoutes/correction?artiste=A+%26+B&titre=D%C3%A9mo',
  );
});

test('says when everything was recognised', async () => {
  const api = fakeApi();
  api.get.mockResolvedValue({ tracks: [] });
  renderWithApi(<UnmatchedPage />, api);

  expect(await screen.findByText(/ont été reconnues/)).toBeInTheDocument();
});

test('searches with other words, then links the original listen to the choice', async () => {
  const api = fakeApi();
  api.get.mockResolvedValue({ tracks: [FOUND] });
  api.put.mockResolvedValue({});
  renderWithApi(<CorrectionPage />, api, correctionPath('Phares', 'Maree (bis)'));

  await userEvent.clear(screen.getByLabelText('Titre'));
  await userEvent.type(screen.getByLabelText('Titre'), 'Marée');
  await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }));
  await userEvent.click(await screen.findByRole('button', { name: /Choisir/ }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Toutes les écoutes de « Maree (bis) » sont rattachées à « Marée basse », de Les Phares.',
  );
  expect(api.get).toHaveBeenCalledWith('/api/tracks/suggestions?artist=Phares&title=Mar%C3%A9e');
  expect(api.put).toHaveBeenCalledWith('/api/corrections', {
    kind: 'track',
    artist: 'Phares',
    title: 'Maree (bis)',
    chosenId: 'rec-1',
  });
});

test('nothing found, or a failure, leaves the form open', async () => {
  const api = fakeApi();
  api.get.mockResolvedValueOnce({ tracks: [] }).mockRejectedValueOnce(new ApiError('source'));
  renderWithApi(<CorrectionPage />, api, correctionPath('A', 'B'));

  await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Aucun morceau trouvé');
  await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('La source musicale');
  expect(screen.getByRole('button', { name: 'Rechercher' })).toBeEnabled();
});

test('erases a track, and takes it back', async () => {
  const api = fakeApi();
  const track = (title: string) => ({ artist: 'A', title, listenCount: 2, latest: 1 });
  api.get.mockResolvedValue({ tracks: [track('Bruit'), track('Démo')] });
  api.put.mockResolvedValue({});
  api.delete.mockResolvedValue({});
  renderWithApi(<UnmatchedPage />, api);

  await userEvent.click(await screen.findByRole('button', { name: 'Effacer « Bruit »' }));

  expect(api.put).toHaveBeenCalledWith('/api/erasures', { artist: 'A', title: 'Bruit' });
  expect(await screen.findByRole('status')).toHaveTextContent(
    '« Bruit » est effacé, avec 2 écoutes.',
  );
  expect(screen.queryByRole('button', { name: 'Effacer « Bruit »' })).not.toBeInTheDocument();
  expect(screen.getByText(/1 morceau introuvable/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));

  expect(api.delete).toHaveBeenCalledWith('/api/corrections?kind=erased&artist=A&title=Bruit');
  expect(await screen.findByRole('button', { name: 'Effacer « Bruit »' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

test('a track that could not be erased stays', async () => {
  const api = fakeApi();
  api.get.mockResolvedValue({
    tracks: [{ artist: 'A', title: 'Bruit', listenCount: 1, latest: 1 }],
  });
  api.put.mockRejectedValue(new ApiError('offline'));
  renderWithApi(<UnmatchedPage />, api);

  await userEvent.click(await screen.findByRole('button', { name: 'Effacer « Bruit »' }));

  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Effacer « Bruit »' })).toBeEnabled();
});

test('lists the corrections, and cancels them', async () => {
  const api = fakeApi();
  api.get.mockResolvedValue({
    corrections: [
      {
        kind: 'track',
        artist: 'Phares',
        title: 'Maree (bis)',
        albumId: null,
        chosen: { id: 'rec-1', name: 'Marée basse', artists: FOUND.artists },
      },
      { kind: 'erased', artist: 'A', title: 'Bruit', albumId: null, chosen: null },
    ],
  });
  api.delete.mockResolvedValue({});
  renderWithApi(<CorrectionsPage />, api);

  expect(await screen.findByText('Remplacé par « Marée basse », de Les Phares')).toBeVisible();
  expect(screen.getByText('Effacé')).toBeVisible();

  await userEvent.click(
    screen.getByRole('button', { name: 'Annuler la correction de « Maree (bis) »' }),
  );
  expect(api.delete).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Confirmer ?' }));
  expect(api.delete).toHaveBeenLastCalledWith(
    '/api/corrections?kind=track&artist=Phares&title=Maree+%28bis%29',
  );
  expect(screen.queryByText('Maree (bis)')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Rétablir « Bruit »' }));
  expect(api.delete).toHaveBeenLastCalledWith('/api/corrections?kind=erased&artist=A&title=Bruit');
  expect(await screen.findByText(/Aucune correction/)).toBeInTheDocument();
});

test('chooses a band for every listen with this name', async () => {
  const api = fakeApi();
  const result = { kind: 'artist', id: 'band-1', name: 'Les Phares', artists: [] };
  api.get.mockResolvedValue({
    results: [{ ...result, country: 'FR', details: 'groupe de Brest' }],
  });
  api.put.mockResolvedValue({});
  renderWithApi(<CorrectionPage />, api, correctionPath('Phares FM', 'Marée'));
  // Nothing tells which album to replace.
  expect(screen.queryByRole('radio', { name: 'L’album' })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('radio', { name: 'Le groupe' }));
  expect(screen.getByText(/toutes les écoutes de « Phares FM »/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }));
  expect(api.get).toHaveBeenLastCalledWith('/api/search?kind=artist&q=Phares+FM');
  await userEvent.click(
    await screen.findByRole('button', {
      name: 'Choisir « Les Phares », France · groupe de Brest',
    }),
  );

  expect(api.put).toHaveBeenCalledWith('/api/corrections', {
    kind: 'artist',
    artist: 'Phares FM',
    chosenId: 'band-1',
  });
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Toutes les écoutes de « Phares FM » sont rattachées à Les Phares.',
  );
});

test('replaces an album, but not by itself', async () => {
  const api = fakeApi();
  const artists = [{ id: 'band-1', name: 'Les Phares' }];
  const album = (id: string, name: string) => ({ kind: 'album', id, name, artists });
  api.get.mockImplementation((path) =>
    Promise.resolve(
      path.startsWith('/api/search')
        ? { results: [album('old', 'Best of'), album('new', 'Grandes marées')] }
        : album('old', 'Best of'),
    ),
  );
  api.put.mockResolvedValue({});
  renderWithApi(<CorrectionPage />, api, albumCorrectionPath('old'));

  expect(await screen.findByLabelText('Titre de l’album, artiste')).toHaveValue(
    'Les Phares Best of',
  );
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }));
  const [choice, ...others] = await screen.findAllByRole('button', { name: /Choisir/ });
  expect(others).toEqual([]);
  if (choice) await userEvent.click(choice);

  expect(api.put).toHaveBeenCalledWith('/api/corrections', {
    kind: 'album',
    albumId: 'old',
    chosenId: 'new',
  });
  expect(await screen.findByRole('link', { name: 'Grandes marées' })).toHaveAttribute(
    'href',
    '/albums/new',
  );
});

test('cancels the correction of a band and of an album', async () => {
  const api = fakeApi();
  const artists = [{ id: 'band-1', name: 'Les Phares' }];
  api.get.mockResolvedValue({
    corrections: [
      {
        kind: 'artist',
        artist: 'Phares FM',
        title: null,
        albumId: null,
        chosen: { id: 'band-1', name: 'Les Phares', artists: [] },
      },
      {
        kind: 'album',
        artist: 'Les Phares',
        title: 'Best of',
        albumId: 'old',
        chosen: { id: 'new', name: 'Grandes marées', artists },
      },
    ],
  });
  api.delete.mockResolvedValue({});
  renderWithApi(<CorrectionsPage />, api);
  expect(await screen.findByText('Remplacé par « Les Phares »')).toBeVisible();
  expect(screen.getByText('Remplacé par « Grandes marées », de Les Phares')).toBeVisible();

  for (const [name, query] of [
    ['Phares FM', 'kind=artist&artist=Phares+FM'],
    ['Best of', 'kind=album&albumId=old'],
  ] as const) {
    await userEvent.click(
      screen.getByRole('button', { name: `Annuler la correction de « ${name} »` }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer ?' }));
    expect(api.delete).toHaveBeenLastCalledWith(`/api/corrections?${query}`);
  }
  expect(await screen.findByText(/Aucune correction/)).toBeInTheDocument();
});

test('searches the unmatched tracks by title or artist', async () => {
  const api = fakeApi();
  const track = (title: string, artist: string) => ({ artist, title, listenCount: 1, latest: 1 });
  api.get.mockResolvedValue({
    tracks: [track('Démo', 'Les Phares'), track('Bruit', 'Les Phares'), track('Démo', 'Ada')],
  });
  api.put.mockResolvedValue({});
  renderWithApi(<UnmatchedPage />, api);

  await userEvent.type(await screen.findByLabelText('Rechercher'), 'phar DEMO');

  expect(screen.getByText('1 résultat')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  // The whole list is still there once the search is over.
  await userEvent.click(screen.getByRole('button', { name: 'Effacer « Démo »' }));
  expect(await screen.findByText('Aucun morceau ne correspond.')).toBeInTheDocument();
  await userEvent.clear(screen.getByLabelText('Rechercher'));
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(screen.getByText(/2 morceaux introuvables/)).toBeInTheDocument();
});

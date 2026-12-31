import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import { correctionPath } from './api';
import { CorrectionPage } from './CorrectionPage';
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
  expect(api.get).toHaveBeenCalledWith(
    '/api/tracks/suggestions?artist=Phares&title=Mar%C3%A9e',
  );
  expect(api.put).toHaveBeenCalledWith('/api/corrections', {
    artist: 'Phares',
    title: 'Maree (bis)',
    recordingId: 'rec-1',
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

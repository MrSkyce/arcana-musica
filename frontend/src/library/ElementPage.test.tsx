import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import type { Item } from './api';
import { ElementPage } from './ElementPage';
import { item } from './fixtures';

const NAMED = {
  name: 'Marées',
  artists: [{ id: 'band-1', name: 'Les Phares' }],
};

function open(shown: Item) {
  const api = fakeApi();
  api.get.mockImplementation((path) => {
    if (path === '/api/tags') return Promise.resolve({ tags: ['mer', 'nuit'] });
    if (path.endsWith('/tracks')) return Promise.resolve({ tracks: [] });
    return Promise.resolve(shown);
  });
  // As the server does: the changed fields, with the others.
  api.patch.mockImplementation((_, body) => {
    const { rating, status, tags, media } = {
      ...shown,
      ...(body as Partial<Item>),
    };
    return Promise.resolve({ rating, status, tags, media });
  });
  const kind = shown.kind === 'track' ? 'track' : 'album';
  renderWithApi(
    <Routes>
      <Route path="/x/:id" element={<ElementPage kind={kind} />} />
    </Routes>,
    api,
    `/x/${shown.id}`,
  );
  return api;
}

test('rates, then erases the rating', async () => {
  const api = open(item('album', 'Marées'));
  const rating = await screen.findByLabelText('Note');
  expect(rating).toHaveDisplayValue('Non noté');

  await userEvent.selectOptions(rating, '3,5 sur 5');
  expect(api.patch).toHaveBeenLastCalledWith('/api/library/album/id-Mar%C3%A9es', {
    ...NAMED,
    rating: 3.5,
  });
  expect(rating).toHaveDisplayValue('3,5 sur 5');

  await userEvent.selectOptions(rating, 'Non noté');
  expect(api.patch).toHaveBeenLastCalledWith(expect.anything(), {
    ...NAMED,
    rating: null,
  });
});

test('takes the change back when it could not be saved', async () => {
  const api = open(item('album', 'Marées', { rating: 2 }));
  api.patch.mockRejectedValue(new ApiError('offline'));

  await userEvent.selectOptions(await screen.findByLabelText('Note'), '5 sur 5');

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Modification non enregistrée. Pas de connexion.',
  );
  expect(screen.getByLabelText('Note')).toHaveDisplayValue('2 sur 5');
});

test('the heart is the "loved" status, and leaves the rating as it is', async () => {
  const api = open(item('track', 'Marées', { rating: 2, listenCount: 1 }));
  const heart = await screen.findByRole('button', {
    name: 'Adorer « Marées »',
  });
  expect(heart).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByLabelText('Statut')).toHaveDisplayValue('Écouté (auto)');

  heart.focus();
  await userEvent.keyboard('{Enter}');
  expect(api.patch).toHaveBeenLastCalledWith(expect.anything(), {
    ...NAMED,
    status: 'loved',
  });
  expect(heart).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByLabelText('Statut')).toHaveDisplayValue('Adoré');
  expect(screen.getByLabelText('Note')).toHaveDisplayValue('2 sur 5');

  await userEvent.click(heart);
  expect(api.patch).toHaveBeenLastCalledWith(expect.anything(), {
    ...NAMED,
    status: null,
  });

  await userEvent.selectOptions(screen.getByLabelText('Statut'), 'Adoré');
  expect(heart).toHaveAttribute('aria-pressed', 'true');
});

test('adds a tag with the keyboard and removes another', async () => {
  const api = open(item('track', 'Marées', { tags: ['nuit'] }));
  await userEvent.type(await screen.findByLabelText('Nouveau tag'), 'mer{Enter}');

  expect(api.patch).toHaveBeenLastCalledWith(expect.anything(), {
    ...NAMED,
    tags: ['nuit', 'mer'],
  });
  expect(screen.getByLabelText('Nouveau tag')).toHaveValue('');
  expect(document.querySelectorAll('datalist option')).toHaveLength(2);

  await userEvent.click(screen.getByRole('button', { name: 'Retirer le tag « nuit »' }));
  expect(api.patch).toHaveBeenLastCalledWith(expect.anything(), {
    ...NAMED,
    tags: ['mer'],
  });
});

test('owns an album, then listens to it', async () => {
  const api = open(item('album', 'Marées'));
  api.post.mockResolvedValue({});
  const vinyl = await screen.findByLabelText('Vinyle');
  expect(screen.queryByRole('button', { name: /Je l’écoute/ })).not.toBeInTheDocument();

  await userEvent.click(vinyl);
  expect(api.patch).toHaveBeenLastCalledWith(expect.anything(), {
    ...NAMED,
    media: ['vinyl'],
  });
  await userEvent.click(screen.getByRole('button', { name: 'Je l’écoute' }));

  expect(await screen.findByText('Écoute ajoutée à l’historique.')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/library/albums/id-Mar%C3%A9es/listens', {
    medium: 'vinyl',
  });
});

test('asks which medium, and accepts a date', async () => {
  const api = open(item('album', 'Marées', { media: ['cd', 'vinyl'] }));
  api.post.mockRejectedValueOnce(new ApiError('invalid')).mockResolvedValue({});
  await userEvent.type(await screen.findByLabelText(/Date de l’écoute/), '2026-01-02T03:04');

  await userEvent.click(screen.getByRole('button', { name: 'Je l’écoute (CD)' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Écoute non enregistrée.');
  await userEvent.click(screen.getByRole('button', { name: 'Je l’écoute (Vinyle)' }));

  expect(api.post).toHaveBeenLastCalledWith(expect.anything(), {
    medium: 'vinyl',
    listenedAt: new Date('2026-01-02T03:04').getTime() / 1000,
  });
});

test('an album typed by hand can be attached, and has no list of tracks', async () => {
  const artists = [{ id: null, name: 'Anonyme' }];
  const api = open(item('album', 'Démo', { id: 'local:1', artists }));

  expect(await screen.findByRole('link', { name: /Rattacher/ })).toHaveAttribute(
    'href',
    '/bibliotheque/ajout?rattacher=local%3A1&q=Anonyme+D%C3%A9mo',
  );
  expect(screen.getByText('Anonyme')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Anonyme' })).not.toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(1);
});

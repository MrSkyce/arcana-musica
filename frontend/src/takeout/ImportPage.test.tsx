import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import { entry, video } from './fixtures';
import { ImportPage } from './ImportPage';

const batches = (api: ReturnType<typeof fakeApi>) =>
  api.post.mock.calls.filter(([path]) => path === '/api/imports/takeout');

async function open(content: unknown, api = fakeApi()) {
  renderWithApi(<ImportPage />, api);
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  await userEvent.upload(
    screen.getByLabelText('Choisir un fichier'),
    new File([text], 'watch-history.json', { type: 'application/json' }),
  );
  return api;
}

const many = (length: number) =>
  Array.from({ length }, (_, i) => entry(i * 4, `Titre ${String(i)}`, 'A - Topic'));

const MIXED = [
  entry(0, 'Passé', 'A - Topic'),
  entry(0.2, 'Écouté', 'A - Topic'),
  video(10, 'Vidéo confidentielle'),
  entry(20, 'Sans artiste', null),
];

test('shows a preview and saves nothing before confirmation', async () => {
  const api = await open(MIXED);

  expect(await screen.findByText('1 écoute')).toBeInTheDocument();
  expect(screen.getByText(/du 1 mars 2026 au 1 mars 2026/)).toBeInTheDocument();
  expect(screen.getByText(/1 entrée écartée/)).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(screen.getByLabelText('Choisir un fichier')).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});

test('only sends the selected listens', async () => {
  const api = fakeApi();
  api.post.mockResolvedValue({ added: 1, ignored: 0 });
  await open(MIXED, api);

  await userEvent.click(await screen.findByRole('button', { name: 'Importer' }));

  expect(await screen.findByText(/1 écoute ajoutée, 0 déjà présente\./)).toBeInTheDocument();
  expect(api.get).not.toHaveBeenCalled();
  expect(batches(api)).toHaveLength(1);
  // The search for the bands starts at once.
  expect(api.post).toHaveBeenLastCalledWith('/api/sync');
  const sent = JSON.stringify(api.post.mock.calls);
  expect(sent).toContain('Écouté');
  for (const hidden of ['confidentielle', 'Passé', 'Sans artiste', 'watch-history']) {
    expect(sent).not.toContain(hidden);
  }
});

test('includes skipped tracks on request', async () => {
  const api = fakeApi();
  api.post.mockResolvedValue({ added: 2, ignored: 0 });
  await open(MIXED, api);

  await userEvent.click(await screen.findByRole('checkbox', { name: /Inclure 1 morceau passé/ }));
  expect(screen.getByText('2 écoutes')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Importer' }));

  await screen.findByText(/Import terminé/);
  expect(JSON.stringify(api.post.mock.calls)).toContain('Passé');
});

test('resumes after a failure without sending the first batches again', async () => {
  const api = fakeApi();
  api.post
    .mockResolvedValueOnce({ added: 150, ignored: 50 })
    .mockRejectedValueOnce(new ApiError('offline'))
    .mockResolvedValueOnce({ added: 200, ignored: 0 })
    .mockResolvedValueOnce({ added: 50, ignored: 0 })
    // The search for the bands fails: the import is done all the same.
    .mockRejectedValueOnce(new ApiError('server'));
  await open(many(450), api);

  await userEvent.click(await screen.findByRole('button', { name: 'Importer' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion');
  expect(screen.getByText(/200 écoutes envoyées sur 450/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Reprendre' }));

  expect(await screen.findByText(/400 écoutes ajoutées, 50 déjà présentes/)).toBeInTheDocument();
  const sizes = batches(api).map(([, body]) => (body as { listens: [] }).listens.length);
  expect(sizes).toEqual([200, 200, 200, 50]);
});

test.each([
  ['<html></html>', /format HTML.*JSON/],
  ['[{"header"', /incomplet/],
  ['{}', /n’est pas un historique/],
  [[video(0, 'Vidéo')], /aucune écoute YouTube Music/],
])('explains why a file is refused (%#)', async (content, message) => {
  await open(content);

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.getByLabelText('Choisir un fichier')).toBeInTheDocument();
});

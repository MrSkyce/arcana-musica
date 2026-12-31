import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import type { Discovery, Release } from './api';
import { DiscoveryPage } from './DiscoveryPage';

const band = (name: string) => ({ id: name.toLowerCase(), name });
const release = (title: string, date: string, changes: Partial<Release> = {}): Release => ({
  id: title,
  title,
  date,
  kind: 'album',
  artists: [band('Phares')],
  ...changes,
});
const DISCOVERY: Discovery = {
  empty: false,
  updatedAt: 1_750_000_000,
  artists: [
    { ...band('Cargo'), because: [band('Phares'), band('Nocturne')] },
    { ...band('Brume'), because: [band('Phares')] },
  ],
  releases: [],
};

function open(changes: Partial<Discovery> = {}, at = '/') {
  const api = fakeApi();
  api.get.mockResolvedValue({ ...DISCOVERY, ...changes });
  api.put.mockResolvedValue({});
  api.patch.mockResolvedValue({});
  renderWithApi(<DiscoveryPage />, api, at);
  return api;
}

const names = () => screen.getAllByRole('listitem').map((row) => within(row).getByRole('link'));

beforeEach(() => {
  // Only the date: the tests wait with real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2025, 5, 15, 9) });
});
afterEach(() => {
  vi.useRealTimers();
});

test('tells why each band is proposed, in the order of the server', async () => {
  open();

  expect(await screen.findByText('Proche de Phares et Nocturne')).toBeInTheDocument();
  expect(screen.getByText('Proche de Phares')).toBeInTheDocument();
  expect(names().map((link) => link.textContent)).toEqual(['Cargo', 'Brume']);
  expect(names()[0]).toHaveAttribute('href', '/groupes/cargo');
  expect(screen.getByText(/^Dernière recherche : 15 juin 2025/)).toBeInTheDocument();
});

test.each([
  [4, 'Proche de A, B, C et D'],
  [5, 'Proche de A, B, C et 2 autres'],
])('shortens the reasons when there are %i of them', async (length, expected) => {
  open({ artists: [{ ...band('Cargo'), because: [...'ABCDE'].slice(0, length).map(band) }] });

  expect(await screen.findByText(expected)).toBeInTheDocument();
});

test('adds a band, which leaves the list', async () => {
  const api = open();

  await userEvent.click(await screen.findByRole('button', { name: 'Ajouter « Cargo »' }));

  expect(await screen.findByRole('link', { name: /« Cargo » est dans votre/ })).toHaveAttribute(
    'href',
    '/groupes/cargo',
  );
  expect(names().map((link) => link.textContent)).toEqual(['Brume']);
  expect(api.patch).toHaveBeenCalledWith('/api/library/artist/cargo', {
    name: 'Cargo',
    artists: [],
    added: true,
  });
});

test('dismisses a band, and takes it back', async () => {
  const api = open();

  await userEvent.click(await screen.findByRole('button', { name: 'Écarter « Cargo »' }));
  expect(await screen.findByText('« Cargo » ne sera plus proposé.')).toBeInTheDocument();
  expect(names().map((link) => link.textContent)).toEqual(['Brume']);

  await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(await screen.findByRole('link', { name: 'Cargo' })).toBeInTheDocument();
  expect(screen.queryByText(/ne sera plus proposé/)).not.toBeInTheDocument();
  expect(api.put.mock.calls).toEqual([
    ['/api/discovery/artists/cargo', { name: 'Cargo', dismissed: true }],
    ['/api/discovery/artists/cargo', { name: 'Cargo', dismissed: false }],
  ]);
});

test('keeps a band in the list when the change fails', async () => {
  const api = open();
  api.put.mockRejectedValue(new ApiError('offline'));

  await userEvent.click(await screen.findByRole('button', { name: 'Écarter « Cargo »' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(/^Pas de connexion/);
  expect(names().map((link) => link.textContent)).toEqual(['Cargo', 'Brume']);
});

test('separates what is announced from what is out', async () => {
  open({
    releases: [
      release('Ancien', '2025-04-02', { kind: 'ep' }),
      release('Aujourd’hui', '2025-06-15'),
      release('Lointain', '2026'),
      release('Demain', '2025-06-16'),
      release('Ce mois', '2025-06'),
    ],
  });

  await userEvent.click(await screen.findByRole('button', { name: 'Sorties' }));

  const [announced, out] = screen.getAllByRole('list');
  const titles = (list?: HTMLElement) =>
    [...(list?.querySelectorAll('strong') ?? [])].map((title) => title.textContent);
  expect(screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent)).toEqual([
    'À venir',
    'Sortis depuis moins de 90 jours',
  ]);
  expect(titles(announced)).toEqual(['Demain', 'Lointain']);
  expect(titles(out)).toEqual(['Aujourd’hui', 'Ce mois', 'Ancien']);
  expect(screen.getByText('Album studio · 16 juin 2025')).toBeInTheDocument();
  expect(screen.getByText('Album studio · 2026')).toBeInTheDocument();
  expect(screen.getByText('Album studio · juin 2025')).toBeInTheDocument();
  expect(screen.getByText('EP · 2 avril 2025')).toBeInTheDocument();
});

test('explains an empty library', async () => {
  open({ empty: true, updatedAt: null, artists: [] });

  expect(await screen.findByText(/viendront avec vos premières écoutes/)).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

test('explains empty lists', async () => {
  open({ updatedAt: null, artists: [] });

  expect(await screen.findByText('Aucun groupe à vous proposer pour l’instant.')).toBeVisible();
  expect(screen.getByText(/première recherche se fera dans l’heure/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Sorties' }));
  expect(screen.getByText(/^Aucune sortie depuis 90 jours/)).toBeVisible();
});

test('offers to try again', async () => {
  const api = fakeApi();
  api.get.mockRejectedValueOnce(new ApiError('offline'));
  api.get.mockResolvedValue(DISCOVERY);
  renderWithApi(<DiscoveryPage />, api);

  await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));

  expect(await screen.findByRole('link', { name: 'Cargo' })).toBeInTheDocument();
});

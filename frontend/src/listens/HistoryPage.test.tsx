import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import { BackLink } from '../ui/BackLink';
import type { Listen, ListenPage, SyncStatus } from './api';
import { HistoryPage } from './HistoryPage';

const NOON = Date.UTC(2026, 2, 1, 12) / 1000;
const DONE: SyncStatus = {
  running: false,
  succeededAt: NOON,
  error: null,
  historyComplete: true,
};

function listen(title: string, listenedAt = NOON, source = 'listenbrainz'): Listen {
  const album = 'Grandes marées';
  return {
    id: `${String(listenedAt)}#${title}`,
    listenedAt,
    artist: 'A',
    title,
    album,
    source,
    recognition: 'pending',
    artists: [],
    trackId: null,
    albumId: null,
    foundAlbumId: null,
    loved: false,
  };
}

function open({ pages, sync }: { pages: (ListenPage | Error)[]; sync: SyncStatus[] }) {
  const api = fakeApi();
  api.post.mockResolvedValue({});
  api.get.mockImplementation((path) => {
    const queue: unknown[] = path === '/api/sync' ? sync : pages;
    const answer = queue.length > 1 ? queue.shift() : queue[0];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  });
  renderWithApi(<HistoryPage />, api);
  return api;
}

afterEach(() => {
  vi.useRealTimers();
});

test('groups listens by day, with their source', async () => {
  const listens = [listen('Ce midi'), listen('La veille', NOON - 86_400, 'takeout')];
  open({ pages: [{ listens, next: null }], sync: [DONE] });

  expect(await screen.findByText('Ce midi')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'dimanche 1 mars 2026' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'samedi 28 février 2026' })).toBeInTheDocument();
  expect(screen.getByText('Grandes marées · ListenBrainz')).toBeInTheDocument();
  expect(screen.getByText('Grandes marées · Google Takeout')).toBeInTheDocument();
  expect(await screen.findByText(/Dernière synchronisation : 1 mars 2026/)).toBeInTheDocument();
});

test('links recognised listens to their artists, and any listen to its correction', async () => {
  const artists = [
    { id: 'band-1', name: 'Les Phares' },
    { id: 'person-1', name: 'Ada' },
  ];
  const listens: Listen[] = [
    { ...listen('Duo'), recognition: 'matched', artists },
    { ...listen('Démo & co', NOON - 60), recognition: 'unmatched' },
  ];
  open({ pages: [{ listens, next: null }], sync: [DONE] });

  expect(await screen.findByRole('link', { name: 'Ada' })).toHaveAttribute(
    'href',
    '/groupes/person-1',
  );
  expect(screen.getByRole('link', { name: 'Les Phares' })).toBeInTheDocument();
  expect(screen.getByText(/Non reconnue/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Corriger « Démo & co »' })).toHaveAttribute(
    'href',
    '/ecoutes/correction?artiste=A&titre=D%C3%A9mo+%26+co',
  );
});

test('one touch on a heart shows on every listen of the track', async () => {
  const again = { recognition: 'matched' as const, trackId: 'rec-1' };
  const listens: Listen[] = [
    { ...listen('Marée'), ...again },
    { ...listen('Marée', NOON - 60), ...again },
  ];
  const api = open({ pages: [{ listens, next: null }], sync: [DONE] });
  api.patch.mockResolvedValueOnce({}).mockRejectedValueOnce(new ApiError('offline'));
  const hearts = await screen.findAllByRole('button', {
    name: 'Adorer « Marée »',
  });
  const pressed = () => hearts.map((heart) => heart.getAttribute('aria-pressed'));

  await userEvent.click(hearts[0] as HTMLElement);
  expect(pressed()).toEqual(['true', 'true']);
  expect(api.patch).toHaveBeenCalledWith('/api/library/track/rec-1', {
    name: 'Marée',
    artists: [],
    status: 'loved',
  });

  await userEvent.click(hearts[1] as HTMLElement);
  expect(await screen.findByRole('alert')).toHaveTextContent('Modification non enregistrée.');
  expect(pressed()).toEqual(['true', 'true']);
});

test('deletes the listen of an album typed by mistake, after a confirmation', async () => {
  const typed = {
    source: 'vinyl',
    recognition: 'typed' as const,
    albumId: 'local:1',
  };
  const listens: Listen[] = [{ ...listen('Démo'), ...typed }, listen('Marée', NOON - 60)];
  const api = open({ pages: [{ listens, next: null }], sync: [DONE] });
  api.delete.mockResolvedValue({});

  expect(await screen.findByRole('link', { name: 'Démo' })).toHaveAttribute(
    'href',
    '/albums/local%3A1',
  );
  expect(screen.getByText(/écouté en vinyle/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Supprimer.*Marée/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Supprimer l’écoute de « Démo »' }));
  expect(api.delete).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Supprimer ?' }));

  expect(api.delete).toHaveBeenCalledWith(`/api/listens?id=${String(NOON)}%23D%C3%A9mo`);
  expect(screen.queryByText('Démo')).not.toBeInTheDocument();
  expect(screen.getByText('Marée')).toBeInTheDocument();
});

test('loads older listens after the ones shown', async () => {
  const api = open({
    pages: [
      { listens: [listen('Récent')], next: 'a#b' },
      { listens: [listen('Ancien', NOON - 60)], next: null },
    ],
    sync: [DONE],
  });

  await userEvent.click(await screen.findByRole('button', { name: /plus anciennes/ }));

  expect(await screen.findByText('Ancien')).toBeInTheDocument();
  expect(screen.getByText('Récent')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('/api/listens?before=a%23b');
  expect(screen.queryByRole('button', { name: /plus anciennes/ })).not.toBeInTheDocument();
});

test('explains what to do when there is no listen', async () => {
  open({
    pages: [{ listens: [], next: null }],
    sync: [{ ...DONE, succeededAt: null }],
  });

  expect(await screen.findByText(/Aucune écoute pour l’instant/)).toBeInTheDocument();
  expect(await screen.findByText(/Aucune synchronisation/)).toBeInTheDocument();
  expect(screen.getByText(/importez un historique depuis le menu/)).toBeInTheDocument();
});

test('a failed loading can be tried again', async () => {
  open({
    pages: [new ApiError('server'), { listens: [listen('Revenu')], next: null }],
    sync: [DONE],
  });

  await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));

  expect(await screen.findByText('Revenu')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('shows a failed synchronisation and the last successful one', async () => {
  open({
    pages: [{ listens: [], next: null }],
    sync: [{ ...DONE, error: 'unauthorized' }],
  });

  expect(await screen.findByRole('alert')).toHaveTextContent('refuse le jeton');
  expect(screen.getByText(/Dernière synchronisation : 1 mars 2026/)).toBeInTheDocument();
});

test('synchronising follows the job, then shows the new listens', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({
    advanceTimers: vi.advanceTimersByTime.bind(vi),
  });
  const api = open({
    pages: [
      { listens: [], next: null },
      { listens: [listen('Nouveau')], next: null },
    ],
    sync: [DONE, { ...DONE, running: true }, { ...DONE, succeededAt: NOON + 60 }],
  });

  await screen.findByText(/Dernière synchronisation/);
  await user.click(screen.getByRole('button', { name: 'Synchroniser' }));

  expect(api.post).toHaveBeenCalledWith('/api/sync');
  expect(screen.getByRole('button', { name: 'Synchroniser' })).toBeDisabled();
  expect(screen.getByText('Synchronisation en cours…')).toBeInTheDocument();

  await act(() => vi.advanceTimersByTimeAsync(7000));

  expect(await screen.findByText('Nouveau')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Synchroniser' })).toBeEnabled();
});

test('comes back to everything that was shown, then brings it up to date', async () => {
  const older = { listens: [listen('Ancien', NOON - 60)], next: null };
  const api = fakeApi();
  let newest = [listen('Récent')];
  let ready = Promise.resolve();
  let arrive: () => void = () => undefined;
  api.get.mockImplementation((path) => {
    if (path === '/api/sync') return Promise.resolve(DONE);
    return ready.then(() => (path.includes('before') ? older : { listens: newest, next: 'n1' }));
  });
  renderWithApi(
    <Routes>
      <Route
        path="/ecoutes"
        element={
          <>
            <Link to="/fiche">Ouvrir</Link>
            <HistoryPage />
          </>
        }
      />
      <Route path="/fiche" element={<BackLink section="/ecoutes" />} />
      <Route path="/" element={<Link to="/ecoutes">Entrer</Link>} />
    </Routes>,
    api,
  );
  await userEvent.click(screen.getByRole('link', { name: 'Entrer' }));
  await userEvent.click(await screen.findByRole('button', { name: /plus anciennes/ }));
  await screen.findByText('Ancien');

  await userEvent.click(screen.getByRole('link', { name: 'Ouvrir' }));
  newest = [listen('Tout récent', NOON + 60)];
  ready = new Promise((resolve) => {
    arrive = resolve;
  });
  await userEvent.click(screen.getByRole('link', { name: 'Retour aux écoutes' }));

  expect(screen.getByText('Ancien')).toBeInTheDocument();
  expect(screen.getByText('Récent')).toBeInTheDocument();
  arrive();
  expect(await screen.findByText('Tout récent')).toBeInTheDocument();
  expect(screen.queryByText('Récent')).not.toBeInTheDocument();
  expect(screen.getByText('Ancien')).toBeInTheDocument();
});

test('goes on loading when the end of the list comes into view', async () => {
  let report: (entries: { isIntersecting: boolean }[]) => void = () => undefined;
  class FakeObserver {
    constructor(callback: typeof report) {
      report = callback;
    }
    observe = () => undefined;
    disconnect = () => undefined;
  }
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  open({
    pages: [
      { listens: [listen('Récent')], next: 'n1' },
      { listens: [listen('Ancien', NOON - 60)], next: null },
    ],
    sync: [DONE],
  });
  await screen.findByRole('button', { name: /plus anciennes/ });

  act(() => {
    report([{ isIntersecting: false }, { isIntersecting: true }]);
  });

  expect(await screen.findByText('Ancien')).toBeInTheDocument();
  vi.unstubAllGlobals();
});

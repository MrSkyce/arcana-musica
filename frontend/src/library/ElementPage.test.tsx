import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import type { Track } from '../artists/api';
import type { Item, TrackItem } from './api';
import { ElementPage } from './ElementPage';
import { item, nothing } from './fixtures';

const NAMED = {
  name: 'Marées',
  artists: [{ id: 'band-1', name: 'Les Phares' }],
};

function open(shown: Item, tracks: Track[] | Error = []) {
  const api = fakeApi();
  api.get.mockImplementation((path) => {
    if (path === '/api/tags') return Promise.resolve({ tags: ['mer', 'nuit'] });
    if (path.endsWith('/tracks')) {
      return tracks instanceof Error ? Promise.reject(tracks) : Promise.resolve({ tracks });
    }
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

test('the tracks follow the status chosen for their album', async () => {
  const track = (title: string, more: Partial<Item> = {}): Track => ({
    mbid: title,
    title,
    disc: 1,
    position: title.length,
    milliseconds: null,
    personal: { ...nothing('track', title), ...more },
  });
  const api = open(item('album', 'Marées', { listenCount: 1 }), [
    track('Sel'),
    track('Écume', { status: 'loved' }),
    track('Lanterne', { status: 'to_discover' }),
    track('Ailleurs', { albumListened: true }),
  ]);
  const titles = ['Sel', 'Écume', 'Lanterne', 'Ailleurs'];
  for (const title of titles) {
    await userEvent.click(await screen.findByRole('button', { name: title }));
  }
  const shown = () =>
    screen
      .getAllByLabelText('Statut')
      .map((select) => (select as HTMLSelectElement).selectedOptions[0]?.textContent);
  const choose = (status: string) =>
    userEvent.selectOptions(screen.getAllByLabelText('Statut')[0] as HTMLElement, status);

  // One listen does not mean that every track was heard.
  const before = ['À découvrir (auto)', 'Adoré', 'À découvrir', 'Écouté (auto)'];
  expect(shown()).toEqual(['Écouté (auto)', ...before]);

  for (const status of ['Écouté', 'Adoré']) {
    await choose(status);
    expect(shown()).toEqual([status, 'Écouté (auto)', ...before.slice(1)]);
  }
  await choose('À découvrir');
  expect(shown()).toEqual(['À découvrir', ...before]);

  // A change that was refused is taken back on the tracks too.
  api.patch.mockRejectedValue(new ApiError('offline'));
  await choose('Écouté');
  await screen.findByRole('alert');
  expect(shown()).toEqual(['À découvrir', ...before]);
});

const SONG = item('track', 'Marée basse', {
  listenCount: 2,
  albums: [{ id: 'album-1', name: 'Grandes marées' }],
  lineup: {
    year: 1994,
    musicians: [
      { id: 'ada', name: 'Ada Corail', roles: ['lead vocals', 'guitar'], doubt: null },
      {
        id: 'bruno',
        name: 'Bruno Écume',
        roles: [],
        doubt: { begin: null, end: null, ended: true },
      },
    ],
  },
} as Partial<TrackItem>);
const onAlbum = (title: string, mbid: string, milliseconds: number | null): Track => ({
  mbid,
  title,
  disc: 1,
  position: 1,
  milliseconds,
  personal: nothing('track', mbid),
});

test('a track shows its album, and the members of the band at that time', async () => {
  open(SONG);

  expect(await screen.findByRole('link', { name: 'Grandes marées' })).toHaveAttribute(
    'href',
    '/albums/album-1',
  );
  const lineup = screen.getByRole('heading', { name: 'Membres du groupe en 1994' });
  const [ada, bruno] = within(lineup.nextElementSibling as HTMLElement).getAllByRole('listitem');
  expect(ada).toHaveTextContent('Ada Corailchant, guitare');
  expect(bruno).toHaveTextContent('Bruno Écumepériode inconnue');
  expect(screen.getByRole('link', { name: 'Ada Corail' })).toHaveAttribute('href', '/groupes/ada');
});

test.each([
  ['by identifier', [onAlbum('Autre nom', SONG.id, 245_000)]],
  ['by title', [onAlbum('Sel', 'other', 60_000), onAlbum('MARÉE BASSE', 'edition', 245_000)]],
])('a track tells its length, found %s', async (_, tracks) => {
  open(SONG, tracks);

  expect(await screen.findByText(/4 min 05/)).toBeVisible();
});

test.each([
  ['the source fails', new ApiError('offline')],
  ['the album does not hold it', [onAlbum('Sel', 'other', 60_000)]],
  ['the source does not know it', [onAlbum('Marée basse', SONG.id, null)]],
])('a track has no length when %s', async (_, tracks) => {
  const api = open(SONG, tracks);

  expect(await screen.findByRole('link', { name: 'Grandes marées' })).toBeVisible();
  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith('/api/albums/album-1/tracks');
  });
  expect(screen.queryByText(/ min /)).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('a track alone shows neither album nor musicians', async () => {
  const api = open(item('track', 'Sel', { albums: [], lineup: null } as Partial<TrackItem>));

  await screen.findByRole('heading', { name: 'Sel' });
  expect(screen.queryByText(/^Album/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^Membres du groupe/)).not.toBeInTheDocument();
  expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining('/tracks'));
});

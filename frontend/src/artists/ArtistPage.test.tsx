import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { expect, test } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import type { Album, Artist, Relation } from './api';
import { ArtistPage } from './ArtistPage';
import { nothing } from '../library/fixtures';

const BAND: Artist = {
  id: 'band-1',
  name: 'Les Phares',
  pending: false,
  solo: false,
  country: 'FR',
  genres: ['rock', 'trip hop'],
  summary: {
    text: 'Un groupe inventé.',
    url: 'https://fr.wikipedia.org/wiki/X',
    language: 'fr',
  },
  relations: [],
  albums: [],
  personal: nothing('artist', 'band-1'),
  average: null,
  listenCount: 1,
  heard: [{ kind: 'track', id: 't1', name: 'Marée basse', listenCount: 1, latest: 1_750_000_000 }],
};

function relation(name: string, more: Partial<Relation> = {}): Relation {
  return {
    kind: 'member',
    id: name,
    name,
    solo: true,
    outgoing: false,
    roles: [],
    periods: [],
    current: true,
    otherBands: [],
    otherNames: [],
    ...more,
  };
}

const album = (title: string, kind: Album['kind'], released: string | null): Album => ({
  mbid: `id-${title}`,
  title,
  kind,
  released,
  personal: nothing('album', `id-${title}`),
});

function render(api: ReturnType<typeof fakeApi>) {
  renderWithApi(
    <Routes>
      <Route path="/groupes/:id" element={<ArtistPage />} />
    </Routes>,
    api,
    '/groupes/band-1',
  );
  return api;
}

function open(artist: Partial<Artist>) {
  const api = fakeApi();
  api.get.mockImplementation((path) => {
    const id = path.split('/').at(-1) ?? '';
    return Promise.resolve({
      ...BAND,
      ...artist,
      ...(id !== 'band-1' && { name: `Page ${id}` }),
    });
  });
  return render(api);
}

test('shows who the band is', async () => {
  open({});

  expect(await screen.findByRole('heading', { name: 'Les Phares' })).toBeInTheDocument();
  expect(screen.getByText('France · rock · trip hop')).toBeInTheDocument();
  expect(screen.getByText(/Un groupe inventé/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Lire sur Wikipédia' })).toHaveAttribute(
    'href',
    'https://fr.wikipedia.org/wiki/X',
  );
  expect(screen.getByRole('link', { name: /YouTube Music/ })).toHaveAttribute(
    'href',
    'https://music.youtube.com/search?q=Les+Phares',
  );
  expect(screen.getByRole('heading', { name: '1 écoute' })).toBeInTheDocument();
});

test('tells when the summary is in English', async () => {
  open({
    summary: {
      text: 'A band.',
      url: 'https://en.wikipedia.org/wiki/X',
      language: 'en',
    },
  });

  expect(await screen.findByRole('link', { name: /en anglais/ })).toBeInTheDocument();
  expect(screen.getByText(/A band\./)).toHaveAttribute('lang', 'en');
});

test('leaves out what is unknown', async () => {
  open({ country: null, genres: [], summary: null });

  await screen.findByRole('heading', { name: 'Les Phares' });
  expect(screen.queryByText(/Wikipédia/)).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Membres' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Discographie' })).not.toBeInTheDocument();
  expect(document.body).not.toHaveTextContent(/null|undefined|inconnu/);
});

test('tells that the details are on their way', async () => {
  open({ pending: true, country: null, genres: [], summary: null });

  expect(await screen.findByRole('status')).toHaveTextContent('en cours de récupération');
  expect(screen.getByText('Marée basse')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Actualiser/ })).not.toBeInTheDocument();
});

test('separates current and former members, once each with all their periods', async () => {
  open({
    relations: [
      relation('Ada', {
        roles: ['lead vocals', 'theremin'],
        periods: [
          { begin: '1990-05', end: '1995', ended: true },
          { begin: '2001', end: null, ended: false },
        ],
        otherBands: [{ id: 'other-1', name: 'Autre groupe' }],
        otherNames: [{ id: 'stage-1', name: 'Nom de scène' }],
      }),
      relation('Bob', {
        current: false,
        periods: [{ begin: null, end: null, ended: true }],
      }),
    ],
  });

  expect(await screen.findByText('chant, theremin · 1990 – 1995, depuis 2001')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Actuels' })).toBeInTheDocument();
  // Neither a band nor a link.
  expect(screen.queryByRole('link', { name: 'Nom de scène' })).not.toBeInTheDocument();
  expect(screen.getByText(/^Autre nom :/)).toHaveTextContent('Autre nom : Nom de scène');
  expect(screen.getByRole('heading', { name: 'Anciens' })).toBeInTheDocument();
  expect(screen.getByText('période inconnue')).toBeInTheDocument();

  await userEvent.click(screen.getByText('Ada'));
  await userEvent.click(screen.getByRole('link', { name: 'Autre groupe' }));

  expect(await screen.findByRole('heading', { name: 'Page other-1' })).toBeInTheDocument();
});

test('shows the bands of a solo artist instead of members', async () => {
  open({
    solo: true,
    relations: [
      relation('Les Phares', { outgoing: true }),
      relation('Projet solo', { kind: 'alias', outgoing: true }),
    ],
  });

  expect(await screen.findByRole('heading', { name: 'Groupes' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Les Phares' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Projet solo' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Membres' })).not.toBeInTheDocument();
});

test('tells the real name of an artist, which leads nowhere', async () => {
  open({ solo: true, relations: [relation('Ada Corail', { kind: 'alias' })] });

  expect(await screen.findByText('Vrai nom : Ada Corail')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Ada Corail' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Projets liés' })).not.toBeInTheDocument();
});

test('links a band to its projects, whatever the side that tells it', async () => {
  open({
    relations: [
      relation('Les Phares en mer', { kind: 'alias', solo: false }),
      relation('Les Phares à deux', { kind: 'subgroup', solo: false }),
    ],
  });

  expect(await screen.findByRole('heading', { name: 'Projets liés' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Les Phares en mer' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Les Phares à deux' })).toBeInTheDocument();
  expect(screen.queryByText(/Vrai nom/)).not.toBeInTheDocument();
});

test('sorts the discography: studio albums first, newest first', async () => {
  open({
    albums: [
      album('En public', 'live', '2000'),
      album('Premier', 'album', '1991-03'),
      album('Sans date', 'album', null),
      album('Dernier', 'album', '2008'),
    ],
  });

  await screen.findByRole('heading', { name: 'Discographie' });
  const [studio, live] = screen.getAllByRole('group');
  if (!studio || !live) throw new Error('Missing sections');
  expect(studio).toHaveAttribute('open');
  expect(live).not.toHaveAttribute('open');
  expect(
    within(studio)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Dernier2008', 'Premier1991', 'Sans date']);
});

test('replaces a missing cover with the title', async () => {
  open({ albums: [album('Premier', 'album', '1991')] });
  await screen.findByText('Premier');
  const image = document.querySelector('img');
  if (!image) throw new Error('Missing cover');
  expect(image).toHaveAttribute('loading', 'lazy');

  fireEvent.error(image);

  expect(document.querySelector('img')).not.toBeInTheDocument();
  expect(screen.getAllByText('Premier')).toHaveLength(2);
});

test('loads the tracks of an album when it is opened, and again after a failure', async () => {
  const api = open({ albums: [album('Premier', 'album', '1991')] });
  await screen.findByText('Premier');
  api.get.mockRejectedValueOnce(new ApiError('source')).mockResolvedValueOnce({
    tracks: [
      {
        mbid: 't',
        title: 'Ouverture',
        disc: 1,
        position: 1,
        milliseconds: 125_400,
        personal: nothing('track', 't'),
      },
    ],
  });

  await userEvent.click(screen.getByRole('button', { name: /Premier/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('La source musicale ne répond pas');
  await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

  expect(await screen.findByText('Ouverture')).toBeInTheDocument();
  expect(screen.getByText('2:05')).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/api/albums/id-Premier/tracks');
});

test('shows the average, and counts it again after a rating', async () => {
  const api = open({
    albums: [album('Premier', 'album', '1991')],
    average: { rating: 4.2, count: 3 },
  });
  api.patch.mockResolvedValue({ rating: 5, status: null, tags: [], media: [] });
  expect(await screen.findByText('4,2 sur 5')).toBeInTheDocument();
  expect(screen.getByText(/3 notes/)).toBeInTheDocument();

  api.get.mockResolvedValueOnce({ tracks: [] });
  await userEvent.click(screen.getByRole('button', { name: /Premier/ }));
  await screen.findByText(/liste des morceaux est inconnue/);
  api.get.mockResolvedValueOnce({
    ...BAND,
    average: { rating: 4.4, count: 4 },
  });
  await userEvent.selectOptions(
    within(screen.getAllByRole('group')[0] as HTMLElement).getByLabelText('Note'),
    '5 sur 5',
  );

  expect(await screen.findByText('4,4 sur 5')).toBeInTheDocument();
  expect(api.patch).toHaveBeenCalledWith('/api/library/album/id-Premier', {
    name: 'Premier',
    artists: [{ id: 'band-1', name: 'Les Phares' }],
    rating: 5,
  });
});

test('asks for a refresh', async () => {
  const api = open({});
  api.post.mockResolvedValue({});

  await userEvent.click(await screen.findByRole('button', { name: /Actualiser/ }));

  expect(await screen.findByText(/Actualisation demandée/)).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/artists/band-1/refresh');
});

test('explains an unknown artist', async () => {
  const api = fakeApi();
  api.get.mockRejectedValue(new ApiError('not-found'));
  render(api);

  expect(await screen.findByRole('alert')).toHaveTextContent('introuvable');
  expect(screen.queryByText('Chargement…')).not.toBeInTheDocument();
});

test('lists each track once, then shows the others', async () => {
  const heard = Array.from({ length: 12 }, (_, index) => ({
    kind: index === 1 ? ('album' as const) : ('track' as const),
    id: `t${String(index)}`,
    name: `Titre ${String(index)}`,
    listenCount: index === 0 ? 5 : 1,
    latest: 1_750_000_000 - index * 86_400,
  }));
  open({ listenCount: 16, heard });

  const first = await screen.findByRole('link', { name: 'Titre 0' });
  expect(first).toHaveAttribute('href', '/morceaux/t0');
  expect(screen.getByText('5 écoutes, la dernière le 15 juin 2025')).toBeInTheDocument();
  expect(screen.getByText('Album entier · 1 écoute le 14 juin 2025')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Titre 1' })).toHaveAttribute('href', '/albums/t1');
  expect(screen.queryByText('Titre 10')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Afficher 2 morceaux restants' }));

  expect(screen.getByText('Titre 11')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /restant/ })).not.toBeInTheDocument();
});

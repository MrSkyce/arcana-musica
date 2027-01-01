import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { expect, test, vi } from 'vitest';

import { fakeApi, renderWithApi } from '../test-api';
import { BackLink } from './BackLink';
import { describeStep, follow, startTrail, type Step, useKept, useScreenName } from './trail';

const at = (path: string, key = path) => ({ path, key });
const names = ({ steps }: { steps: Step[] }) => steps.map(({ path }) => path);

test('follows the screens forwards and backwards', () => {
  const list = startTrail(at('/bibliotheque'));
  const band = follow(list, at('/groupes/1'), 'PUSH');
  const other = follow(band, at('/groupes/2'), 'PUSH');
  expect(names(other)).toEqual(['/bibliotheque', '/groupes/1', '/groupes/2']);

  const back = follow(other, at('/groupes/1'), 'POP');
  expect(back.at).toBe(1);
  expect(follow(back, at('/groupes/2'), 'POP').at).toBe(2);
  expect(names(follow(back, at('/decouverte'), 'PUSH'))).toEqual([
    '/bibliotheque',
    '/groupes/1',
    '/decouverte',
  ]);
});

test('keeps what a screen holds when its filters change, not when another one replaces it', () => {
  const list = startTrail(at('/bibliotheque'));
  list.steps[0]?.kept.set('limit', 100);

  const filtered = follow(list, at('/bibliotheque?q=mer', 'k2'), 'REPLACE');
  expect(filtered.steps[0]).toMatchObject({ id: list.steps[0]?.id, path: '/bibliotheque?q=mer' });
  expect(filtered.steps[0]?.kept.get('limit')).toBe(100);

  const replaced = follow(filtered, at('/albums/1'), 'REPLACE');
  expect(replaced.steps).toHaveLength(1);
  expect(replaced.steps[0]?.kept.size).toBe(0);
});

test('starts again from a screen that it does not know', () => {
  const trail = follow(startTrail(at('/ecoutes')), at('/groupes/1'), 'POP');

  expect(names(trail)).toEqual(['/groupes/1']);
});

test('forgets the oldest screens', () => {
  let trail = startTrail(at('/ecoutes'));
  for (let id = 1; id <= 50; id++) trail = follow(trail, at(`/groupes/${String(id)}`), 'PUSH');

  expect(trail.steps).toHaveLength(30);
  expect(trail.steps[trail.at]?.path).toBe('/groupes/50');
});

test('names each screen', () => {
  const describe = (path: string, name?: string) =>
    describeStep({ path, kept: new Map(name ? [['screen-name', name]] : []) });

  expect(describe('/bibliotheque?q=mer')).toBe('à la bibliothèque');
  expect(describe('/groupes/1', 'Les Phares')).toBe('à « Les Phares »');
  expect(describe('/groupes/1')).toBe('à la fiche précédente');
});

function List() {
  const [query, setQuery] = useSearchParams();
  const [opened, setOpened] = useKept('opened', 0);
  return (
    <>
      <h1>Liste {query.get('q')}</h1>
      <p>Ouverts : {opened}</p>
      <button
        onClick={() => {
          setQuery({ q: 'mer' }, { replace: true });
          setOpened(3);
        }}
      >
        Filtrer
      </button>
      <Link to="/groupes/1">Groupe 1</Link>
    </>
  );
}

function Band() {
  const { pathname } = useLocation();
  const id = pathname.split('/').at(-1) ?? '';
  useScreenName(`Groupe ${id}`);
  return (
    <>
      <BackLink section="/bibliotheque" />
      <h1>Fiche {id}</h1>
      <Link to="/groupes/2">Groupe 2</Link>
    </>
  );
}

function open(path: string) {
  renderWithApi(
    <Routes>
      <Route path="/bibliotheque" element={<List />} />
      <Route path="/groupes/:id" element={<Band />} />
    </Routes>,
    fakeApi(),
    path,
  );
}

test('goes back screen by screen, to the same list', async () => {
  open('/bibliotheque');
  await userEvent.click(screen.getByRole('button', { name: 'Filtrer' }));
  await userEvent.click(screen.getByRole('link', { name: 'Groupe 1' }));
  await userEvent.click(screen.getByRole('link', { name: 'Groupe 2' }));

  await userEvent.click(screen.getByRole('link', { name: 'Retour à « Groupe 1 »' }));
  expect(screen.getByRole('heading')).toHaveTextContent('Fiche 1');

  await userEvent.click(screen.getByRole('link', { name: 'Retour à la bibliothèque' }));
  expect(screen.getByRole('heading')).toHaveTextContent('Liste mer');
  expect(screen.getByText('Ouverts : 3')).toBeInTheDocument();
});

test('goes back to the same height, and opens a new screen at its top', async () => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  open('/bibliotheque');
  vi.stubGlobal('scrollY', 840);
  window.dispatchEvent(new Event('scroll'));

  await userEvent.click(screen.getByRole('link', { name: 'Groupe 1' }));
  expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
  await userEvent.click(screen.getByRole('link', { name: 'Retour à la bibliothèque' }));
  expect(scrollTo).toHaveBeenLastCalledWith(0, 840);
  vi.unstubAllGlobals();
});

test('a screen opened by its address goes back to its section', async () => {
  open('/groupes/1');

  await userEvent.click(screen.getByRole('link', { name: 'Retour à la bibliothèque' }));

  expect(screen.getByRole('heading')).toHaveTextContent('Liste');
});

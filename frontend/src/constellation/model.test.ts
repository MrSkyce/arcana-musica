import { expect, test } from 'vitest';

import type { Constellation } from './api';
import { band, GRAPH, link, WITH_SIDE } from './fixtures';
import { place } from './layout';
import { countStyles, filterStyles, neighbourhoods, select } from './model';
import { chooseNames } from './names';

const ids = ({ nodes }: Constellation) => nodes.map(({ id }) => id);
const pairs = ({ links }: Constellation) =>
  links.map(({ source, target }) => `${source}-${target}`);

test('keeps the bands of a style, and the links between them', () => {
  const shown = filterStyles(GRAPH, ['rock']);

  expect(ids(shown)).toEqual(['phares', 'néons']);
  expect(pairs(shown)).toEqual(['phares-néons']);
});

test('adds up several styles', () => {
  expect(ids(filterStyles(GRAPH, ['jazz', 'pop']))).toEqual(['phares', 'corail']);
  expect(filterStyles(GRAPH, [])).toBe(GRAPH);
});

test('side projects follow the bands that remain', () => {
  expect(ids(filterStyles(WITH_SIDE, ['rock']))).toEqual(['phares', 'néons', 'fanfare']);
});

test('counts the bands of each style, by name', () => {
  expect(countStyles(GRAPH)).toEqual([
    ['jazz', 1],
    ['pop', 1],
    ['rock', 2],
  ]);
});

test('a link is seen from both sides', () => {
  const around = neighbourhoods(GRAPH);

  expect([...around.keys()]).toEqual(['corail', 'néons', 'phares', 'quai']);
  expect(around.get('phares')?.map(({ band }) => band.id)).toEqual(['corail', 'néons']);
  expect(around.get('phares')?.[1]?.musicians[0]).toMatchObject({
    here: { roles: ['guitar'] },
    there: { roles: ['bass'] },
  });
  expect(around.get('néons')?.[0]?.musicians[0]).toMatchObject({
    here: { roles: ['bass'] },
    there: { roles: ['guitar'] },
  });
});

test('nothing is selected when a filter hides it', () => {
  const shown = filterStyles(GRAPH, ['rock']);
  const around = neighbourhoods(shown);

  expect(select(shown, around, 'phares~néons')?.kind).toBe('link');
  expect(select(shown, around, 'phares')?.kind).toBe('band');
  expect(select(shown, around, 'corail')).toBeUndefined();
  expect(select(shown, around, 'corail~phares')).toBeUndefined();
});

test('places every band, always at the same place and apart from the others', () => {
  const graph = {
    ...WITH_SIDE,
    nodes: [...WITH_SIDE.nodes, band('pont', { side: true }), band('pont2', { side: true })],
    links: [
      ...WITH_SIDE.links,
      ...['pont', 'pont2'].flatMap((id) => [link('phares', id), link('quai', id)]),
    ],
  };
  const points = place(graph);

  expect([...points.keys()].sort()).toEqual(ids(graph).sort());
  expect(place(graph)).toEqual(points);
  const all = [...points.values()];
  for (const [index, a] of all.entries()) {
    for (const b of all.slice(index + 1)) {
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(10);
    }
  }
});

test('bands without link surround the others', () => {
  const alone = Array.from({ length: 40 }, (_, index) => band(`seul${String(index)}`));
  const points = place({ ...GRAPH, nodes: [...GRAPH.nodes, ...alone] });
  const far = (id: string) => Math.hypot(points.get(id)?.x ?? 0, points.get(id)?.y ?? 0);

  const furthest = Math.max(...['phares', 'néons', 'corail'].map(far));
  expect(Math.min(...alone.map(({ id }) => far(id)))).toBeGreaterThan(furthest);
});

test('names the most important bands first, and more of them when zoomed in', () => {
  const label = (id: string, weight: number, x: number) => ({
    id,
    name: 'Les Phares Imaginaires',
    weight,
    at: { x, y: 0 },
    size: 10,
  });
  const labels = [label('a', 1, 0), label('b', 3, 60), label('c', 2, 400)];

  expect([...chooseNames(labels, 1)]).toEqual(['b', 'c']);
  expect(chooseNames(labels, 3).size).toBe(3);

  // From afar, the bands without any link are not named, unless there is nothing else.
  const alone = label('d', 0, 2000);
  expect(chooseNames([...labels, alone], 0.5).has('d')).toBe(false);
  expect(chooseNames([...labels, alone], 1).has('d')).toBe(true);
  expect(chooseNames([alone], 0.5).has('d')).toBe(true);
});

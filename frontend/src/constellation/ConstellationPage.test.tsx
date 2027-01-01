import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Core, CytoscapeOptions } from 'cytoscape';
import { beforeEach, expect, test, vi } from 'vitest';

import { SORTING } from '../genres/fixtures';
import { choose, fakeApi, filter, renderWithApi } from '../test-api';
import type { Constellation } from './api';
import { ConstellationPage } from './ConstellationPage';
import { GRAPH, WITH_SIDE } from './fixtures';

let drawn: Core;
let drawings = 0;

// The real library, without a canvas: the test environment has none.
vi.mock('cytoscape', async (original) => {
  const { default: cytoscape } = await original<{ default: (options: CytoscapeOptions) => Core }>();
  return {
    default: (options: CytoscapeOptions) => {
      drawn = cytoscape({
        ...options,
        container: undefined,
        headless: true,
        styleEnabled: true,
      });
      drawings += 1;
      return drawn;
    },
  };
});

const api = fakeApi();

beforeEach(() => {
  api.get.mockReset();
  api.get.mockImplementation((path) =>
    Promise.resolve(path === '/api/genres' ? SORTING : path.includes('side=1') ? WITH_SIDE : GRAPH),
  );
});

async function open(at = '/') {
  await drawing(() => {
    renderWithApi(<ConstellationPage />, api, at);
  });
}

/** The graph is drawn just after the page shows: until then, `drawn` is the previous one. */
async function drawing(action: () => unknown) {
  const before = drawings;
  await action();
  await waitFor(() => {
    expect(drawings).toBeGreaterThan(before);
  });
}

const tap = (id: string) => {
  act(() => {
    drawn.getElementById(id).emit('tap');
  });
};
const shown = () => drawn.nodes().map((node) => node.id());

test('starts with the bands of the library only', async () => {
  await open();

  expect(api.get).toHaveBeenCalledWith('/api/constellation');
  expect(shown()).toEqual(['phares', 'néons', 'corail', 'quai']);
  expect(screen.getByRole('status')).toHaveTextContent(
    '4 groupes, 2 liens. 1 groupe est sans lien connu.',
  );
  // Two musicians in common weigh more than one.
  const width = (id: string) => drawn.getElementById(id).data('width') as number;
  expect(width('phares~néons')).toBeGreaterThan(width('corail~phares'));
});

test('a link tells the musicians in common, with their part in each band', async () => {
  await open();
  tap('phares~néons');

  const panel = within(screen.getByRole('region', { name: 'Phares et Néons' }));
  expect(panel.getByText('Phares : guitare · depuis 1990')).toBeVisible();
  expect(panel.getByText('Néons : basse · depuis 2001')).toBeVisible();
  expect(panel.getByText('Néons : membre')).toBeVisible();

  tap('corail~phares');
  expect(screen.getByText('Corail : carrière solo')).toBeVisible();
});

test('a band shows its direct links and leads to its page', async () => {
  await open();
  tap('néons');

  const panel = within(screen.getByRole('region', { name: 'Néons' }));
  expect(panel.getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute(
    'href',
    '/groupes/n%C3%A9ons',
  );
  expect(panel.getByText('Ada, Bruno')).toBeVisible();
  const faded = drawn.nodes('.faded').map((node) => node.id());
  expect(faded).toEqual(['corail', 'quai']);

  act(() => {
    drawn.emit('tap');
  });
  expect(screen.queryByRole('region')).not.toBeInTheDocument();
  expect(drawn.elements('.faded')).toHaveLength(0);
});

test('side projects come on demand, with another look', async () => {
  await open();
  await drawing(() => userEvent.click(screen.getByLabelText(/Projets parallèles/)));
  await screen.findByText(/^6 groupes, 4 liens\./);

  expect(drawn.nodes('.side').map((node) => node.id())).toEqual(['fanfare', 'orphéon']);
  tap('fanfare');
  expect(screen.getByText('Ce groupe n’est pas dans votre bibliothèque.')).toBeVisible();

  await drawing(() => userEvent.click(screen.getByLabelText(/Projets parallèles/)));
  await screen.findByText(/^4 groupes, 2 liens\./);
  expect(drawn.nodes('.side')).toHaveLength(0);
});

test('keeps the chosen styles only', async () => {
  await open();
  await drawing(() => choose('Ajouter un style', 'Jazz et blues (1)'));
  expect(shown()).toEqual(['corail']);

  await drawing(() => choose('Ajouter un style', 'Pop (1)'));
  expect(shown()).toEqual(['phares', 'corail']);

  for (const name of ['Retirer le style « Jazz et blues »', 'Retirer le style « Pop »']) {
    await drawing(() => userEvent.click(screen.getByRole('button', { name })));
  }
  expect(shown()).toHaveLength(4);
});

test('all the styles come back at once', async () => {
  await open('/?style=rock&style=pop');
  await userEvent.click(filter('Ajouter un style'));
  expect(screen.getByRole('button', { name: /^Rock/ })).toHaveAttribute('aria-current', 'true');
  await drawing(() => userEvent.click(screen.getByRole('button', { name: 'Tous les styles' })));

  expect(shown()).toHaveLength(4);
});

test('a genre takes the place of its family', async () => {
  await open();
  await drawing(() => choose('Ajouter un style', 'Rock (2)'));
  expect(shown()).toEqual(['phares', 'néons']);
  await drawing(() => userEvent.click(screen.getByLabelText(/Projets parallèles/)));
  expect(shown()).toEqual(['phares', 'néons', 'fanfare']);

  await choose('Genre (Rock)', 'rock (2)');

  const chosen = within(screen.getByRole('list', { name: 'Styles affichés' }));
  expect(chosen.getAllByRole('button').map((button) => button.textContent)).toEqual(['rock ×']);
  expect(screen.queryByRole('button', { name: /^Genre/ })).not.toBeInTheDocument();
});

test('ignores the styles of an old address', async () => {
  await open('/?style=black+metal');

  expect(shown()).toHaveLength(4);
  expect(screen.queryByRole('list', { name: 'Styles affichés' })).not.toBeInTheDocument();
});

test('the list holds the same links', async () => {
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Liste' }));

  const bands = screen.getAllByRole('heading', { level: 2 });
  expect(bands.map((band) => band.textContent)).toEqual(['Corail', 'Néons', 'Phares']);
  const phares = within(bands[2]?.closest('li') as HTMLElement);
  expect(phares.getAllByRole('link').map((link) => link.textContent)).toEqual([
    'Phares',
    'Corail',
    'Néons',
  ]);
  expect(phares.getByText('Ada, Bruno')).toBeVisible();
  expect(screen.getByText('1 groupe sans lien connu')).toBeVisible();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

test('finds the same view from the address', async () => {
  await open('/?projets=1&style=rock&choix=phares');

  expect(shown()).toEqual(['phares', 'néons', 'fanfare']);
  expect(screen.getByRole('region', { name: 'Phares' })).toBeVisible();
});

test('tells that links may be missing', async () => {
  api.get.mockResolvedValue({ ...GRAPH, ...SORTING, pending: 3 } satisfies Constellation);
  await open();

  expect(screen.getByText(/3 groupes restent à lire/)).toBeVisible();
});

test('explains an empty library', async () => {
  api.get.mockResolvedValue({
    nodes: [],
    links: [],
    pending: 0,
    ...SORTING,
  } satisfies Constellation);
  renderWithApi(<ConstellationPage />, api);

  expect(await screen.findByText(/se remplit avec les groupes/)).toBeVisible();
});

import type { Page } from '@playwright/test';

import { type App, expect, listen, PHARES, test } from './app';
import { slowDownToPhone } from './phone';
import { covers } from './scenarios';

const NOCTURNE = 'Nocturne Plastique';

/** What Cytoscape keeps on its element. There is no other way to know where a band is. */
interface Canvas extends HTMLElement {
  _cyreg?: { cy: { nodes: () => Shape[]; edges: () => Shape[] } };
}
interface Shape {
  data: (name: string) => string;
  hasClass: (name: string) => boolean;
  renderedPosition: () => { x: number; y: number };
  renderedMidpoint: () => { x: number; y: number };
  source: () => Shape;
  target: () => Shape;
}

/** Touches a band, or the middle of the link between two bands. */
async function touch(page: Page, ...names: string[]) {
  const canvas = page.locator('.graph-canvas');
  await canvas.scrollIntoViewIfNeeded();
  const position = await canvas.evaluate((element: Canvas, [first, second]) => {
    const cy = element._cyreg?.cy;
    if (!cy) throw new Error('No graph');
    // Long names are shortened.
    const is = (shape: Shape, name = '') => name.startsWith(shape.data('name').replace('…', ''));
    const places = cy.nodes().filter((node) => is(node, first) || (second && is(node, second)));
    const points = places.map((node) => node.renderedPosition());
    return {
      x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
      y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
    };
  }, names);
  await canvas.tap({ position });
}

async function open(app: App, page: Page) {
  await app.goTo('Constellation');
  await expect(page.locator('.graph-canvas canvas').first()).toBeVisible();
}

test.beforeEach(async ({ app }) => {
  await app.heard(
    listen('Marée basse', 10),
    listen('Néon un', 20, NOCTURNE),
    listen('Récif', 30, 'Ada Corail'),
    listen('Amarre', 40, 'Les Inconnus du Quai'),
  );
  await app.runJob();
  await app.signIn();
});

test(
  'shows how the bands are linked, and by whom',
  covers({
    constellation: [
      'Musicien commun',
      'Artiste solo',
      'État initial',
      "Sélection d'un lien",
      "Sélection d'un groupe",
      'Nom de scène',
    ],
  }),
  async ({ app, page }) => {
    await open(app, page);
    // Ada belongs to both bands and has a solo career.
    await expect(page.getByText('4 groupes, 3 liens.')).toBeVisible();
    await app.checkScreen();

    await touch(page, PHARES, NOCTURNE);
    const link = page.getByRole('region', { name: / et / });
    await expect(link.getByText('Ada Corail').first()).toBeInViewport();
    // Her stage name is not used in these bands.
    await expect(link.getByText('La Vigie')).toHaveCount(0);
    await expect(link.getByText(`${PHARES} : chant · depuis 1990`)).toBeVisible();
    await expect(link.getByText(`${NOCTURNE} : claviers · depuis 2001`)).toBeVisible();
    await app.checkScreen();

    await touch(page, PHARES);
    const band = page.getByRole('region', { name: PHARES });
    await expect(band.getByRole('link', { name: NOCTURNE })).toBeVisible();
    await expect(band.getByRole('link', { name: 'Ada Corail' })).toBeVisible();
    await app.checkScreen();
    await band.getByRole('link', { name: 'Ouvrir la fiche' }).tap();
    await expect(page.getByRole('heading', { name: PHARES, level: 1 })).toBeVisible();

    // Going back finds the same selection.
    await page.goBack();
    await expect(band).toBeVisible();
  },
);

test(
  'adds the side projects on demand',
  covers({ constellation: ['Affichage des projets parallèles'] }),
  async ({ app, page }) => {
    await open(app, page);

    await page.getByLabel(/Projets parallèles/).tap();
    await expect(page.getByText('5 groupes, 4 liens.')).toBeVisible();
    await touch(page, 'Fanfare du Môle');
    await expect(page.getByText('Ce groupe n’est pas dans votre bibliothèque.')).toBeVisible();
    await app.checkScreen();

    // Its page opens even if it was never read.
    await page.getByRole('link', { name: 'Ouvrir la fiche' }).tap();
    await expect(page.getByRole('heading', { name: 'Fanfare du Môle' })).toBeVisible();
  },
);

test(
  'keeps the bands of a style',
  covers({
    constellation: [
      'Filtre actif',
      'Filtre et projets parallèles',
      'Plusieurs familles',
      "Genre précis d'une famille",
    ],
  }),
  async ({ app, page }) => {
    await open(app, page);

    await page.getByLabel('Ajouter un style').selectOption('Rock (1)');
    await expect(page.getByText('1 groupe, 0 lien.')).toBeVisible();
    await page.getByLabel('Ajouter un style').selectOption('Électronique (2)');
    await expect(page.getByText('2 groupes, 1 lien.')).toBeVisible();
    // "trip hop" makes the first band electronic too.
    await page.getByLabel('Genre (Électronique)').selectOption('electronic (1)');
    await expect(page.getByText('2 groupes, 1 lien.')).toBeVisible();
    await app.checkScreen();

    // The band of Bruno follows the only band that it is linked to.
    await page.getByLabel(/Projets parallèles/).tap();
    await expect(page.getByText('3 groupes, 2 liens.')).toBeVisible();
    await page.getByRole('button', { name: 'Retirer le style « Rock »' }).tap();
    await expect(page.getByText('1 groupe, 0 lien.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Styles affichés' })).toHaveText(/^electronic/);
  },
);

test(
  'shows every band of a style, even without any link',
  covers({ constellation: ['Filtre et groupes sans lien'] }),
  async ({ app, page }) => {
    // Most bands of a real library have no link, and are far from the others on the whole map.
    const part = { solo: false, roles: ['guitar'], periods: [] };
    const nodes = Array.from({ length: 500 }, (_, index) => ({
      id: `band-${String(index)}`,
      name: `Groupe inventé ${String(index)}`,
      genres: [0, 1, 300, 499].includes(index) ? ['electronic'] : ['rock'],
      side: false,
    }));
    const links = Array.from({ length: 120 }, (_, index) => ({
      source: `band-${String(index)}`,
      target: `band-${String(index + 1)}`,
      subgroup: false,
      musicians: [{ name: 'Musicien', source: part, target: part }],
    }));
    await page.route('**/api/constellation', (route) =>
      route.fulfill({ json: { nodes, links, pending: 0 } }),
    );
    await open(app, page);
    await expect(page.getByText('379 groupes sont sans lien connu.')).toBeVisible();

    await page.getByLabel('Ajouter un style').selectOption('Électronique (4)');

    await expect(
      page.getByText('4 groupes, 1 lien. 2 groupes sont sans lien connu.'),
    ).toBeVisible();
    const seen = () =>
      page.locator('.graph-canvas').evaluate(
        (element: Canvas) =>
          (element._cyreg?.cy.nodes() ?? [])
            .filter((node) => node.hasClass('named'))
            .map((node) => node.renderedPosition())
            .filter(
              ({ x, y }) => x > 0 && y > 0 && x < element.clientWidth && y < element.clientHeight,
            ).length,
      );
    await expect.poll(seen).toBe(4);
    await app.checkScreen();
  },
);

test(
  'gives the same links as a list',
  covers({ constellation: ['Vue en liste'] }),
  async ({ app, page }) => {
    await open(app, page);

    await page.getByRole('button', { name: 'Liste' }).tap();

    const row = page.locator('.constellation-list > li', {
      has: page.getByRole('heading', { name: NOCTURNE }),
    });
    await expect(row.getByRole('link')).toHaveText([NOCTURNE, 'Ada Corail', PHARES]);
    await app.checkScreen();
    await page.getByText('1 groupe sans lien connu').tap();
    await expect(page.getByRole('link', { name: 'Les Inconnus du Quai' })).toBeVisible();
    await app.checkScreen();
  },
);

test(
  'opens 300 bands and 1,000 links in less than three seconds on a slow phone',
  covers({ constellation: ['Bibliothèque de 300 groupes', 'Plusieurs musiciens communs'] }),
  async ({ app, page, context }) => {
    const part = { solo: false, roles: ['guitar'], periods: [] };
    const id = (index: number) => `band-${String(index % 300)}`;
    const nodes = Array.from({ length: 300 }, (_, index) => ({
      id: id(index),
      name: `Groupe inventé ${String(index)}`,
      genres: ['rock'],
      side: false,
    }));
    const links = [1, 7, 31, 90].flatMap((step) =>
      nodes.map((node, index) => ({
        source: node.id,
        target: id(index + step),
        subgroup: false,
        musicians: Array.from({ length: 1 + (index % 3) }, (_, rank) => ({
          name: `Musicien ${String(rank)}`,
          source: part,
          target: part,
        })),
      })),
    );
    await page.route('**/api/constellation', (route) =>
      route.fulfill({ json: { nodes, links: links.slice(0, 1000), pending: 0 } }),
    );
    const session = await context.newCDPSession(page);
    const conditions = await slowDownToPhone(page, session);

    const start = Date.now();
    await open(app, page);
    const elapsed = Date.now() - start;
    await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    test
      .info()
      .annotations.push({ type: 'speed', description: `${String(elapsed)} ms, ${conditions}` });
    expect(elapsed, conditions).toBeLessThan(3000);
    await expect(page.getByText('300 groupes, 1 000 liens.')).toBeVisible();
    const look = () =>
      page.locator('.graph-canvas').evaluate((element: Canvas) => {
        const nodes = element._cyreg?.cy.nodes() ?? [];
        const [first, second] = [nodes[0]?.renderedPosition(), nodes[1]?.renderedPosition()];
        if (!first || !second) throw new Error('No graph');
        return { x: first.x, gap: Math.hypot(first.x - second.x, first.y - second.y) };
      });
    const widths = await page
      .locator('.graph-canvas')
      .evaluate((element: Canvas) =>
        (element._cyreg?.cy.edges() ?? []).slice(0, 3).map((edge) => Number(edge.data('width'))),
      );
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(new Set(widths).size).toBe(3);

    // Moves with one finger, zooms with two.
    const box = await page.locator('.graph-canvas').boundingBox();
    if (!box) throw new Error('No graph');
    const [x, y] = [box.x + box.width / 2, box.y + 120];
    const touchTo = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      });
    const before = await look();
    await touchTo('touchStart', [[x, y]]);
    for (const step of [10, 30, 60]) await touchTo('touchMove', [[x + step, y]]);
    await touchTo('touchEnd', []);
    const moved = await look();
    expect(moved.x).toBeGreaterThan(before.x + 30);
    expect(moved.gap).toBeCloseTo(before.gap, 1);

    await touchTo('touchStart', [
      [x - 20, y],
      [x + 20, y],
    ]);
    for (const step of [30, 50, 80]) {
      await touchTo('touchMove', [
        [x - step, y],
        [x + step, y],
      ]);
    }
    await touchTo('touchEnd', []);
    expect((await look()).gap).toBeGreaterThan(1.5 * moved.gap);
  },
);

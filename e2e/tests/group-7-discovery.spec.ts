import type { Page } from '@playwright/test';

import { type App, expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const [NOCTURNE, CARGO, BRUME] = ['Nocturne Plastique', 'Cargo Fantôme', 'Brume Électrique'];

/** The bands of the library are known after the first job, and explored by the next one. */
async function prepare(app: App) {
  // The most heard band comes first in the explanations.
  await app.heard(listen('Marée basse', 10), listen('Sel', 15), listen('Néon un', 20, NOCTURNE));
  await app.runJob();
  await app.runJob();
}

const names = (page: Page) => page.locator('.proposals a.name');

test(
  'proposes close bands, and explains why',
  covers({ discovery: ['Proposition expliquée', 'Ordre des propositions'] }),
  async ({ app, page }) => {
    await prepare(app);
    await app.signIn();

    await app.goTo('Découverte');

    // Close to both bands, then to only one.
    await expect(names(page)).toHaveText([CARGO, BRUME]);
    await expect(page.getByText(`Proche de ${PHARES} et ${NOCTURNE}`)).toBeVisible();
    await expect(page.getByText(`Proche de ${PHARES}`, { exact: true })).toBeVisible();
    await app.checkScreen();

    await page.getByRole('link', { name: BRUME }).tap();
    await expect(page.getByRole('heading', { name: BRUME, level: 1 })).toBeVisible();
  },
);

test(
  'adds a band or dismisses it',
  covers({ discovery: ['Ajout', 'Rejet', 'Rejet annulé'] }),
  async ({ app, page }) => {
    await prepare(app);
    await app.signIn();
    await app.goTo('Découverte');

    await page.getByRole('button', { name: `Écarter « ${BRUME} »` }).tap();
    await expect(page.getByText(`« ${BRUME} » ne sera plus proposé.`)).toBeVisible();
    await expect(names(page)).toHaveText([CARGO]);
    await app.checkScreen();

    // A slip of the finger.
    await expect(page.getByRole('button', { name: 'Annuler' })).toBeInViewport();
    await page.getByRole('button', { name: 'Annuler' }).tap();
    await expect(names(page)).toHaveText([CARGO, BRUME]);
    await page.getByRole('button', { name: `Écarter « ${BRUME} »` }).tap();
    await expect(names(page)).toHaveText([CARGO]);

    await app.saving(() => page.getByRole('button', { name: `Ajouter « ${CARGO} »` }).tap());
    await expect(page.getByText('Aucun groupe à vous proposer pour l’instant.')).toBeVisible();
    await app.checkScreen();
    await page.getByRole('link', { name: /est dans votre bibliothèque/ }).tap();
    await expect(page.getByRole('heading', { name: CARGO, level: 1 })).toBeVisible();
    await expect(page.getByLabel('Statut').locator('option:checked')).toHaveText(
      'À découvrir (auto)',
    );

    // Neither comes back the next day.
    await app.control('next-day');
    await app.runJob();
    await app.goTo('Découverte');
    await expect(page.getByText('Aucun groupe à vous proposer pour l’instant.')).toBeVisible();
  },
);

test(
  'keeps the way back in sight at the end of a long list',
  covers({ discovery: ['Rejet'] }),
  async ({ app, page }) => {
    const band = (name: string) => ({ id: crypto.randomUUID(), name });
    const artists = Array.from({ length: 50 }, (_, index) => ({
      ...band(`Groupe inventé ${String(index)}`),
      because: [PHARES, NOCTURNE, CARGO, BRUME, 'Ada Corail'].map(band),
    }));
    await page.route('**/api/discovery', (route) =>
      route.fulfill({ json: { empty: false, updatedAt: 1, artists, releases: [] } }),
    );
    await app.signIn();
    await app.goTo('Découverte');
    await expect(names(page)).toHaveCount(50);
    await app.checkScreen();

    await page.getByRole('button', { name: 'Écarter « Groupe inventé 48 »' }).tap();

    await expect(page.getByRole('button', { name: 'Annuler' })).toBeInViewport({ ratio: 1 });
    await expect(names(page)).toHaveCount(49);
  },
);

test(
  'lists the releases of the library, out or announced',
  covers({
    discovery: [
      'Sortie récente',
      'Sortie à venir',
      'Groupe sans rapport',
      'Nouvelle sortie détectée',
    ],
  }),
  async ({ app, page }) => {
    await prepare(app);
    await app.signIn();
    await app.goTo('Découverte');

    await page.getByRole('button', { name: 'Sorties' }).tap();

    // Neither the single, nor the album of a band that is not in the library.
    const titles = page.locator('.rows strong');
    await expect(titles).toHaveText(['Néons futurs', 'Horizon neuf']);
    const announced = page.locator('h2:text("À venir") + ul');
    await expect(announced.locator('strong')).toHaveText('Néons futurs');
    const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });
    const date = day.format(Date.now() + 10 * 24 * 60 * 60 * 1000);
    await expect(announced.getByText(`EP · ${date}`)).toBeVisible();
    await app.checkScreen();

    // The discography of a new band completes the announcements.
    await page.getByRole('button', { name: 'Groupes', exact: true }).tap();
    await app.saving(() => page.getByRole('button', { name: `Ajouter « ${CARGO} »` }).tap());
    await app.runJob();
    await app.control('next-day');
    await app.runJob();
    await page.reload();
    await page.getByRole('button', { name: 'Sorties' }).tap();
    await expect(titles).toHaveText(['Néons futurs', 'Horizon neuf', 'Soute']);

    // Going back finds the same list.
    await announced.getByRole('link', { name: NOCTURNE }).tap();
    await expect(page.getByRole('heading', { name: NOCTURNE, level: 1 })).toBeVisible();
    await page.goBack();
    await expect(titles).toHaveCount(3);
  },
);

test(
  'explains an empty library',
  covers({ discovery: ['Bibliothèque vide'] }),
  async ({ app, page }) => {
    await app.runJob();
    await app.signIn();

    await app.goTo('Découverte');

    await expect(page.getByText(/viendront avec vos premières écoutes/)).toBeVisible();
    await app.checkScreen();
    await page.getByRole('link', { name: 'Ajouter un groupe' }).tap();
    await expect(page.getByRole('heading', { name: 'Ajouter à la bibliothèque' })).toBeVisible();
  },
);

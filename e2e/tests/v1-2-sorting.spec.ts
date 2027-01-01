import type { Page } from '@playwright/test';

import { type App, expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const FORGE = 'Forge Boréale';

async function openGenres(app: App, page: Page) {
  await app.menu();
  await page.getByRole('link', { name: 'Ranger les genres' }).tap();
  await expect(page.getByRole('heading', { name: 'Ranger les genres' })).toBeVisible();
}

const row = (page: Page, genre: string) =>
  page.getByRole('listitem').filter({ has: page.getByText(genre, { exact: true }) });

/** Waits until the choice is saved. */
async function saving(page: Page, button: string) {
  const saved = page.waitForResponse((response) => response.request().method() === 'PUT');
  await page.getByRole('button', { name: button }).tap();
  expect((await saved).ok()).toBe(true);
}

test.beforeEach(async ({ app }) => {
  await app.heard(listen('Marée basse', 10), listen('Étincelle', 20, FORGE));
  await app.runJob();
  await app.signIn();
});

test(
  'moves a genre in every filter, until it is given back its families',
  covers({
    'app-shell': ['Accès au rangement des genres'],
    'genre-families': [
      'Genre déplacé',
      'Rétablissement',
      "Actualisation d'un groupe",
      'Genre sans famille',
      "Recherche d'un genre",
    ],
  }),
  async ({ app, page }) => {
    await openGenres(app, page);
    await page.locator('summary', { hasText: 'Folk, viking et pagan' }).tap();
    await expect(row(page, 'folk metal').first()).toContainText('1 groupe');
    await app.checkScreen();

    await page.getByLabel('Rechercher un genre').fill('trip');
    await expect(page.getByText('1 genre', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ranger « trip hop »' }).tap();
    await app.checkScreen();
    await page.getByLabel('Électronique').uncheck();
    await page.getByRole('button', { name: 'Enregistrer' }).tap();
    await expect(page.getByRole('alert')).toHaveText('Choisissez au moins une famille.');
    await page.getByLabel('Doom, gothic et sludge').check();
    await saving(page, 'Enregistrer');
    await expect(row(page, 'trip hop')).toContainText('Doom, gothic et sludge');
    await expect(row(page, 'trip hop')).toContainText('Modifié');
    await app.checkScreen();

    // The next reading of the band does not change it.
    await app.goTo('Bibliothèque');
    await page.getByLabel('Rechercher').fill(PHARES);
    await page.getByRole('link', { name: PHARES, exact: true }).first().tap();
    await page.getByRole('button', { name: /Actualiser/ }).tap();
    await app.runJob();

    await app.goTo('Bibliothèque');
    await app.choose('Style', 'Doom, gothic et sludge (1)');
    await expect(page.getByRole('link', { name: PHARES, exact: true })).toBeVisible();
    await app.goTo('Constellation');
    await app.choose('Ajouter un style', 'Tout le metal (2)');
    await expect(page.getByText('2 groupes, 0 lien.')).toBeVisible();

    await openGenres(app, page);
    await page.getByLabel('Rechercher un genre').fill('trip');
    await page.getByRole('button', { name: 'Ranger « trip hop »' }).tap();
    await saving(page, 'Rétablir l’origine');
    await expect(row(page, 'trip hop')).toContainText('Électronique');
    await expect(row(page, 'trip hop')).not.toContainText('Modifié');
    await app.goTo('Constellation');
    await app.filter('Ajouter un style').tap();
    await expect(page.getByRole('button', { name: 'Tout le metal (1)' })).toBeVisible();
  },
);

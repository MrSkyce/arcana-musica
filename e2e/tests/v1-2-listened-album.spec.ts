import type { Page } from '@playwright/test';

import { type App, expect, listen, test } from './app';
import { covers } from './scenarios';

const ALBUM = 'Grandes marées';
const status = (page: Page) => page.getByLabel('Statut');

async function openAlbum(app: App, page: Page) {
  await app.goTo('Bibliothèque');
  await page.getByLabel('Rechercher').fill(ALBUM);
  await page.getByRole('link', { name: ALBUM, exact: true }).tap();
  await expect(page.getByRole('heading', { name: ALBUM, level: 1 })).toBeVisible();
}

/** The menu of a track: the first one is the menu of the album. */
async function openTracks(page: Page, ...titles: string[]) {
  for (const title of titles) await page.getByRole('button', { name: title, exact: true }).tap();
  await expect(status(page)).toHaveCount(titles.length + 1);
}

async function shows(page: Page, ...statuses: string[]) {
  for (const [index, expected] of statuses.entries()) {
    await expect(
      status(page)
        .nth(index + 1)
        .locator('option:checked'),
    ).toHaveText(expected);
  }
}

test.beforeEach(async ({ app, page }) => {
  await app.heard(listen('Marée basse', 10));
  await app.runJob();
  await app.signIn();
  await openAlbum(app, page);
});

test(
  'the tracks follow an album marked as listened, and come back',
  covers({
    'music-library': [
      'Album marqué écouté',
      'Piste au statut choisi',
      "Album qui n'est plus marqué écouté",
      'Album écouté en partie',
      'Pistes jamais écoutées',
    ],
  }),
  async ({ app, page }) => {
    const titles = ['Marée basse', 'Phare éteint', 'Sel'];
    await app.saving(() => page.getByRole('button', { name: 'Adorer « Sel »' }).tap());
    await openTracks(page, ...titles);
    // The album is listened by default: one of its tracks was.
    await shows(page, 'Écouté (auto)', 'À découvrir (auto)', 'Adoré');

    await app.saving(() => status(page).first().selectOption('Écouté'));
    await shows(page, 'Écouté (auto)', 'Écouté (auto)', 'Adoré');
    await app.checkScreen();

    // The track that was never heard stays out of the library.
    await app.goTo('Bibliothèque');
    await page.getByLabel('Type').selectOption('Morceaux');
    await expect(page.getByText('2 résultats')).toBeVisible();

    // The same after another reading.
    await page.reload();
    await openAlbum(app, page);
    await openTracks(page, ...titles);
    await shows(page, 'Écouté (auto)', 'Écouté (auto)', 'Adoré');

    await app.saving(() => status(page).first().selectOption('À découvrir'));
    await shows(page, 'Écouté (auto)', 'À découvrir (auto)', 'Adoré');
  },
);

test(
  'a rated track follows its album in the library',
  covers({ 'music-library': ['Album marqué écouté', "Album qui n'est plus marqué écouté"] }),
  async ({ app, page }) => {
    const filtered = async (name: string) => {
      await app.goTo('Bibliothèque');
      await page.getByLabel('Type').selectOption('Morceaux');
      await page.getByLabel('Rechercher').fill('phare éteint');
      await page.getByLabel('Statut').selectOption(name);
      await expect(page.getByText('1 résultat')).toBeVisible();
    };
    await openTracks(page, 'Phare éteint');
    await app.saving(() => page.getByLabel('Note').nth(1).selectOption('4 sur 5'));
    await filtered('À découvrir');

    await openAlbum(app, page);
    await app.saving(() => status(page).first().selectOption('Adoré'));
    await filtered('Écouté');
    await page.getByRole('link', { name: 'Phare éteint' }).tap();
    await expect(status(page).locator('option:checked')).toHaveText('Écouté (auto)');

    await openAlbum(app, page);
    await app.saving(() => status(page).first().selectOption('Écouté (auto)'));
    await filtered('À découvrir');
  },
);

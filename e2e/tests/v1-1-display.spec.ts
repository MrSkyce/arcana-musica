import type { Page } from '@playwright/test';

import { expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const RAFIOT = 'Rafiot Sonore';
const height = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Twelve tracks, the first one heard five times. */
const voyage = () => [
  ...Array.from({ length: 12 }, (_, index) =>
    listen(`Escale ${String(index + 1)}`, 20 * (index + 1), RAFIOT),
  ),
  ...Array.from({ length: 4 }, (_, index) => listen('Escale 1', 600 + 20 * index, RAFIOT)),
];

test(
  'goes back to the library as it was left',
  covers({ 'app-shell': ['Fiche ouverte depuis la bibliothèque'] }),
  async ({ app, page }) => {
    await app.heard(...voyage(), listen('Marée basse', 900));
    await app.runJob();
    await app.signIn();
    await app.goTo('Bibliothèque');
    await page.getByRole('searchbox', { name: 'Rechercher' }).fill('rafiot');
    await expect(page.getByText('14 résultats')).toBeVisible();
    const track = page.getByRole('link', { name: 'Escale 5' });
    await track.scrollIntoViewIfNeeded();
    const before = await height(page);
    expect(before).toBeGreaterThan(200);

    await track.tap();
    await expect(page.getByRole('heading', { name: 'Escale 5' })).toBeVisible();
    expect(await height(page)).toBe(0);
    await app.checkScreen();
    await page.getByRole('link', { name: RAFIOT }).tap();
    await page.getByRole('link', { name: 'Retour à « Escale 5 »' }).tap();
    await page.getByRole('link', { name: 'Retour à la bibliothèque' }).tap();

    await expect(page.getByText('14 résultats')).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Rechercher' })).toHaveValue('rafiot');
    expect(await height(page)).toBe(before);
  },
);

test(
  'goes back to the same place of a long history',
  covers({ 'app-shell': ["Retour à l'historique"] }),
  async ({ app, page }) => {
    const long = Array.from({ length: 130 }, (_, index) =>
      listen(index === 129 ? 'Sel' : 'Marée basse', 15 * (index + 1)),
    );
    await app.heard(...long);
    await app.runJob();
    await app.signIn();
    const rows = page.locator('.listens > li');
    await expect(rows.first()).toBeVisible();
    await expect(async () => {
      await page.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
      });
      expect(await rows.count()).toBe(130);
    }).toPass();
    const last = page.getByRole('link', { name: 'Sel', exact: true });
    await last.scrollIntoViewIfNeeded();
    const before = await height(page);
    expect(before).toBeGreaterThan(3000);

    await last.tap();
    await expect(page.getByRole('heading', { name: 'Sel' })).toBeVisible();
    await page.getByRole('link', { name: 'Retour aux écoutes' }).tap();

    await expect(last).toBeInViewport();
    await expect(rows).toHaveCount(130);
    expect(Math.abs((await height(page)) - before)).toBeLessThan(5);
  },
);

test(
  'goes back band by band',
  covers({ 'app-shell': ['Fiches successives', 'Écran ouvert directement'] }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse'));
    await app.runJob();
    await app.signIn();
    await page.getByRole('link', { name: PHARES }).tap();
    await page.getByText('Bruno Écume').tap();
    await page.getByRole('link', { name: 'Fanfare du Môle' }).tap();
    await expect(page.getByRole('heading', { name: 'Fanfare du Môle' })).toBeVisible();

    await page.getByRole('link', { name: `Retour à « ${PHARES} »` }).tap();
    await expect(page.getByRole('heading', { name: PHARES })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Fanfare du Môle' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Retour aux écoutes' })).toBeVisible();

    await page.reload();
    await page.getByRole('link', { name: 'Retour à la bibliothèque' }).tap();
    await expect(page.getByRole('heading', { name: 'Bibliothèque' })).toBeVisible();
  },
);

test(
  'goes back to the unmatched listens without the corrected one',
  covers({ 'app-shell': ['Retour après une correction'] }),
  async ({ app, page }) => {
    await app.heard(listen('Phare (rip cassette)', 10, 'Phares'), listen('Bruit', 90, 'Personne'));
    await app.runJob();
    await app.signIn();
    await app.menu();
    await page.getByRole('link', { name: 'Voir les écoutes non reconnues' }).tap();
    await page.getByRole('link', { name: 'Corriger « Phare (rip cassette) »' }).tap();
    await page.getByLabel('Titre').fill('Phare éteint');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await page.getByRole('button', { name: /Choisir « Phare éteint »/ }).tap();
    await expect(page.getByRole('heading', { name: 'Correction enregistrée' })).toBeVisible();

    await page.getByRole('link', { name: 'Retour aux écoutes non reconnues' }).tap();
    await expect(page.getByText('1 morceau introuvable')).toBeVisible();
    await expect(page.getByText('Phare (rip cassette)')).toBeHidden();
  },
);

test(
  'shows the roles in French and each track heard once',
  covers({
    'artist-profile': [
      'Instrument à membrane',
      'Rôles de même traduction',
      'Rôle inconnu',
      'Morceau écouté plusieurs fois',
      'Nombreux morceaux',
      'Total cohérent',
      'Accès au morceau',
    ],
  }),
  async ({ app, page }) => {
    await app.heard(...voyage());
    await app.runJob();
    await app.signIn();
    await page.getByRole('link', { name: RAFIOT }).first().tap();

    await expect(page.getByText('batterie · depuis 2005', { exact: true })).toBeVisible();
    await expect(page.getByText('foghorn · depuis 2005', { exact: true })).toBeVisible();

    // An album heard as a whole counts too.
    await page.getByRole('button', { name: /Douze escales/ }).tap();
    await page.getByLabel('CD').check();
    await page.getByRole('button', { name: 'Je l’écoute' }).tap();

    await expect(page.getByRole('heading', { name: '17 écoutes' })).toBeVisible();
    const lines = page.locator('h2:has-text("17 écoutes") + .rows > li');
    await expect(lines).toHaveCount(10);
    await expect(lines.filter({ hasText: 'Album entier' })).toHaveCount(1);
    await expect(lines.filter({ hasText: /^Escale 15 écoutes, la dernière le/ })).toHaveCount(1);
    await page.getByRole('button', { name: 'Afficher 3 morceaux restants' }).tap();
    await expect(lines).toHaveCount(13);
    await app.checkScreen();
    const texts = await lines.locator('span').allTextContents();
    const counts = texts.map((text) => Number(/(\d+) écoute/.exec(text)?.[1]));
    expect(counts.reduce((sum, value) => sum + value, 0)).toBe(17);

    await page.getByRole('link', { name: 'Escale 12' }).tap();
    await expect(page.getByRole('heading', { name: 'Escale 12' })).toBeVisible();
    await page.getByRole('link', { name: `Retour à « ${RAFIOT} »` }).tap();
    await expect(lines).toHaveCount(13);
  },
);

import type { Page } from '@playwright/test';

import { type App, expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const NOISE = 'Bruit de fond';
const rows = (page: Page) => page.locator('.listens > li');

async function openUnmatched(app: App, page: Page) {
  await app.menu();
  await page.getByRole('link', { name: 'Voir les écoutes non reconnues' }).tap();
  await expect(page.getByRole('heading', { name: 'Écoutes non reconnues' })).toBeVisible();
}

async function openCorrections(app: App, page: Page) {
  await app.menu();
  await page.getByRole('link', { name: 'Voir les corrections' }).tap();
  await expect(page.getByRole('heading', { name: 'Corrections', level: 1 })).toBeVisible();
}

test.beforeEach(async ({ app }) => {
  await app.heard(
    listen('Marée basse', 10),
    listen(NOISE, 30, 'Personne'),
    listen(NOISE, 60, 'Personne'),
    listen('Phare (rip cassette)', 90, 'Phares'),
  );
  await app.runJob();
  await app.signIn();
  await expect(rows(app.page)).toHaveCount(4);
});

test(
  'erases a track from every screen, and restores it',
  covers({
    'listening-history': [
      'Effacement',
      'Annulation immédiate',
      'Synchronisation après effacement',
      'Rétablissement',
    ],
    'app-shell': ['Accès aux corrections'],
  }),
  async ({ app, page }) => {
    await openUnmatched(app, page);
    await expect(page.getByText('2 morceaux introuvables')).toBeVisible();
    await app.checkScreen();

    const erase = page.getByRole('button', { name: `Effacer « ${NOISE} »` });
    await erase.tap();
    await expect(page.getByText(`« ${NOISE} » est effacé, avec 2 écoutes.`)).toBeVisible();
    await expect(page.getByText('1 morceau introuvable')).toBeVisible();
    await app.checkScreen();

    await page.getByRole('button', { name: 'Annuler' }).tap();
    await expect(page.getByText('2 morceaux introuvables')).toBeVisible();
    await app.goTo('Écoutes');
    await expect(rows(page)).toHaveCount(4);

    await openUnmatched(app, page);
    await erase.tap();
    await expect(page.getByText('1 morceau introuvable')).toBeVisible();
    await page.getByRole('link', { name: 'Retour aux écoutes' }).tap();
    await expect(rows(page)).toHaveCount(2);

    // The source reads the old listens again, and gives a new one.
    await app.heard(listen(NOISE, 1, 'Personne'), listen('Le large', 2));
    await app.runJob();
    await page.reload();
    await expect(rows(page)).toHaveCount(3);
    await expect(page.getByText(NOISE)).toHaveCount(0);

    await openCorrections(app, page);
    await expect(page.getByText('Effacé', { exact: true })).toBeVisible();
    await app.checkScreen();
    await page.getByRole('button', { name: `Rétablir « ${NOISE} »` }).tap();
    await expect(page.getByText('Aucune correction pour l’instant')).toBeVisible();
    await page.getByRole('link', { name: 'Retour aux écoutes' }).tap();
    await expect(rows(page)).toHaveCount(6);
    await expect(page.getByText(NOISE)).toHaveCount(3);
  },
);

test(
  'an import leaves erased tracks out',
  covers({ 'listening-history': ['Import après effacement'] }),
  async ({ app, page }) => {
    await openUnmatched(app, page);
    await page.getByRole('button', { name: `Effacer « ${NOISE} »` }).tap();
    await expect(page.getByText('1 morceau introuvable')).toBeVisible();

    const entry = (artist: string, title: string, video: string, hours: number) => ({
      header: 'YouTube Music',
      title: `Vous avez regardé ${title}`,
      titleUrl: `https://music.youtube.com/watch?v=${video}`,
      subtitles: [{ name: `${artist} - Topic`, url: 'https://www.youtube.com/channel/x' }],
      time: new Date(Date.now() - hours * 3_600_000).toISOString(),
    });
    const history = [
      entry('Personne', NOISE, 'aaaaaaaaaaa', 30),
      entry(PHARES, 'Le large', 'bbbbbbbbbbb', 40),
    ];
    await app.menu();
    await page.getByRole('link', { name: /Google Takeout/ }).tap();
    await page.getByLabel('Choisir un fichier').setInputFiles({
      name: 'watch-history.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(history)),
    });
    await page.getByRole('button', { name: 'Importer', exact: true }).tap();
    await expect(page.getByText('1 écoute ajoutée, 1 ignorée.')).toBeVisible();

    await app.goTo('Écoutes');
    await expect(rows(page)).toHaveCount(3);
    await expect(page.getByText(NOISE)).toHaveCount(0);
  },
);

test(
  'cancels the correction of a track',
  covers({ 'metadata-enrichment': ['Liste des corrections', "Annulation d'une correction"] }),
  async ({ app, page }) => {
    await openUnmatched(app, page);
    await page.getByRole('link', { name: 'Corriger « Phare (rip cassette) »' }).tap();
    await page.getByLabel('Titre').fill('Phare éteint');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await page.getByRole('button', { name: /Choisir « Phare éteint »/ }).tap();
    await expect(page.getByRole('heading', { name: 'Correction enregistrée' })).toBeVisible();
    await app.goTo('Écoutes');
    await expect(page.getByText(/Non reconnue/)).toHaveCount(2);

    await openCorrections(app, page);
    await expect(page.getByText(`Remplacé par « Phare éteint », de ${PHARES}`)).toBeVisible();
    await app.checkScreen();
    await page.getByRole('button', { name: /Annuler la correction/ }).tap();
    await page.getByRole('button', { name: 'Confirmer ?' }).tap();
    await expect(page.getByText('Aucune correction pour l’instant')).toBeVisible();

    await app.goTo('Écoutes');
    await expect(page.getByText(/Non reconnue/)).toHaveCount(3);
  },
);

test(
  'searches the unmatched tracks, and finds the search again on the way back',
  covers({ 'listening-history': ['Recherche par nom', "Retour d'une correction"] }),
  async ({ app, page }) => {
    await openUnmatched(app, page);
    await page.getByLabel('Rechercher').fill('CASSETTE phares');
    await expect(page.getByText('1 résultat')).toBeVisible();
    await expect(page.getByRole('button', { name: `Effacer « ${NOISE} »` })).toHaveCount(0);
    await app.checkScreen();

    await page.getByRole('link', { name: 'Corriger « Phare (rip cassette) »' }).tap();
    await expect(page.getByRole('heading', { name: 'Corriger une écoute' })).toBeVisible();
    await page.getByRole('link', { name: 'Retour aux écoutes non reconnues' }).tap();
    await expect(page.getByLabel('Rechercher')).toHaveValue('CASSETTE phares');
    await expect(page.getByText('1 résultat')).toBeVisible();
  },
);

import { expect, type Listen, listen, now, PHARES, test } from './app';
import { covers } from './scenarios';

/** An entry of a French export, non-breaking spaces included. */
function entry(title: string, artist: string, listenedAt: number, video = false) {
  return {
    header: video ? 'YouTube' : 'YouTube\u00a0Music',
    title: `Vous avez regardé\u00a0${title}`,
    titleUrl: `https://${video ? 'www' : 'music'}.youtube.com/watch?v=id-${String(listenedAt)}`,
    subtitles: [{ name: artist, url: 'https://www.youtube.com/channel/x' }],
    time: new Date(listenedAt * 1000).toISOString(),
    products: ['YouTube'],
  };
}

const file = (entries: object[]) => ({
  name: 'watch-history.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(entries)),
});

test(
  'synchronises on demand',
  covers({
    'listening-history': ['Import à la demande', 'Première synchronisation'],
  }),
  async ({ app, page }) => {
    await app.signIn();
    await expect(page.getByText('Aucune synchronisation pour l’instant.')).toBeVisible();
    await app.heard(listen('Marée basse', 5), listen('Reprendre', 60 * 24 * 40));

    await page.getByRole('button', { name: 'Synchroniser' }).tap();

    await expect(page.getByText('Marée basse')).toBeVisible();
    await expect(page.getByText('Reprendre')).toBeVisible();
    await expect(page.getByText(/Dernière synchronisation/)).toBeVisible();
    await app.checkScreen();
  },
);

test(
  'tells why a synchronisation failed, then catches up',
  covers({
    'listening-history': ['ListenBrainz ne répond pas', 'Échec visible'],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Le large', 90));
    await app.runJob();
    await app.heard(listen('Marée basse'));
    await app.control('failures', { listenbrainz: 503 });
    await app.runJob();
    await app.signIn();
    await expect(page.getByRole('alert')).toContainText('ListenBrainz ne répond pas.');
    await expect(page.getByText(/Dernière synchronisation : \d/)).toBeVisible();
    await expect(page.getByText('Le large')).toBeVisible();
    await expect(page.getByText('Marée basse')).toHaveCount(0);
    await app.checkScreen();

    await app.control('failures', {});
    await page.getByRole('button', { name: 'Synchroniser' }).tap();

    await expect(page.getByText('Marée basse')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  },
);

test(
  'keeps each listen once, at its own time',
  covers({
    'listening-history': [
      'Nouvelle écoute',
      'Écoute déjà importée',
      'Même morceau écouté deux fois',
      'Envoi différé',
    ],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse', 5), listen('Marée basse', 65));
    await app.runJob();
    // Sent late by the phone, older than what is already known.
    await app.heard({ artist: PHARES, title: 'Le large', listenedAt: now() - 2 * 86_400 });
    await app.runJob();
    await app.signIn();

    await expect(page.getByText('Marée basse')).toHaveCount(2);
    await expect(page.getByText('Le large')).toHaveCount(1);
    // On its own day: today comes first, or today and yesterday just after midnight.
    await expect(page.locator('main li').last()).toContainText('Le large');
  },
);

test(
  'shows older listens while scrolling',
  covers({
    'listening-history': ["Parcours de l'historique"],
  }),
  async ({ app, page }) => {
    const listens = Array.from({ length: 70 }, (_, index) =>
      listen(`Titre ${String(index)}`, index),
    );
    await app.heard(...listens);
    await app.runJob(0);
    await app.signIn();
    await expect(page.getByText('Titre 0', { exact: true })).toBeVisible();

    await page.getByText('Titre 49', { exact: true }).scrollIntoViewIfNeeded();

    await expect(page.getByText('Titre 69', { exact: true })).toBeAttached();
  },
);

test(
  'imports a Takeout export once, without its videos',
  covers({
    'takeout-import': [
      'Fichier valide',
      'Vidéo YouTube',
      'Export en français',
      'Morceau passé',
      "Import d'un fichier mixte",
      'Écoute déjà importée de ListenBrainz',
      'Même fichier importé deux fois',
      "Fin d'import",
    ],
  }),
  async ({ app, page }) => {
    const known: Listen = { artist: PHARES, title: 'Marée basse', listenedAt: now() - 7200 };
    await app.heard(known);
    await app.runJob();
    const history = [
      // Already given by ListenBrainz, a few minutes apart.
      entry('Marée basse', PHARES, known.listenedAt - 180),
      entry('Le large', PHARES, now() - 86_400),
      entry('Néon un', 'Nocturne Plastique', now() - 90_000),
      // Skipped after five seconds.
      entry('Néon deux', 'Nocturne Plastique', now() - 90_005),
      entry('Recette secrète', 'Une chaîne', now() - 95_000, true),
    ];
    const sent: string[] = [];
    page.on('request', (request) => sent.push(request.postData() ?? ''));
    await app.signIn();
    await app.menu();
    await page.getByRole('link', { name: /Google Takeout/ }).tap();
    await app.checkScreen();

    await page.getByLabel('Choisir un fichier').setInputFiles(file(history));
    await expect(page.getByText('3 écoutes')).toBeVisible();
    await expect(page.getByText(/1 morceau passé/)).toBeVisible();
    await app.checkScreen();
    expect(sent.join()).not.toContain('Néon un');
    await page.getByRole('button', { name: 'Importer', exact: true }).tap();
    await expect(page.getByText('2 écoutes ajoutées, 1 déjà présente.')).toBeVisible();

    await page.getByRole('button', { name: 'Importer un autre fichier' }).tap();
    await page.getByLabel('Choisir un fichier').setInputFiles(file(history));
    await page.getByRole('button', { name: 'Importer', exact: true }).tap();
    await expect(page.getByText('0 écoute ajoutée, 3 déjà présentes.')).toBeVisible();

    await app.goTo('Écoutes');
    await expect(page.getByText('Le large', { exact: true })).toBeVisible();
    await expect(page.getByText('Néon deux')).toHaveCount(0);
    // The videos never leave the device.
    expect(sent.join()).toContain('Néon un');
    expect(sent.join()).not.toContain('Recette secrète');
  },
);

test(
  'refuses a file that is not a listening history',
  covers({
    'takeout-import': ['Export au format HTML', 'Fichier illisible'],
  }),
  async ({ app, page }) => {
    await app.signIn('/ecoutes/import');

    await page
      .getByLabel('Choisir un fichier')
      .setInputFiles({
        name: 'x.html',
        mimeType: 'text/html',
        buffer: Buffer.from('<html></html>'),
      });

    await expect(page.getByRole('alert')).toContainText('format HTML');

    await page.getByLabel('Choisir un fichier').setInputFiles({
      name: 'watch-history.json',
      mimeType: 'application/json',
      buffer: Buffer.from('[{"header": "YouTube Mus'),
    });
    await expect(page.getByRole('alert')).toContainText('incomplet ou abîmé');
    await expect(page.getByRole('button', { name: 'Importer', exact: true })).toHaveCount(0);
    await app.checkScreen();
  },
);

import { expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

test(
  'leads from a listen to the page of its band',
  covers({
    'listening-history': ['Accès à la fiche'],
    'metadata-enrichment': ['Écoute sans identifiant'],
    'artist-profile': ['Groupe enrichi', 'Article en français'],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse'));
    await app.runJob();
    await app.signIn();

    await page.getByRole('link', { name: PHARES }).tap();

    await expect(page.getByRole('heading', { name: PHARES })).toBeVisible();
    await expect(page.getByText('France · rock · trip hop')).toBeVisible();
    await expect(page.getByText('sont un groupe inventé')).toBeVisible();
    await expect(page.getByText('chant · depuis 1990')).toBeVisible();
    await expect(page.getByText('guitare · 1990 – 1995')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Lire sur Wikipédia' })).toHaveAttribute(
      'href',
      /^https:\/\/fr\.wikipedia\.org/,
    );
    for (const field of ['Note', 'Statut', 'Nouveau tag']) {
      await expect(page.getByLabel(field)).toBeEnabled();
    }
    await app.checkScreen();
  },
);

test(
  'leads from a member to a band that is not in the library',
  covers({
    'artist-profile': ["Autres groupes d'un membre", "Nom de scène d'un membre"],
    'metadata-enrichment': ['Groupe en attente'],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse'));
    await app.runJob();
    await app.signIn();
    await page.getByRole('link', { name: PHARES }).tap();
    await page.getByText('Ada Corail').tap();
    // Her stage name is not one of her bands, and leads nowhere.
    await expect(page.getByText('Autre nom : La Vigie')).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'La Vigie' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'La Vigie' })).toHaveCount(0);
    await app.checkScreen();
    await page.getByRole('link', { name: 'Nocturne Plastique' }).tap();
    await expect(page.getByRole('heading', { name: 'Nocturne Plastique' })).toBeVisible();
    await expect(page.getByText(/en cours de récupération/)).toBeVisible();

    // Opening the page was enough to ask for the rest.
    await app.runJob();
    await page.reload();

    await expect(page.getByText('Belgique · electronic')).toBeVisible();
    await expect(page.getByText('Albums studio (1)')).toBeVisible();
  },
);

test(
  'opens an album, with its cover and its tracks',
  covers({
    'artist-profile': ['Affichage initial', "Morceaux d'un album"],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse'));
    await app.runJob();
    await app.signIn();
    await page.getByRole('link', { name: PHARES }).tap();

    await expect(page.getByText('Albums studio (2)')).toBeVisible();
    await expect(page.getByText('Lives (1)')).toBeVisible();
    await expect(page.locator('.albums').first().getByRole('button')).toHaveText([
      /Second souffle/,
      /Grandes marées/,
    ]);
    const album = page.getByRole('button', { name: /^Grandes marées/ });
    await album.tap();

    await expect(page.getByText('Phare éteint')).toBeVisible();
    await expect(page.getByText('3:02')).toBeVisible();
    await expect(album.locator('img')).toHaveJSProperty('naturalWidth', 1);
    await app.checkScreen();
  },
);

test(
  'waits for a band that has not been read yet',
  covers({
    'metadata-enrichment': ['Groupe en attente'],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse'));
    // The track is recognised, its band comes with the next task.
    await app.runJob(1);
    await app.signIn();
    await page.getByRole('link', { name: PHARES }).tap();
    await expect(page.getByText(/en cours de récupération/)).toBeVisible();
    await expect(page.getByRole('heading', { name: '1 écoute' })).toBeVisible();
    await app.checkScreen();

    await app.runJob();
    await page.reload();

    await expect(page.getByText('sont un groupe inventé')).toBeVisible();
    await expect(page.getByText(/en cours de récupération/)).toHaveCount(0);
  },
);

test(
  'finds in MusicBrainz what ListenBrainz does not know',
  covers({
    'metadata-enrichment': ['Écoute sans identifiant'],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Sel'));
    await app.runJob();
    await app.signIn();

    await expect(page.getByText('Grandes marées · ListenBrainz')).toBeVisible();
  },
);

test(
  'a correction applies to every listen of the track',
  covers({
    'metadata-enrichment': ['Aucune correspondance', "Correction d'une écoute"],
    'app-shell': ['Accès aux écoutes non reconnues'],
  }),
  async ({ app, page }) => {
    await app.heard(
      listen('Phare (rip cassette)', 10, 'Phares'),
      listen('Phare (rip cassette)', 60, 'Phares'),
      listen('Bruit de fond', 90, 'Personne'),
    );
    await app.runJob();
    await app.signIn();
    await expect(page.getByText(/Non reconnue/)).toHaveCount(3);

    const unmatched = page.getByRole('link', { name: 'Voir les écoutes non reconnues' });
    await expect(unmatched).toBeHidden();
    await app.menu();
    await unmatched.tap();
    await expect(unmatched).toBeHidden();
    await expect(page.getByText('2 morceaux introuvables')).toBeVisible();
    await expect(page.getByText('2 écoutes')).toBeVisible();
    await app.checkScreen();
    await page.getByRole('link', { name: 'Corriger « Phare (rip cassette) »' }).tap();
    await page.getByLabel('Titre').fill('Phare éteint');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await app.checkScreen();
    await page.getByRole('button', { name: /Choisir « Phare éteint »/ }).tap();
    await expect(page.getByRole('heading', { name: 'Correction enregistrée' })).toBeVisible();
    await app.checkScreen();

    // A later listen, and the next job, follow the choice of the user.
    await app.heard(listen('Phare (rip cassette)', 1, 'Phares'));
    await app.runJob();
    await app.goTo('Écoutes');
    await expect(page.getByRole('link', { name: PHARES })).toHaveCount(3);
    await expect(page.getByText(/Non reconnue/)).toHaveCount(1);
  },
);

test(
  'tells when a source does not answer',
  covers({
    'app-shell': ["Message d'erreur"],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse'));
    await app.runJob();
    await app.signIn();
    await page.getByRole('link', { name: PHARES }).tap();
    app.expectedErrors.push(/502/);
    await app.control('failures', { musicbrainz: 503 });
    await page.getByRole('button', { name: /^Second souffle/ }).tap();
    await expect(page.getByRole('alert')).toContainText('La source musicale ne répond pas');

    await app.control('failures', {});
    await page.getByRole('button', { name: 'Réessayer' }).tap();

    await expect(page.getByText('Reprendre')).toBeVisible();
  },
);

test(
  'tells the real name of an artist apart from their projects',
  covers({ 'artist-profile': ["Vrai nom d'un artiste", 'Projet lié'] }),
  async ({ app, page }) => {
    await app.heard(listen('Récif', 10, 'Ada Corail'));
    await app.runJob();
    await app.signIn();
    await page.getByRole('link', { name: 'Ada Corail' }).tap();
    await expect(page.getByRole('heading', { name: 'Projets liés' })).toBeVisible();
    await expect(page.getByText(/Vrai nom/)).toHaveCount(0);
    await page.getByRole('link', { name: 'La Vigie' }).tap();
    await expect(page.getByRole('heading', { name: 'La Vigie', level: 1 })).toBeVisible();
    await app.runJob();
    await page.reload();

    await expect(page.getByText('Vrai nom : Ada Corail')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ada Corail', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Projets liés' })).toHaveCount(0);
    await app.checkScreen();
  },
);

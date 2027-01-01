import type { Page } from '@playwright/test';

import { type App, expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const editor = (page: Page) => page.locator('section > .editor');
const pressed = { pressed: true } as const;

async function openBand(app: App, page: Page) {
  await app.goTo('Écoutes');
  await page.getByRole('link', { name: PHARES }).first().tap();
  await expect(page.getByRole('heading', { name: PHARES })).toBeVisible();
}

async function openAlbum(page: Page, title: string) {
  const row = page.locator('.albums li', { has: page.getByRole('button', { name: title }) });
  await row.getByRole('button', { name: title }).tap();
  await expect(row.locator('.tracks')).toBeVisible();
  return row;
}

async function openAddition(page: Page) {
  await page.getByRole('link', { name: 'Ajouter un groupe ou un album' }).tap();
  await expect(page.getByRole('heading', { name: 'Ajouter à la bibliothèque' })).toBeVisible();
}

test.beforeEach(async ({ app }) => {
  await app.heard(listen('Marée basse', 10), listen('Marée basse', 60), listen('Le large', 90));
  await app.runJob();
  await app.signIn();
});

test(
  'the menu holds the general actions',
  covers({
    'app-shell': ['Ouverture du menu', "Choix d'une action", 'Fermeture sans choix'],
  }),
  async ({ app, page }) => {
    const takeout = page.getByRole('link', { name: /Google Takeout/ });
    await expect(takeout).toBeHidden();
    await app.menu();
    await expect(takeout).toBeVisible();
    await expect(page.locator('#general-actions li').last()).toHaveText('Se déconnecter');
    await app.checkScreen();

    await page.keyboard.press('Escape');
    await expect(takeout).toBeHidden();
    await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused();

    await app.menu();
    // Far enough: the browser moves a touch to the closest link.
    await page.locator('.brand').tap({ position: { x: 4, y: 4 } });
    await expect(takeout).toBeHidden();
    await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused();

    await app.menu();
    await takeout.tap();
    await expect(page.getByRole('heading', { name: 'Importer un historique' })).toBeVisible();
    await expect(takeout).toBeHidden();
  },
);

test(
  'a heart shows wherever the track is',
  covers({
    ratings: ['Cœur activé', 'Cœur retiré'],
  }),
  async ({ app, page }) => {
    const heart = 'Adorer « Marée basse »';
    await app.saving(() => page.getByRole('button', { name: heart }).first().tap());
    await expect(page.getByRole('button', { name: heart, ...pressed })).toHaveCount(2);
    await app.checkScreen();

    await page.getByRole('link', { name: 'Marée basse' }).first().tap();
    await expect(page.getByLabel('Statut')).toHaveValue('loved');
    await expect(page.getByText(/2 écoutes/)).toBeVisible();
    await app.checkScreen();

    // The album holds another recording of the same track.
    await page.getByRole('link', { name: PHARES }).tap();
    const album = await openAlbum(page, 'Grandes marées');
    await expect(album.getByRole('button', { name: heart, ...pressed })).toBeVisible();

    await app.saving(() => album.getByRole('button', { name: heart }).tap());
    await app.goTo('Écoutes');
    await expect(page.getByRole('button', { name: heart })).toHaveCount(2);
    await expect(page.getByRole('button', { name: heart, ...pressed })).toHaveCount(0);
  },
);

test(
  'rates a band, an album and a track separately',
  covers({
    ratings: [
      'Note valide',
      'Notes différentes',
      'Moyenne calculée',
      'Aucune note',
      'Note du groupe exclue',
      'Effacement',
    ],
  }),
  async ({ app, page }) => {
    await openBand(app, page);
    await expect(page.getByText(/Moyenne/)).toHaveCount(0);
    const album = await openAlbum(page, 'Grandes marées');
    await app.saving(() => album.getByLabel('Note').selectOption('4 sur 5'));
    await expect(page.getByText(/Moyenne.*4 sur 5 \(1 note\)/)).toBeVisible();

    for (const [title, mark] of [
      ['Sel', '5 sur 5'],
      ['Phare éteint', '3,5 sur 5'],
    ] as const) {
      const track = album.locator('.tracks li', { hasText: title });
      await track.getByRole('button', { name: title, exact: true }).tap();
      await app.checkScreen();
      await app.saving(() => track.getByLabel('Note').selectOption(mark));
      await track.getByRole('button', { name: title, exact: true }).tap();
    }
    await expect(page.getByText(/Moyenne.*4,2 sur 5 \(3 notes\)/)).toBeVisible();

    // The band has its own rating, which does not count.
    await expect(editor(page).getByLabel('Note')).toHaveValue('');
    await app.saving(() => editor(page).getByLabel('Note').selectOption('1 sur 5'));
    await page.reload();
    await expect(editor(page).getByLabel('Note')).toHaveValue('1');
    await expect(page.getByText(/Moyenne.*4,2 sur 5 \(3 notes\)/)).toBeVisible();

    await app.saving(() => editor(page).getByLabel('Note').selectOption(''));
    await page.reload();
    await expect(editor(page).getByLabel('Note')).toHaveValue('');
  },
);

test(
  'owns a vinyl, listens to it, and removes a mistake',
  covers({
    'manual-entry': [
      'Deux supports',
      'Écoute immédiate',
      'Écoute passée',
      'Plusieurs supports',
      'Erreur de saisie',
    ],
  }),
  async ({ app, page }) => {
    await openBand(app, page);
    const album = await openAlbum(page, 'Second souffle');
    await expect(album.getByRole('button', { name: /Je l’écoute/ })).toHaveCount(0);
    await app.saving(() => album.getByLabel('Vinyle').tap());
    await app.checkScreen();
    await album.getByRole('button', { name: 'Je l’écoute' }).tap();
    await expect(album.getByText('Écoute ajoutée à l’historique.')).toBeVisible();

    // Another one, dated: a second medium asks which one.
    await app.saving(() => album.getByLabel('CD').tap());
    await album.getByLabel(/Date de l’écoute/).fill('2001-02-03T21:30');
    await album.getByRole('button', { name: 'Je l’écoute (CD)' }).tap();
    await app.goTo('Écoutes');
    await expect(page.getByText('Album écouté en vinyle')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'samedi 3 février 2001' })).toBeVisible();

    const remove = page.getByRole('button', { name: 'Supprimer l’écoute de « Second souffle »' });
    await remove.first().tap();
    await app.checkScreen();
    await page.getByRole('button', { name: 'Supprimer ?' }).tap();
    await expect(remove).toHaveCount(1);
    await page.reload();
    await expect(page.getByText('Album écouté en CD')).toBeVisible();
    await expect(page.getByText('Album écouté en vinyle')).toHaveCount(0);

    await page.getByRole('link', { name: 'Second souffle' }).tap();
    await expect(page.getByLabel('Vinyle')).toBeChecked();
    await expect(page.getByLabel('CD')).toBeChecked();
  },
);

test(
  'adds a band never heard, only once',
  covers({
    'music-library': ["Ajout d'un groupe à découvrir", 'Groupe déjà présent'],
    'artist-profile': ['Article en anglais seulement'],
  }),
  async ({ app, page }) => {
    for (let time = 0; time < 2; time += 1) {
      await app.goTo('Bibliothèque');
      await openAddition(page);
      await page.getByRole('searchbox').fill('inconnus quai');
      await page.getByRole('button', { name: 'Rechercher' }).tap();
      await page.getByRole('button', { name: 'Ajouter « Les Inconnus du Quai »' }).tap();
      await expect(page.getByRole('heading', { name: 'Les Inconnus du Quai' })).toBeVisible();
    }
    await app.checkScreen();

    await app.runJob();
    await page.reload();
    await expect(page.getByText('An invented band.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Lire sur Wikipédia (en anglais)' })).toBeVisible();
    await app.goTo('Bibliothèque');
    await page.getByLabel('Statut').selectOption('À découvrir');
    await expect(page.getByRole('link', { name: 'Les Inconnus du Quai' })).toHaveCount(1);
  },
);

test(
  'types an unknown album, then attaches it',
  covers({
    'manual-entry': ['Album introuvable', 'Rattachement ultérieur'],
  }),
  async ({ app, page }) => {
    await app.goTo('Bibliothèque');
    await openAddition(page);
    await page.getByLabel('Un album').tap();
    await page.getByRole('searchbox').fill('néon cassette');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await expect(page.getByText(/Aucun résultat/)).toBeVisible();
    await page.getByText('L’album n’est pas dans la liste').tap();
    await app.checkScreen();
    await page.getByLabel('Artiste', { exact: true }).fill('Nocturne Plastique');
    await page.getByLabel('Titre de l’album').fill('Néons');
    await page.getByRole('button', { name: 'Créer l’album' }).tap();
    await expect(page.getByRole('heading', { name: 'Néons' })).toBeVisible();

    await app.saving(() => page.getByLabel('Note').selectOption('3,5 sur 5'));
    await app.saving(() => page.getByLabel('Fichier').tap());
    await page.getByLabel('Nouveau tag').fill('cassette');
    await app.saving(() => page.getByRole('button', { name: 'Ajouter', exact: true }).tap());
    await page.getByRole('button', { name: 'Je l’écoute' }).tap();
    await expect(page.getByText('1 écoute', { exact: false }).first()).toBeVisible();
    await app.checkScreen();

    await page.getByRole('link', { name: 'Rattacher à un album connu' }).tap();
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await page.getByRole('button', { name: 'Choisir « Néons »' }).tap();
    await expect(page.getByText('Néon deux')).toBeVisible();
    await expect(page.getByLabel('Note').first()).toHaveValue('3.5');
    await expect(page.getByLabel('Fichier')).toBeChecked();
    await expect(page.getByRole('button', { name: /« cassette »/ })).toBeVisible();
    await expect(page.getByText(/^1 écoute/)).toBeVisible();

    await app.goTo('Bibliothèque');
    await page.getByLabel('Rechercher').fill('neons');
    await expect(page.getByText('1 résultat')).toBeVisible();
  },
);

test(
  'filters by tag, whatever its spelling, and finds the list again',
  covers({
    'music-library': [
      "Ajout d'un tag",
      'Variante de casse',
      'Filtres combinés',
      'Recherche sans accents',
      'Aucun résultat',
    ],
  }),
  async ({ app, page }) => {
    await openBand(app, page);
    for (const [title, tag] of [
      ['Grandes marées', 'Fin de soirée'],
      ['Second souffle', ' fin  de SOIRÉE '],
    ] as const) {
      const album = await openAlbum(page, title);
      await album.getByLabel('Nouveau tag').fill(tag);
      await app.saving(() => album.getByRole('button', { name: 'Ajouter' }).tap());
      await expect(album.getByRole('button', { name: /« Fin de soirée »/ })).toBeVisible();
    }
    await app.saving(() =>
      page
        .locator('.albums li', { hasText: 'Second souffle' })
        .getByLabel('Statut')
        .selectOption('Adoré'),
    );

    await app.goTo('Bibliothèque');
    await page.getByLabel('Tag').selectOption('Fin de soirée');
    await expect(page.getByText('2 résultats')).toBeVisible();
    await page.getByLabel('Statut').selectOption('Adoré');
    await expect(page.getByText('1 résultat')).toBeVisible();
    await app.checkScreen();

    await page.getByRole('link', { name: 'Second souffle' }).tap();
    await expect(page.getByRole('heading', { name: 'Second souffle' })).toBeVisible();
    await app.checkScreen();
    await page.goBack();
    await expect(page.getByText('1 résultat')).toBeVisible();

    await page.getByRole('button', { name: 'Effacer les filtres' }).tap();
    // As fast as it can be: no letter may be lost.
    await page.getByLabel('Rechercher').pressSequentially('MAREE');
    await expect(page.getByLabel('Rechercher')).toHaveValue('MAREE');
    await expect(page.getByRole('link', { name: 'Grandes marées' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Second souffle' })).toHaveCount(0);

    await page.getByLabel('Rechercher').fill('introuvable');
    await expect(page.getByText('Aucun élément ne correspond.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Effacer les filtres' })).toBeVisible();
  },
);

test(
  'no job ever changes what the user typed',
  covers({
    'metadata-enrichment': ["Mise à jour d'un groupe", 'Actualisation demandée'],
    'music-library': ['Statut choisi'],
  }),
  async ({ app, page }) => {
    await openBand(app, page);
    await app.saving(() => editor(page).getByLabel('Note').selectOption('4,5 sur 5'));
    await app.saving(() => editor(page).getByLabel('Statut').selectOption('À découvrir'));
    await editor(page).getByLabel('Nouveau tag').fill('mer');
    await app.saving(() => editor(page).getByRole('button', { name: 'Ajouter' }).tap());

    await page.getByRole('button', { name: 'Actualiser les informations' }).tap();
    await expect(page.getByText(/Actualisation demandée/)).toBeVisible();
    await app.heard(listen('Reprendre', 1));
    // New listens are recognised once the queue is empty: the first run does the update.
    await app.runJob();
    await app.runJob();
    await page.reload();

    await expect(page.getByText('4 écoutes')).toBeVisible();
    await expect(editor(page).getByLabel('Note')).toHaveValue('4.5');
    await expect(editor(page).getByLabel('Statut')).toHaveValue('to_discover');
    await expect(editor(page).getByRole('button', { name: /« mer »/ })).toBeVisible();
  },
);

test(
  'says that a rating was not saved without network',
  covers({
    'app-shell': ['Saisie hors ligne', "Message d'erreur"],
  }),
  async ({ app, page, context }) => {
    await openBand(app, page);
    app.expectedErrors.push(/ERR_INTERNET_DISCONNECTED/);
    await context.setOffline(true);

    await editor(page).getByLabel('Note').selectOption('5 sur 5');

    await expect(page.getByRole('alert')).toContainText('Modification non enregistrée.');
    await expect(editor(page).getByLabel('Note')).toHaveValue('');
  },
);

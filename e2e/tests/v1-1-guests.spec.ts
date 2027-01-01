import { expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const GUEST = 'Dora Quille';
const RAFIOT = 'Rafiot Sonore';

test(
  'keeps the guests of a track out of the library, until the user chooses them',
  covers({
    'music-library': ["Invité d'un morceau", 'Morceau retrouvé par son invité', 'Invité choisi'],
  }),
  async ({ app, page }) => {
    // The guest also belongs to the second band.
    await app.heard(listen('Reprendre', 10), listen('Escale 1', 20, RAFIOT));
    await app.runJob();
    await app.signIn('/constellation');
    await expect(page.getByText('2 groupes, 0 lien.')).toBeVisible();

    await app.goTo('Bibliothèque');
    await page.getByLabel('Rechercher').fill('dora');
    await expect(page.getByText('1 résultat')).toBeVisible();
    await page.getByRole('link', { name: 'Reprendre' }).tap();
    await expect(page.getByRole('link', { name: PHARES })).toBeVisible();
    await page.getByRole('link', { name: GUEST }).tap();
    await expect(page.getByRole('heading', { name: GUEST, level: 1 })).toBeVisible();
    await app.checkScreen();

    await page.getByLabel('Nouveau tag').fill('voix');
    await page.getByRole('button', { name: 'Ajouter' }).tap();
    await expect(page.getByRole('button', { name: /voix/ })).toBeVisible();
    await app.goTo('Constellation');
    await expect(page.getByText('3 groupes, 1 lien.')).toBeVisible();
    await app.goTo('Bibliothèque');
    await page.getByLabel('Rechercher').fill('dora');
    await expect(page.getByText('2 résultats')).toBeVisible();
  },
);

test(
  'shows a guest who is also heard on their own',
  covers({ 'music-library': ['Invité aussi écouté à son nom'] }),
  async ({ app, page }) => {
    await app.heard(listen('Reprendre', 10), listen('Lanterne', 20, GUEST));
    await app.runJob();
    await app.signIn('/constellation');

    await expect(page.getByText('2 groupes, 0 lien.')).toBeVisible();
  },
);

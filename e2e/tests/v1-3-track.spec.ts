import { type App, expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

async function openTrack(app: App, title: string) {
  await app.goTo('Bibliothèque');
  await app.page.getByLabel('Rechercher').fill(title);
  await app.choose('Type', 'Morceaux');
  await app.page.getByRole('link', { name: title, exact: true }).tap();
  await expect(app.page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
}

const albums = (app: App) => app.page.locator('a[href^="/albums/"]');
const musicians = (app: App) => app.page.locator('h2:text("Membres du groupe") + ul > li');

test(
  'a track leads to its album and to the musicians of that time',
  covers({
    'track-profile': [
      'Album connu',
      'Durée connue',
      "Autre édition de l'album",
      "Membres de l'époque",
      'Ancien membre',
      'Plusieurs artistes crédités',
    ],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Phare éteint', 10, PHARES), listen('Reprendre', 20, PHARES));
    await app.runJob();
    await app.signIn();

    // In 1991, when both were there.
    await openTrack(app, 'Phare éteint');
    await expect(page.getByRole('heading', { name: 'Membres du groupe en 1991' })).toBeVisible();
    await expect(musicians(app)).toHaveText([/^Ada Corail\s*chant$/, /^Bruno Écume\s*guitare$/]);
    await expect(page.getByText('3 min 02')).toBeVisible();
    await app.checkScreen();
    await albums(app).tap();
    await expect(page.getByRole('heading', { name: 'Grandes marées', level: 1 })).toBeVisible();

    // In 1996, one had left. The guest of this track is not a member.
    await openTrack(app, 'Reprendre');
    await expect(page.getByRole('heading', { name: 'Membres du groupe en 1996' })).toBeVisible();
    await expect(musicians(app)).toHaveText([/^Ada Corail/]);
    await page.getByRole('link', { name: 'Ada Corail' }).tap();
    await expect(page.getByRole('heading', { name: 'Ada Corail', level: 1 })).toBeVisible();
  },
);

test(
  'a track shows without its length when the source fails',
  covers({ 'track-profile': ['Durée inconnue'] }),
  async ({ app, page }) => {
    await app.heard(listen('Phare éteint', 10, PHARES));
    await app.runJob();
    await app.signIn();
    app.expectedErrors.push(/status of 502/);
    await app.control('failures', { musicbrainz: 503 });

    const failed = page.waitForResponse(/\/tracks$/);
    await openTrack(app, 'Phare éteint');
    await expect(albums(app)).toHaveText('Grandes marées');
    await expect(musicians(app)).toHaveCount(2);
    expect((await failed).status()).toBe(502);
    await expect(page.getByText(/\d min/)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  },
);

test(
  'a track follows the album chosen by the user',
  covers({ 'track-profile': ['Album corrigé', 'Plusieurs albums'] }),
  async ({ app, page }) => {
    await app.heard(listen('Phare éteint', 10, PHARES));
    await app.runJob();
    await app.signIn();
    await openTrack(app, 'Phare éteint');
    await albums(app).tap();
    await page.getByRole('link', { name: 'Ce n’est pas le bon album ?' }).tap();
    await page.getByLabel('Titre de l’album, artiste').fill('Phares');
    await page.getByRole('button', { name: 'Rechercher' }).tap();
    await page.getByRole('button', { name: 'Choisir « Second souffle »' }).tap();
    await expect(page.getByText('« Grandes marées » est remplacé par')).toBeVisible();

    await openTrack(app, 'Phare éteint');
    await expect(albums(app)).toHaveText('Second souffle');
    await expect(page.getByRole('heading', { name: 'Membres du groupe en 1996' })).toBeVisible();

    // The simulated sources give one album to each track.
    await page.route('**/api/library/track/*', async (route) => {
      const response = await route.fetch();
      const track = (await response.json()) as { albums: { id: string; name: string }[] };
      track.albums.push({ id: '00000000-0000-0000-0000-000000000000', name: 'Tempête en public' });
      await route.fulfill({ response, json: track });
    });
    await page.route('**/api/albums/00000000-*/tracks', (route) =>
      route.fulfill({ json: { tracks: [] } }),
    );
    await page.reload();
    await expect(albums(app)).toHaveText(['Second souffle', 'Tempête en public']);
    await app.checkScreen();
  },
);

test(
  'a track only names the musicians that the source knows',
  covers({ 'track-profile': ['Membre sans dates', 'Musiciens indéterminés'] }),
  async ({ app, page }) => {
    await app.heard(listen('Frappe', 10, 'Enclume Noire'), listen('Récif', 20, 'Ada Corail'));
    await app.runJob();
    await app.signIn();
    await openTrack(app, 'Frappe');
    await expect(musicians(app)).toHaveText(/^Élie Silex\s*basse · période inconnue$/);

    await openTrack(app, 'Récif');
    await expect(albums(app)).toHaveText('Seule en mer');
    await expect(page.getByText(/^Membres du groupe/)).toHaveCount(0);
  },
);

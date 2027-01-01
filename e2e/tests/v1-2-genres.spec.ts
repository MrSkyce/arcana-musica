import { expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const FORGE = 'Forge Boréale';
const ENCLUME = 'Enclume Noire';
const BROYEUR = "Broyeur d'Algues";
const RIRE = 'Rire Jaune';

test.beforeEach(async ({ app, page }) => {
  await app.heard(
    listen('Marée basse', 10),
    listen('Étincelle', 20, FORGE),
    listen('Frappe', 30, ENCLUME),
    listen('Laminaire', 40, BROYEUR),
    listen('Clown', 50, RIRE),
  );
  await app.runJob();
  await app.signIn('/bibliotheque');
  await app.choose('Type', 'Groupes');
  await expect(page.getByText('5 résultats')).toBeVisible();
});

test(
  'offers metal and its subfamilies, then the other families',
  covers({
    'app-shell': ['Familles de genres'],
    'music-library': ['Ordre des familles', 'Filtre par famille'],
    'genre-families': [
      'Genre de deux familles',
      'Genre inclassable',
      "Genre d'une sous-famille",
      'Genre de deux sous-familles',
      'Genres en -core',
    ],
  }),
  async ({ app, page }) => {
    await app.filter('Style').tap();
    await expect(page.getByRole('dialog').getByRole('listitem')).toHaveText([
      /^Tous/,
      'Tout le metal (3)',
      'Black metal (2)',
      'Folk, viking et pagan (1)',
      'Metalcore, deathcore et grindcore (1)',
      'Symphonique (1)',
      'Autres (1)',
      'Électronique (1)',
      'Folk et country (1)',
      'Rock (1)',
    ]);
    await app.checkScreen();
    await page.getByRole('button', { name: 'Fermer' }).tap();

    const shows = async (style: string, ...bands: string[]) => {
      await app.choose('Style', style);
      await expect(page.getByRole('main').getByRole('listitem')).toHaveText(
        bands.map((band) => new RegExp(`^${band}`)),
      );
    };
    await shows('Tout le metal (3)', BROYEUR, ENCLUME, FORGE);
    await shows('Black metal (2)', ENCLUME, FORGE);
    await shows('Symphonique (1)', FORGE);
    await shows('Folk et country (1)', FORGE);
    await shows('Metalcore, deathcore et grindcore (1)', BROYEUR);
    await shows('Autres (1)', RIRE);
    await shows('Rock (1)', PHARES);
  },
);

test(
  'chooses a genre of the family, and finds it again when coming back',
  covers({ 'music-library': ['Genre précis', 'Changement de famille'] }),
  async ({ app, page }) => {
    await expect(app.filter('Genre')).toHaveCount(0);
    await app.choose('Style', 'Black metal (2)');
    await app.choose('Genre', 'atmospheric black metal (1)');
    await expect(page.getByText('1 résultat')).toBeVisible();
    await app.checkScreen();

    await page.getByRole('link', { name: ENCLUME }).tap();
    await expect(page.getByRole('heading', { name: ENCLUME, level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page.getByText('1 résultat')).toBeVisible();

    await app.choose('Style', 'Tout le metal (3)');
    await expect(page.getByText('3 résultats')).toBeVisible();
    await expect(app.filter('Genre')).toHaveText(/^Genre ▾$/);
  },
);

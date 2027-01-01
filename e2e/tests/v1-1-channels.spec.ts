import { expect, listen, test } from './app';
import { covers } from './scenarios';

const BUREAU = 'Bureau des Brumes';
const CHANNEL = `${BUREAU} Official`;

test(
  'finds a band behind its official channel, unless it is its real name',
  covers({
    'metadata-enrichment': ["Chaîne d'un groupe", "Groupe dont c'est le vrai nom"],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Formulaire', 10, CHANNEL), listen('Tampon', 40, CHANNEL));
    await app.runJob();
    await app.signIn();

    await expect(page.getByText(/Non reconnue/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: BUREAU, exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: CHANNEL, exact: true })).toHaveCount(1);

    await page.getByRole('link', { name: BUREAU, exact: true }).tap();
    await expect(page.getByRole('heading', { name: BUREAU, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Formulaire' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Tampon' })).toHaveCount(0);
  },
);

test(
  'searches again what was imported before',
  covers({ 'metadata-enrichment': ['Écoutes déjà importées'] }),
  async ({ app, page }) => {
    await app.heard(listen('Formulaire', 10, CHANNEL), listen('Bruit de fond', 40, 'Personne'));
    await app.runJob();
    await app.control('previous-rules');
    await app.signIn();
    await expect(page.getByText(/Non reconnue/)).toHaveCount(2);

    await app.runJob();
    await page.reload();

    await expect(page.getByRole('link', { name: BUREAU, exact: true })).toBeVisible();
    await expect(page.getByText(/Non reconnue/)).toHaveCount(1);
  },
);

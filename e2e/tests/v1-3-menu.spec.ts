import { expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

test(
  'the menu tells the version, and changes its date with each release',
  covers({
    'app-shell': ['Consultation de la version', 'Nouvelle livraison du même numéro'],
  }),
  async ({ app, page }) => {
    await app.signIn();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await app.menu();
    const version = page.getByText(/^Version /);
    await expect(version).toHaveText(/^Version \d+\.\d+\.\d+ du \d+\S* \S+ \d{4} à \d\d:\d\d$/);
    const [number] = ((await version.textContent()) ?? '').split(' du ');
    await app.checkScreen();

    await app.control('publish', { name: 'index-next', released: '2031-03-02T14:05:00+01:00' });
    await app.open();
    await expect(page.locator('script[type=module]')).toHaveAttribute('src', /index-next/);
    await app.menu();
    await expect(version).toHaveText(`${String(number)} du 2 mars 2031 à 14:05`);
  },
);

test(
  'the menu tells how many updates wait, as long as it can',
  covers({
    'metadata-enrichment': ['Mises à jour en cours', 'Rien en attente', 'Nombre indisponible'],
  }),
  async ({ app, page }) => {
    await app.heard(listen('Marée basse', 10, PHARES));
    // The band is found, but not read yet.
    await app.runJob(1);
    await app.signIn();
    await app.menu();
    await expect(page.getByText(/^1 mise à jour en attente, environ 1 min\.$/)).toBeVisible();
    await app.checkScreen();
    await page.keyboard.press('Escape');

    await app.runJob();
    await app.menu();
    await expect(page.getByText('Tout est à jour.')).toBeVisible();
    await page.keyboard.press('Escape');

    await app.goOffline();
    await app.menu();
    await expect(page.getByText('Tout est à jour.')).toBeHidden();
    await expect(page.getByText(/^Version /)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  },
);

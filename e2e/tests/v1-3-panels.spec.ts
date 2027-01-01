import { expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

test.beforeEach(async ({ app }) => {
  await app.heard(
    listen('Marée basse', 10),
    listen('Étincelle', 20, 'Forge Boréale'),
    listen('Frappe', 30, 'Enclume Noire'),
  );
  await app.runJob();
  await app.signIn('/bibliotheque');
});

test(
  'the library shows its first results under the filters',
  covers({
    'app-shell': ['Choix dans un panneau', 'Choix actuel'],
    'music-library': ['Résultats visibles', 'Filtre actif repérable'],
  }),
  async ({ app, page }) => {
    const results = page.getByText(/^\d+ résultats?$/);
    const first = page.getByRole('main').getByRole('listitem').first();
    /** Above the bar of the sections, which hides the bottom of the page. */
    const isSeen = async () => {
      const bar = (await page.getByRole('navigation').boundingBox())?.y ?? 0;
      for (const shown of [results, first]) {
        const box = await shown.boundingBox();
        expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(bar);
      }
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    };
    await expect(first).toBeVisible();
    await isSeen();
    await app.checkScreen();

    await expect(app.filter('Type')).toHaveText('Type ▾');
    await app.choose('Type', 'Groupes');
    await expect(results).toHaveText('3 résultats');
    await expect(app.filter('Type')).toHaveText('Type : Groupes ▾');
    await app.choose('Statut', 'Écouté');
    await app.choose('Style', 'Black metal (2)');
    await app.choose('Genre', 'atmospheric black metal (1)');
    await expect(results).toHaveText('1 résultat');
    await isSeen();
    await app.checkScreen();

    await app.filter('Type').tap();
    const chosen = page.getByRole('dialog').locator('[aria-current=true]');
    await expect(chosen).toHaveText('Groupes✓');
    await app.checkScreen();
    await page.getByRole('button', { name: 'Tous' }).tap();
    await expect(app.filter('Type')).toHaveText('Type ▾');
  },
);

test(
  'leaves a panel without any choice, and finds its place again',
  covers({ 'app-shell': ['Fermeture du panneau sans choix'] }),
  async ({ app, page }) => {
    const panel = page.getByRole('dialog', { name: 'Statut' });
    const status = app.filter('Statut');
    for (const leave of [
      () => page.getByRole('button', { name: 'Fermer' }).tap(),
      () => page.keyboard.press('Escape'),
      () => page.touchscreen.tap(180, 40),
    ]) {
      await status.tap();
      await expect(panel).toBeVisible();
      await leave();
      await expect(panel).toBeHidden();
      await expect(status).toBeFocused();
      await expect(status).toHaveText('Statut ▾');
    }

    // With the keyboard only.
    await page.keyboard.press('Enter');
    await expect(panel.getByRole('button', { name: 'Tous' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(status).toHaveText('Statut : À découvrir ▾');
    await expect(status).toBeFocused();
  },
);

test(
  'searches a genre of a large family',
  covers({ 'app-shell': ["Recherche d'un genre précis"] }),
  async ({ app, page }) => {
    const names = Array.from({ length: 30 }, (_, index) => `rock inventé ${String(index + 1)}`);
    await page.route('**/api/genres', async (route) => {
      const response = await route.fetch();
      const sorting = (await response.json()) as { genres: Record<string, string[]> };
      for (const name of names) sorting.genres[name] = ['rock'];
      await route.fulfill({ response, json: sorting });
    });
    await page.route('**/api/library', async (route) => {
      const response = await route.fetch();
      const library = (await response.json()) as { items: { name: string; genres: string[] }[] };
      for (const item of library.items) if (item.name === PHARES) item.genres.push(...names);
      await route.fulfill({ response, json: library });
    });
    await page.reload();
    await app.choose('Style', 'Rock (1)');
    await app.filter('Genre').tap();
    const panel = page.getByRole('dialog', { name: 'Genre' });
    await expect(panel.getByLabel('Rechercher un genre')).not.toBeFocused();
    await app.checkScreen();
    await panel.getByLabel('Rechercher un genre').fill('INVENTE 27');
    await expect(panel.getByRole('listitem')).toHaveText(['rock inventé 27 (1)']);
    await panel.getByRole('listitem').tap();
    await expect(app.filter('Genre')).toHaveText('Genre : rock inventé 27 ▾');
    await expect(page.getByText('1 résultat')).toBeVisible();
  },
);

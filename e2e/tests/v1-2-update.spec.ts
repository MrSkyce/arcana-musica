import type { Page } from '@playwright/test';

import { type App, expect, listen, PHARES, test } from './app';
import { covers } from './scenarios';

const script = (page: Page) => page.locator('script[type=module]');

/** Uses the copy of the application that is on the device, as from the second visit. */
async function install(app: App, page: Page) {
  await app.heard(listen('Marée basse', 10));
  await app.runJob();
  await app.signIn();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

/** The test browser never hides its page: only the event is simulated. */
const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

const installed = (page: Page, name: string) =>
  page.waitForFunction(
    async (script) => (await caches.match(`/assets/${script}.js`)) !== undefined,
    name,
  );

test(
  'shows a new version by itself, on the same screen with the same filters',
  covers({
    'app-shell': ["Nouvelle version à l'ouverture", "Retour dans l'application"],
  }),
  async ({ app, page }) => {
    await install(app, page);

    await app.control('publish', { name: 'index-second' });
    await app.open('/constellation');
    await expect(script(page)).toHaveAttribute('src', /index-second/);
    await expect(page.getByRole('heading', { name: 'Constellation' })).toBeVisible();

    await app.goTo('Bibliothèque');
    await app.choose('Style', 'Rock (1)');
    await app.filter('Genre').tap();
    await page.getByRole('dialog').getByRole('listitem').nth(1).tap();
    const address = page.url();
    expect(address).toContain('genre=');
    await app.control('publish', { name: 'index-third' });
    await comeBack(page);
    await expect(script(page)).toHaveAttribute('src', /index-third/);
    expect(page.url()).toBe(address);
    await expect(app.filter('Style')).toContainText('Style : Rock');
    await expect(page.getByRole('link', { name: PHARES })).toBeVisible();
  },
);

for (const [device, slowdown] of [
  ['fast', 1],
  ['slow', 8],
] as const) {
  test(
    `shows the new version when it arrives while the application opens, on a ${device} device`,
    covers({
      'app-shell': ["Nouvelle version à l'ouverture"],
    }),
    async ({ app, page, context }) => {
      await install(app, page);
      const browser = await context.newCDPSession(page);
      let old = 'first';

      // The browser holds the new version back, or shows it too early, only at some moments.
      for (const moment of [20, 40, 80]) {
        const name = `index-after-${String(moment)}`;
        // Typing keeps the page that closes from being updated first.
        await app.open('/bibliotheque');
        await page.getByRole('searchbox').focus();
        await app.control('publish', { name });
        await comeBack(page);
        await browser.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
        await page.waitForTimeout(moment);
        await app.open('/constellation');
        await expect(script(page), `${name}, not ${old}`).toHaveAttribute('src', new RegExp(name), {
          timeout: 15_000,
        });
        await browser.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        // Each version is freed by a reload, at most once a minute.
        await page.evaluate(() => {
          sessionStorage.clear();
        });
        old = name;
      }
    },
  );
}

test(
  'does not interrupt what the user writes or chooses',
  covers({
    'app-shell': ['Saisie en cours', 'Choix non enregistré'],
  }),
  async ({ app, page }) => {
    await install(app, page);
    await app.goTo('Bibliothèque');
    const search = page.getByRole('searchbox');
    await search.fill('phar');

    await app.control('publish', { name: 'index-second' });
    await comeBack(page);
    await installed(page, 'index-second');
    // Longer than the pause that follows any action.
    await page.waitForTimeout(3000);
    await expect(script(page)).not.toHaveAttribute('src', /index-second/);
    await search.pressSequentially('es');
    await search.blur();
    await expect(script(page)).toHaveAttribute('src', /index-second/);
    await expect(search).toHaveValue('phares');

    await app.menu();
    await page.getByRole('link', { name: 'Ranger les genres' }).tap();
    await page.getByLabel('Rechercher un genre').fill('trip');
    await page.getByRole('button', { name: 'Ranger « trip hop »' }).tap();
    await page.getByLabel('Doom, gothic et sludge').check();
    await app.control('publish', { name: 'index-third' });
    await comeBack(page);
    await installed(page, 'index-third');
    await page.waitForTimeout(3000);
    await expect(script(page)).not.toHaveAttribute('src', /index-third/);
    await expect(page.getByLabel('Doom, gothic et sludge')).toBeChecked();
    await page.getByRole('button', { name: 'Enregistrer' }).tap();
    await expect(script(page)).toHaveAttribute('src', /index-third/);
  },
);

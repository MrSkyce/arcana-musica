import { expect, test } from './app';
import { covers } from './scenarios';

test(
  'signs in, then opens the page that was asked',
  covers({
    'user-access': ['Visiteur non connecté', 'Connexion réussie'],
  }),
  async ({ app, page }) => {
    await app.open('/constellation');
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await app.checkScreen();
    const request = page.waitForRequest(/oauth2\/authorize/);

    // The password and the code are typed at Cognito, which is simulated here.
    await page.getByRole('button', { name: 'Se connecter' }).tap();

    await expect(page.getByRole('heading', { name: 'Constellation' })).toBeVisible();
    // The sign-in page is in French, and the address keeps no code.
    expect(new URL((await request).url()).searchParams.get('lang')).toBe('fr');
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/constellation');
  },
);

test(
  'shows the four sections',
  covers({
    'app-shell': ['Petit écran'],
  }),
  async ({ app }) => {
    await app.signIn();
    for (const section of ['Bibliothèque', 'Constellation', 'Découverte', 'Écoutes'] as const) {
      await app.goTo(section);
      await app.checkScreen();
    }
  },
);

test(
  'stays signed in after a reload, until the session ends',
  covers({
    'user-access': ["Retour dans l'application", 'Appel sans session'],
  }),
  async ({ app, page }) => {
    await app.signIn();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Écoutes' })).toBeVisible();

    app.expectedErrors.push(/401/);
    await app.control('end-sessions');
    await page.reload();

    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
  },
);

test(
  'signs out from the menu, and forgets the session',
  covers({
    'user-access': ['Déconnexion'],
  }),
  async ({ app, page }) => {
    await app.signIn();
    expect((await app.control('state')).sessions).toBe(1);

    // The sign-in button already shows before the browser leaves for the sign-out page.
    const back = page.waitForRequest(/\/logout\?/).then(() => page.waitForEvent('load'));
    await app.menu();
    await page.getByRole('button', { name: 'Se déconnecter' }).tap();
    await back;

    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
    expect((await app.control('state')).sessions).toBe(0);
    const kept = await page.evaluate(() => Object.keys(localStorage));
    expect(kept.filter((key) => key.startsWith('oidc.user'))).toEqual([]);
  },
);

test(
  'opens without network, and says so',
  covers({
    'app-shell': ['Ouverture hors ligne'],
  }),
  async ({ app, page, context }) => {
    await app.signIn();
    // From its second visit, the application is served by the device.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    // Leaving while the configuration is being stored would lose it.
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(async () => (await caches.match('/config.json')) !== undefined);
    app.expectedErrors.push(/ERR_INTERNET_DISCONNECTED/);
    await context.setOffline(true);

    await app.open('/bibliotheque');

    await expect(page.getByRole('heading', { name: 'Bibliothèque' })).toBeVisible();
    await expect(page.getByText('Pas de réseau')).toBeVisible();
    await app.checkScreen();
  },
);

test(
  'can be installed on the home screen',
  covers({
    'app-shell': ["Lancement depuis l'écran d'accueil"],
  }),
  async ({ app, page, context }) => {
    await app.signIn();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    const session = await context.newCDPSession(page);

    const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');

    const manifest = JSON.parse((await session.send('Page.getAppManifest')).data ?? '{}') as {
      display?: string;
    };
    expect(manifest.display).toBe('standalone');
    // Tests run in a private window, which can never install anything.
    expect(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito')).toEqual([]);
  },
);

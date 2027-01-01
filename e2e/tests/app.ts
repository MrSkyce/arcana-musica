import { type ChildProcess, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { test as base, expect, type Page } from '@playwright/test';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SMALLEST_TARGET = 44;

export { expect };

export interface Listen {
  artist: string;
  title: string;
  /** Unix timestamp, in seconds. */
  listenedAt: number;
}

export const PHARES = 'Les Phares Imaginaires';
export const now = () => Math.floor(Date.now() / 1000);

export const listen = (title: string, minutesAgo = 60, artist = PHARES): Listen => ({
  artist,
  title,
  listenedAt: now() - minutesAgo * 60,
});

interface Server {
  site: string;
  control: string;
}

/** What the tests do often, and the checks that apply to every screen. */
export class App {
  /** Messages of the browser that a test expects, such as a refused request. */
  readonly expectedErrors: RegExp[] = [];

  constructor(
    readonly page: Page,
    private readonly server: Server,
  ) {}

  async open(path = '/ecoutes') {
    await this.page.goto(`${this.server.site}${path}`);
  }

  async signIn(path = '/ecoutes') {
    await this.open(path);
    await this.page.getByRole('button', { name: 'Se connecter' }).tap();
    await expect(this.page.getByRole('navigation')).toBeVisible();
  }

  async goTo(section: 'Écoutes' | 'Bibliothèque' | 'Constellation' | 'Découverte') {
    await this.page.getByRole('navigation').getByRole('link', { name: section, exact: true }).tap();
    await expect(this.page.getByRole('heading', { name: section, level: 1 })).toBeVisible();
  }

  /** The button of a filter: it also tells the current choice. */
  filter(label: string) {
    const name = label.replace(/[()]/g, '\\$&');
    return this.page.getByRole('button', { name: new RegExp(`^${name}( :.*)?$`) });
  }

  async choose(label: string, choice: string) {
    await this.filter(label).tap();
    const panel = this.page.getByRole('dialog');
    await panel.getByRole('button', { name: choice, exact: true }).tap();
    await expect(panel).toBeHidden();
  }

  async menu() {
    await this.page.getByRole('button', { name: 'Menu' }).tap();
  }

  /** Cuts the network. The browser reports what it was loading, such as a new version. */
  async goOffline() {
    this.expectedErrors.push(
      /ERR_INTERNET_DISCONNECTED/,
      /^An unknown error occurred when fetching the script\.$/,
    );
    await this.page.context().setOffline(true);
  }

  async control(
    action: string,
    body: unknown = {},
  ): Promise<{ errors: string[]; sessions: number }> {
    const response = await fetch(`${this.server.control}/${action}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    expect(response.ok, `control ${action}`).toBe(true);
    return (await response.json()) as { errors: string[]; sessions: number };
  }

  /** Records listens in the simulated ListenBrainz account. */
  async heard(...listens: Listen[]) {
    await this.control('listens', { listens });
  }

  /** Runs the hourly job, then all its tasks or only the first ones. */
  async runJob(tasks?: number) {
    await this.control('job', { tasks });
  }

  /** Runs an action, and waits until what it changes is saved. */
  async saving(action: () => Promise<unknown>) {
    const saved = this.page.waitForResponse(
      (response) => response.request().method() === 'PATCH' && response.ok(),
    );
    await action();
    await saved;
  }

  /** The screen fits in 360 px, and a finger can use everything it shows. */
  async checkScreen() {
    const problems = await this.page.evaluate((smallest) => {
      const found: string[] = [];
      const width = document.documentElement.scrollWidth;
      if (width > window.innerWidth) found.push(`page too wide: ${String(width)} px`);
      const targets =
        'a, button, select, summary, input:not([type=checkbox], [type=radio]), .choice';
      for (const element of document.querySelectorAll<HTMLElement>(targets)) {
        if (!element.checkVisibility()) continue;
        const box = element.getBoundingClientRect();
        const name = element.ariaLabel ?? element.textContent.trim();
        const size = `${String(Math.round(box.width))} × ${String(Math.round(box.height))}`;
        if (box.height < smallest || box.width < 24) found.push(`too small: ${name} (${size})`);
        // A label squeezed into a column, or a stretched button.
        const plain = element.matches('button:not(.album, .plain)');
        if (plain && box.height > 2 * smallest) found.push(`out of shape: ${name} (${size})`);
      }
      return found;
    }, SMALLEST_TARGET);
    expect(problems, new URL(this.page.url()).pathname).toEqual([]);
  }
}

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function start(port: number): Promise<ChildProcess> {
  // Not through "uv run": stopping it would leave the server behind.
  const server = spawn(`${ROOT}/.venv/bin/python`, ['e2e/server/main.py', String(port)], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    server.stdout.once('data', () => {
      resolve();
    });
    server.once('error', reject);
    server.once('exit', (code) => {
      reject(new Error(`The simulated server stopped (${String(code)}). Run "uv sync" first?`));
    });
  });
  return server;
}

export const test = base.extend<{ app: App }, { server: Server }>({
  server: [
    // Playwright requires this form when nothing is used.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, { parallelIndex }) => {
      const port = 4300 + 2 * parallelIndex;
      const server = await start(port);
      await use({
        site: `http://localhost:${String(port)}`,
        control: `http://localhost:${String(port + 1)}/control`,
      });
      server.kill();
    },
    { scope: 'worker' },
  ],

  app: async ({ page, context, server }, use) => {
    const app = new App(page, server);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(String(error)));
    await context.route('https://coverartarchive.org/**', (route) =>
      route.fulfill({
        contentType: 'image/png',
        headers: { 'access-control-allow-origin': '*' },
        body: PIXEL,
      }),
    );
    await app.control('reset');

    await use(app);

    // A broken security policy only shows here.
    const unexpected = errors.filter(
      (text) => !app.expectedErrors.some((known) => known.test(text)),
    );
    expect(unexpected, 'errors in the browser').toEqual([]);
    expect((await app.control('state')).errors, 'errors in the server').toEqual([]);
  },
});

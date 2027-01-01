import { listen, test } from './app';
const rate = Number(process.env.RATE);
for (let n = 0; n < Number(process.env.RUNS); n++)
  test(`race ${String(n)}`, async ({ app, page, context }) => {
    test.setTimeout(100_000);
    await app.heard(listen('Marée basse', 10)); await app.runJob(); await app.signIn();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const browser = await context.newCDPSession(page);
    const log: string[] = []; let t0 = 0;
    page.on('framenavigated', (f) => log.push(`${String(Date.now() - t0)} nav ${new URL(f.url()).pathname}`));
    await page.addInitScript(() => {
      const say = (x: string) => { console.log('ZZ ' + x); };
      const set = sessionStorage.setItem.bind(sessionStorage);
      Storage.prototype.setItem = function (k, v) { if (k.startsWith('update-')) say('rescue ' + k); set(k, v); };
      navigator.serviceWorker.addEventListener('controllerchange', () => { say('controllerchange'); });
    });
    page.on('console', (m) => { if (m.text().startsWith('ZZ')) log.push(`${String(Date.now() - t0)} ${m.text()}`); });
    for (const moment of [25, 35, 40, 45, 55, 70, 100, 150]) {
      const name = `index-after-${String(moment)}`;
      await app.open('/bibliotheque'); await page.getByRole('searchbox').focus();
      await app.control('publish', { name }); t0 = Date.now(); log.length = 0;
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await browser.send('Emulation.setCPUThrottlingRate', { rate });
      await page.waitForTimeout(moment); try { await page.goto(new URL('/constellation', page.url()).href, { timeout: 6000 }); } catch { console.log('ZHUNG', moment); const t = Date.now(); await page.goto(new URL('/constellation', page.url()).href, { timeout: 20_000 }).then(() => { console.log('ZAGAIN ok', Date.now() - t); }, () => { console.log('ZAGAIN hung'); }); }
      try { await page.locator(`script[src*="${name}"]`).waitFor({ state: 'attached', timeout: 12_000 }); console.log('ZOK', moment, Date.now() - t0); }
      catch {
        const state = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { i: r?.installing?.state, w: r?.waiting?.state, a: r?.active?.state, c: navigator.serviceWorker.controller?.state, same: navigator.serviceWorker.controller === r?.active, s: { ...sessionStorage }, caches: (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((q) => q.url).filter((u) => u.includes('/index-'))))).flat(), idx: (await (await fetch('/index.html')).text()).match(/index-[\w-]+\.js/)?.[0], now: Date.now() }; });
        console.log('ZFAIL', moment, JSON.stringify(state), log.join(' | '));
        await browser.send('Emulation.setCPUThrottlingRate', { rate: 1 }); return;
      }
      await browser.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await page.evaluate(() => { sessionStorage.clear(); });
    }
  });

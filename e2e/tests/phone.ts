import type { CDPSession, Page } from '@playwright/test';

/**
 * Speed of a mid-range phone, on the scale of the Lighthouse "BenchmarkIndex", which places these
 * phones between 125 and 800, and computers above 1,000.
 * https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md
 */
const PHONE_SPEED = 800;

/** Measures the speed of this machine: how fast it builds strings and copies arrays. */
const machineSpeed = (page: Page) =>
  page.evaluate(() => {
    const perSecond = (work: () => void) => {
      const start = performance.now();
      let count = 0;
      while (performance.now() - start < 300) {
        for (let turn = 0; turn < 10; turn++) work();
        count += 10;
      }
      return (count * 1000) / (performance.now() - start);
    };
    const strings = perSecond(() => {
      let text = '';
      for (let index = 0; index < 10_000; index++) text += 'a';
      if (text.length === 1) throw new Error('Never happens: keeps the loop from being removed');
    });
    let from = Array.from({ length: 100_000 }, (_, index) => index);
    let to = [...from];
    const copies = perSecond(() => {
      for (let index = 0; index < from.length; index++) to[index] = from[index] ?? 0;
      [from, to] = [to, from];
    });
    return (strings + copies) / 20;
  });

/**
 * Slows the browser down to the speed of a mid-range phone, whatever the machine. A fixed rate would
 * make a slower phone out of a slower machine: those of GitHub differ by half from one another.
 */
export async function slowDownToPhone(page: Page, session: CDPSession) {
  const speed = await machineSpeed(page);
  const rate = Math.max(1, speed / PHONE_SPEED);
  await session.send('Emulation.setCPUThrottlingRate', { rate });
  return `machine speed ${speed.toFixed(0)}, slowed down ${rate.toFixed(1)} times`;
}

import { isBusy } from './busy';

/** Leaving a field is often followed by a touch on a button. */
const QUIET_TIME = 2000;
const RETRY_TIME = 500;
const TEXT_FIELD = 'textarea, input:not([type=checkbox], [type=radio], [type=file])';

/**
 * Installs the application on the device, then each new version as soon as there is one.
 * The browser alone would keep the old version until every window is closed.
 */
export function keepUpToDate(reload = () => window.location.reload()) {
  // Typed as always there, but missing outside a secure page.
  const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined;
  if (!worker) return;

  let lastAction = -Infinity;
  for (const action of ['pointerdown', 'keydown']) {
    window.addEventListener(
      action,
      () => {
        lastAction = performance.now();
      },
      { capture: true, passive: true },
    );
  }

  const isFree = () =>
    document.readyState === 'complete' &&
    performance.now() - lastAction >= QUIET_TIME &&
    !isBusy() &&
    !document.activeElement?.matches(TEXT_FIELD);

  let registration: ServiceWorkerRegistration | undefined;

  /**
   * A new version waits for this signal. Taking over by itself, it could stop the old version
   * while this one still gives a page its files: the page would stay empty.
   */
  setInterval(() => {
    if (registration?.waiting && isFree())
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }, RETRY_TIME);

  function reloadWhenFree() {
    if (isFree()) reload();
    else setTimeout(reloadWhenFree, RETRY_TIME);
  }

  // The new version has taken over, but this page still runs the old one.
  worker.addEventListener('controllerchange', reloadWhenFree, { once: true });

  async function check(container: ServiceWorkerContainer) {
    try {
      registration = await container.register('/sw.js');
      await registration.update();
    } catch {
      // Without network, it will be for the next time.
    }
  }

  void check(worker);
  window.addEventListener('focus', () => void check(worker));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check(worker);
  });
}

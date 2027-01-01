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

  function reloadWhenFree() {
    const acting = performance.now() - lastAction < QUIET_TIME;
    if (acting || isBusy() || document.activeElement?.matches(TEXT_FIELD)) {
      setTimeout(reloadWhenFree, RETRY_TIME);
    } else {
      reload();
    }
  }

  // The new version is installed, but this page still runs the old one.
  worker.addEventListener('controllerchange', reloadWhenFree, { once: true });

  // Without network, it will be for the next time.
  const check = () =>
    worker
      .register('/sw.js')
      .then((registration) => registration.update())
      .catch(() => undefined);

  void check();
  window.addEventListener('focus', () => void check());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
}

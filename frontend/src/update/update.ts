import { isBusy } from './busy';

/** Leaving a field is often followed by a touch on a button. */
const QUIET_TIME = 2000;
const RETRY_TIME = 500;
/** A new version takes over in well under a second, unless the browser holds it back. */
const PATIENCE = 2000;
/** One is enough, but the browser may still give the old page once more. */
const MOST_RESCUES = 3;
const RESCUE_INTERVAL = 60_000;
const RESCUES = 'update-rescues';
const TEXT_FIELD = 'textarea, input:not([type=checkbox], [type=radio], [type=file])';

/** The device may already hold a newer version than the one that is running. */
async function isOutdated() {
  const script = document.querySelector('script[type=module]')?.getAttribute('src');
  if (!script) return false;
  const response = await fetch('/index.html');
  return response.ok && !(await response.text()).includes(script);
}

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

  let rescued = false;

  /** When the signal above does not come. Never in a loop, should the reload change nothing. */
  function rescue() {
    const since = Date.now() - RESCUE_INTERVAL;
    const recent = (sessionStorage.getItem(RESCUES) ?? '').split(' ').filter((t) => +t > since);
    if (rescued || recent.length >= MOST_RESCUES) return;
    rescued = true;
    sessionStorage.setItem(RESCUES, [...recent, Date.now()].join(' '));
    reloadWhenFree();
  }

  // On a slow device, the new version may take over before this script listens.
  if (worker.controller) {
    isOutdated().then(
      (outdated) => {
        if (outdated) rescue();
      },
      () => undefined,
    );
  }

  /**
   * When the application opens while a new version installs, Chrome may hold this version back
   * for 5 to 10 minutes. Loading the page again frees it.
   *
   * The page looks by itself: on a slow device, it may miss the events that would tell it.
   */
  let held: ServiceWorker | null = null;
  setInterval(() => {
    worker.getRegistration().then(
      (registration) => {
        const waiting = registration?.waiting ?? null;
        if (waiting && waiting === held) rescue();
        held = waiting;
      },
      () => undefined,
    );
  }, PATIENCE);

  async function check(container: ServiceWorkerContainer) {
    try {
      const registration = await container.register('/sw.js');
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

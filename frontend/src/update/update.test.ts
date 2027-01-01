import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { useUnsaved, whileBusy } from './busy';
import { keepUpToDate } from './update';

const registration = {
  update: vi.fn(() => Promise.resolve()),
  waiting: null as object | null,
};
const worker = Object.assign(new EventTarget(), {
  controller: null as object | null,
  register: vi.fn(() => Promise.resolve(registration)),
  getRegistration: vi.fn(() => Promise.resolve(registration)),
});
const reload = vi.fn();
const newVersion = () => worker.dispatchEvent(new Event('controllerchange'));

/** The page runs one version, and the device holds another one, or the same. */
function runs(script: string, held: string) {
  worker.controller = {};
  const tag = document.body.appendChild(document.createElement('script'));
  tag.type = 'module';
  tag.setAttribute('src', script);
  const page = `<script type="module" src="${held}"></script>`;
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(page))),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  sessionStorage.clear();
  worker.controller = null;
  registration.waiting = null;
  Object.defineProperty(navigator, 'serviceWorker', { value: worker, configurable: true });
  keepUpToDate(reload);
});

afterEach(() => {
  // Each test starts the watch again: the one before must be over.
  document.body.replaceChildren();
  newVersion();
  vi.advanceTimersByTime(10_000);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

test('looks for a new version when it opens, and each time the user comes back', async () => {
  await vi.advanceTimersByTimeAsync(0);
  expect(registration.update).toHaveBeenCalledTimes(1);

  const before = registration.update.mock.calls.length;
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(0);
  expect(registration.update.mock.calls.length).toBeGreaterThan(before);
  expect(reload).not.toHaveBeenCalled();
});

test('shows a new version at once when nothing is in progress', () => {
  newVersion();
  expect(reload).toHaveBeenCalledTimes(1);
});

test('waits until the user has left the field', () => {
  const field = document.body.appendChild(document.createElement('input'));
  field.focus();
  newVersion();
  vi.advanceTimersByTime(60_000);
  expect(reload).not.toHaveBeenCalled();

  field.blur();
  vi.advanceTimersByTime(500);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('does not wait for a box that was ticked', () => {
  const box = document.body.appendChild(document.createElement('input'));
  box.type = 'checkbox';
  box.focus();
  newVersion();
  expect(reload).toHaveBeenCalledTimes(1);
});

test('leaves time for the action that follows a touch', () => {
  window.dispatchEvent(new Event('pointerdown'));
  newVersion();
  vi.advanceTimersByTime(1500);
  expect(reload).not.toHaveBeenCalled();

  vi.advanceTimersByTime(1000);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('waits for the end of a request, even when it fails', async () => {
  let fail: (reason: Error) => void = () => undefined;
  const work = whileBusy(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  newVersion();
  vi.advanceTimersByTime(60_000);
  expect(reload).not.toHaveBeenCalled();

  fail(new Error('offline'));
  await expect(work).rejects.toThrow('offline');
  vi.advanceTimersByTime(500);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('waits while a screen holds an unsaved choice', () => {
  const { rerender, unmount } = renderHook(({ unsaved }) => useUnsaved(unsaved), {
    initialProps: { unsaved: false },
  });
  rerender({ unsaved: true });
  newVersion();
  vi.advanceTimersByTime(60_000);
  expect(reload).not.toHaveBeenCalled();

  unmount();
  vi.advanceTimersByTime(500);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('shows the version that took over before the page could listen', async () => {
  runs('/assets/old.js', '/assets/new.js');
  keepUpToDate(reload);
  await vi.advanceTimersByTimeAsync(0);
  expect(reload).toHaveBeenCalledTimes(1);

  // The browser gives the old page again and again: no endless loop.
  for (let page = 0; page < 5; page++) {
    keepUpToDate(reload);
    await vi.advanceTimersByTimeAsync(1000);
  }
  expect(reload).toHaveBeenCalledTimes(3);
});

test('stays as it is when it already runs the version of the device', async () => {
  runs('/assets/new.js', '/assets/new.js');
  keepUpToDate(reload);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(reload).not.toHaveBeenCalled();
});

test('frees a new version that the browser holds back', async () => {
  await vi.advanceTimersByTimeAsync(20_000);
  expect(reload).not.toHaveBeenCalled();

  // No event tells it: a slow page may have missed them.
  registration.waiting = {};
  await vi.advanceTimersByTimeAsync(2000);
  expect(reload).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2000);
  expect(reload).toHaveBeenCalledTimes(1);

  // Once for each page.
  await vi.advanceTimersByTimeAsync(120_000);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('lets a new version take over by itself', async () => {
  registration.waiting = {};
  await vi.advanceTimersByTimeAsync(2000);
  registration.waiting = null;
  await vi.advanceTimersByTimeAsync(2000);
  registration.waiting = {};
  await vi.advanceTimersByTimeAsync(2000);
  registration.waiting = null;
  await vi.advanceTimersByTimeAsync(10_000);
  expect(reload).not.toHaveBeenCalled();
});

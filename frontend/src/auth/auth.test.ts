import { beforeEach, expect, test, vi } from 'vitest';

import { createAuth } from './auth';

const CONFIG = { loginUrl: 'https://login.example.com', clientId: 'client-1' };
const STORAGE_KEY = `oidc.user:${CONFIG.loginUrl}:${CONFIG.clientId}`;
const fetchMock = vi.fn<typeof fetch>();

function saveSession(expiresInSeconds: number) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      access_token: 'old-token',
      refresh_token: 'refresh-token',
      token_type: 'Bearer',
      scope: 'openid',
      profile: { sub: 'user-1' },
      expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    }),
  );
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

test('there is no session on a new device', async () => {
  const auth = createAuth(CONFIG);

  expect(await auth.restore()).toBe(false);
  expect(await auth.getAccessToken()).toBeNull();
});

test('a valid token is reused', async () => {
  saveSession(3600);
  const auth = createAuth(CONFIG);

  expect(await auth.restore()).toBe(true);
  expect(await auth.getAccessToken()).toBe('old-token');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('an expired token is renewed once for simultaneous requests', async () => {
  saveSession(-60);
  fetchMock.mockResolvedValue(
    Response.json({ access_token: 'new-token', token_type: 'Bearer', expires_in: 3600 }),
  );
  const auth = createAuth(CONFIG);

  const tokens = await Promise.all([auth.getAccessToken(), auth.getAccessToken()]);

  expect(tokens).toEqual(['new-token', 'new-token']);
  expect(fetchMock).toHaveBeenCalledOnce();
});

test('a refused renewal ends the session', async () => {
  saveSession(-60);
  fetchMock.mockResolvedValue(Response.json({ error: 'invalid_grant' }, { status: 400 }));
  const auth = createAuth(CONFIG);

  expect(await auth.getAccessToken()).toBeNull();
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});

test('losing the network does not end the session', async () => {
  saveSession(-60);
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
  const auth = createAuth(CONFIG);

  await expect(auth.getAccessToken()).rejects.toThrow();
  expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
});

test('a failed return from the sign-in page is cleaned up', async () => {
  window.history.replaceState(null, '', '/?error=access_denied&state=unknown');
  const auth = createAuth(CONFIG);

  expect(await auth.restore()).toBe(false);
  expect(window.location.search).toBe('');
});

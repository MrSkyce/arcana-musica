import { beforeEach, expect, test, vi } from 'vitest';

import type { Auth } from '../auth/auth';
import { createApiClient } from './client';

const fetchMock = vi.fn<typeof fetch>();
const forget = vi.fn(() => Promise.resolve());
const onSignedOut = vi.fn();

function client(getAccessToken: Auth['getAccessToken'] = () => Promise.resolve('token')) {
  const auth = { getAccessToken, forget } as unknown as Auth;
  return createApiClient(auth, onSignedOut);
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

test('sends the access token', async () => {
  fetchMock.mockResolvedValue(Response.json({ id: 'user-1' }));

  expect(await client().get('/api/me')).toEqual({ id: 'user-1' });
  expect(fetchMock).toHaveBeenCalledWith('/api/me', {
    headers: { authorization: 'Bearer token' },
  });
});

test.each([
  [401, 'signed-out'],
  [429, 'too-many-requests'],
  [500, 'server'],
])('reports status %i as %s', async (status, kind) => {
  fetchMock.mockResolvedValue(new Response(null, { status }));

  await expect(client().get('/api/me')).rejects.toMatchObject({ kind });
  expect(onSignedOut).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
});

test('reports a missing network, also while renewing the session', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
  const renewing = client(() => Promise.reject(new TypeError('Failed to fetch')));

  await expect(client().get('/api/me')).rejects.toMatchObject({ kind: 'offline' });
  await expect(renewing.get('/api/me')).rejects.toMatchObject({ kind: 'offline' });
  expect(forget).not.toHaveBeenCalled();
});

test('sends nothing once the session is over', async () => {
  await expect(client(() => Promise.resolve(null)).get('/api/me')).rejects.toMatchObject({
    kind: 'signed-out',
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

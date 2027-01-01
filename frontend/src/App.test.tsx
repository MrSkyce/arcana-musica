import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';

import { App } from './App';
import type { Auth } from './auth/auth';

const fetchMock = vi.fn<typeof fetch>();

function fakeAuth(overrides: Partial<Auth> = {}): Auth {
  return {
    restore: () => Promise.resolve(true),
    signIn: vi.fn(() => Promise.resolve()),
    signOut: vi.fn(() => Promise.resolve()),
    getAccessToken: () => Promise.resolve('token'),
    forget: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
}

beforeEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  fetchMock.mockReset().mockImplementation((input) => {
    const path = input as string;
    if (path === '/api/sync') {
      const status = {
        running: false,
        succeededAt: null,
        error: null,
        historyComplete: false,
      };
      return Promise.resolve(Response.json(status));
    }
    return Promise.resolve(
      Response.json({
        id: 'user-1',
        listens: [],
        next: null,
        items: [],
        families: [],
        genres: {},
        changed: [],
        nodes: [],
        links: [],
        artists: [],
        releases: [],
      }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  setOnline(true);
});

test('a visitor only sees the sign-in screen', async () => {
  const auth = fakeAuth({ restore: () => Promise.resolve(false) });
  render(<App auth={auth} />);

  await userEvent.click(await screen.findByRole('button', { name: 'Se connecter' }));

  expect(auth.signIn).toHaveBeenCalledOnce();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('explains that sign-in could not start', async () => {
  const auth = fakeAuth({
    restore: () => Promise.resolve(false),
    signIn: () => Promise.reject(new TypeError('network')),
  });
  render(<App auth={auth} />);

  await userEvent.click(await screen.findByRole('button', { name: 'Se connecter' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Vérifiez votre réseau');
});

test('navigates between the four sections', async () => {
  render(<App auth={fakeAuth()} />);
  const navigation = await screen.findByRole('navigation', {
    name: 'Navigation principale',
  });

  expect(await screen.findByRole('heading', { name: 'Écoutes' })).toBeInTheDocument();
  for (const name of ['Bibliothèque', 'Constellation', 'Découverte', 'Écoutes']) {
    await userEvent.click(within(navigation).getByRole('link', { name }));
    expect(screen.getByRole('heading', { name })).toBeInTheDocument();
  }
});

test('signing out returns to the sign-in screen', async () => {
  const auth = fakeAuth();
  render(<App auth={auth} />);

  await userEvent.click(await screen.findByRole('button', { name: 'Menu' }));
  await userEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }));

  expect(auth.signOut).toHaveBeenCalledOnce();
  expect(await screen.findByRole('button', { name: 'Se connecter' })).toBeInTheDocument();
});

test('a session refused by the API is forgotten', async () => {
  fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 401 })));
  const auth = fakeAuth();
  render(<App auth={auth} />);

  expect(await screen.findByRole('button', { name: 'Se connecter' })).toBeInTheDocument();
  expect(auth.forget).toHaveBeenCalled();
});

test('shows API failures in French', async () => {
  fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 500 })));
  render(<App auth={fakeAuth()} />);

  const [alert] = await screen.findAllByRole('alert');
  expect(alert).toHaveTextContent('Le service ne répond pas');
});

test('opens without network and says that data is unavailable', async () => {
  setOnline(false);
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
  const auth = fakeAuth();
  render(<App auth={auth} />);

  expect(await screen.findByText(/Pas de réseau/)).toBeInTheDocument();
  expect(screen.getByRole('navigation')).toBeInTheDocument();
  expect(auth.forget).not.toHaveBeenCalled();
});

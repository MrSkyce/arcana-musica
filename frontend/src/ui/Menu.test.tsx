import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { expect, test, vi } from 'vitest';

import { ApiError } from '../api/client';
import { fakeApi, renderWithApi } from '../test-api';
import { Menu } from './Menu';

function open(api = fakeApi()) {
  const onSignOut = vi.fn();
  if (!api.get.getMockImplementation()) api.get.mockResolvedValue({ waiting: 0, seconds: 0 });
  renderWithApi(
    <>
      <Menu onSignOut={onSignOut} />
      <p>Page</p>
      <Routes>
        <Route path="/" element={null} />
        <Route path="/ecoutes/import" element={<h1>Import</h1>} />
        <Route path="/ecoutes/non-reconnues" element={<h1>Unmatched</h1>} />
      </Routes>
    </>,
    api,
  );
  return onSignOut;
}

const button = () => screen.getByRole('button', { name: 'Menu' });
const signOut = () => screen.queryByRole('button', { name: 'Se déconnecter' });

test('opens with the keyboard, signing out comes last', async () => {
  const onSignOut = open();
  expect(signOut()).not.toBeInTheDocument();

  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
  expect(button()).toHaveAttribute('aria-expanded', 'true');
  await userEvent.tab();
  expect(screen.getByRole('link', { name: /non reconnues/ })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole('link', { name: 'Voir les corrections' })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole('link', { name: 'Ranger les genres' })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole('link', { name: /Google Takeout/ })).toHaveFocus();
  await userEvent.tab();
  expect(signOut()).toHaveFocus();
  await userEvent.keyboard('{Enter}');

  expect(onSignOut).toHaveBeenCalledOnce();
});

test.each([
  [/Google Takeout/, 'Import'],
  [/non reconnues/, 'Unmatched'],
])('closes once %s is chosen', async (name, title) => {
  open();
  await userEvent.click(button());
  await userEvent.click(screen.getByRole('link', { name }));

  expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
  expect(signOut()).not.toBeInTheDocument();
});

test.each([
  ['Escape', () => userEvent.keyboard('{Escape}')],
  ['a touch outside', () => userEvent.click(screen.getByText('Page'))],
])('%s closes it without doing anything', async (_, leave) => {
  const onSignOut = open();
  await userEvent.click(button());
  await userEvent.tab();
  await leave();

  expect(signOut()).not.toBeInTheDocument();
  expect(onSignOut).not.toHaveBeenCalled();
  expect(button()).toHaveFocus();
});

test('tells the version, and when it was released', async () => {
  open();
  await userEvent.click(button());

  // For example: "Version 1.3.0 du 2 janvier 2027 à 14:05".
  expect(
    screen.getByText(/^Version \d+\.\d+\.\d+ du \d+\S* \p{L}+ \d{4} à \d\d:\d\d$/u),
  ).toBeVisible();
});

test.each([
  [0, 0, 'Tout est à jour.'],
  [1, 3, '1 mise à jour en attente, environ 1 min.'],
  [42, 130, '42 mises à jour en attente, environ 2 min.'],
  [1200, 9000, /^1.200 mises à jour en attente, environ 3 h\.$/],
])('tells that %i updates wait', async (waiting, seconds, text) => {
  const api = fakeApi();
  api.get.mockResolvedValue({ waiting, seconds });
  open(api);
  expect(api.get).not.toHaveBeenCalled();

  await userEvent.click(button());
  expect(await screen.findByText(text)).toBeVisible();
  expect(api.get).toHaveBeenCalledExactlyOnceWith('/api/updates');
});

test('counts again each time it opens, and says nothing when it cannot', async () => {
  const api = fakeApi();
  api.get.mockResolvedValueOnce({ waiting: 5, seconds: 15 });
  open(api);
  await userEvent.click(button());
  expect(await screen.findByText(/^5 mises à jour/)).toBeVisible();
  await userEvent.click(button());

  api.get.mockRejectedValueOnce(new ApiError('offline'));
  await userEvent.click(button());
  await waitFor(() => {
    expect(screen.queryByText(/mises à jour/)).not.toBeInTheDocument();
  });
  expect(signOut()).toBeVisible();
  expect(screen.getByText(/^Version/)).toBeVisible();
});

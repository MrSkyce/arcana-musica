import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, test, vi } from 'vitest';

import { Menu } from './Menu';

function open() {
  const onSignOut = vi.fn();
  render(
    <MemoryRouter>
      <Menu onSignOut={onSignOut} />
      <p>Page</p>
      <Routes>
        <Route path="/" element={null} />
        <Route path="/ecoutes/import" element={<h1>Import</h1>} />
        <Route path="/ecoutes/non-reconnues" element={<h1>Unmatched</h1>} />
      </Routes>
    </MemoryRouter>,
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

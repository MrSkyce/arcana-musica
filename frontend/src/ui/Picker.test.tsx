import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { isBusy } from '../update/busy';
import { type ChoiceGroup, Picker } from './Picker';

const named = (...names: string[]): ChoiceGroup[] => [
  { choices: names.map((name) => ({ value: name.toLowerCase(), name })) },
];
const MANY = named(
  ...Array.from({ length: 11 }, (_, index) => `Genre ${String(index + 1)}`),
  'Élégie',
);

function open(groups: ChoiceGroup[], chosen: string[] = []) {
  const onChoose = vi.fn();
  render(
    <Picker
      label="Genre"
      all="Tous"
      search="Rechercher un genre"
      groups={groups}
      chosen={chosen}
      onChoose={onChoose}
    />,
  );
  return onChoose;
}
const button = () => screen.getByRole('button', { name: /^Genre( :.*)?$/ });
const panel = () => screen.queryByRole('dialog', { name: 'Genre' });
const choices = () => screen.getAllByRole('listitem').map((choice) => choice.textContent);

test('chooses with the keyboard, from the current choice', async () => {
  const onChoose = open(named('Doom', 'Sludge'), ['doom']);
  expect(button()).toHaveAccessibleName('Genre : Doom');

  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
  expect(choices()).toEqual(['Tous', 'Doom✓', 'Sludge']);
  expect(screen.getByRole('button', { name: 'Doom' })).toHaveFocus();
  await userEvent.tab();
  await userEvent.keyboard('{Enter}');

  expect(onChoose).toHaveBeenCalledExactlyOnceWith('sludge');
  expect(panel()).not.toBeInTheDocument();
});

test('a choice removes the filter', async () => {
  const onChoose = open(named('Doom', 'Sludge'), ['doom']);
  await userEvent.click(button());
  await userEvent.click(screen.getByRole('button', { name: 'Tous' }));

  expect(onChoose).toHaveBeenCalledExactlyOnceWith('');
});

test.each([
  ['the button', () => userEvent.click(screen.getByRole('button', { name: 'Fermer' }))],
  ['a touch outside', () => userEvent.click(screen.getByRole('dialog'))],
])('%s closes it without any choice', async (_, leave) => {
  const onChoose = open(named('Doom'));
  await userEvent.click(button());
  // A new version of the application must wait.
  expect(isBusy()).toBe(true);
  // Between two choices.
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('heading'));
  expect(panel()).toBeInTheDocument();

  await leave();
  expect(panel()).not.toBeInTheDocument();
  expect(onChoose).not.toHaveBeenCalled();
  expect(isBusy()).toBe(false);
});

test('searches a long list without accents nor case', async () => {
  open(MANY);
  await userEvent.click(button());
  const search = screen.getByLabelText('Rechercher un genre');
  // A phone would open its keyboard.
  expect(search).not.toHaveFocus();

  await userEvent.type(search, 'ELEG');
  expect(choices()).toEqual(['Élégie']);

  await userEvent.type(search, 'x');
  expect(screen.getByRole('status')).toHaveTextContent('Aucun choix ne correspond.');
});

test('does not search a short list', async () => {
  open(named('Doom', 'Sludge'));
  await userEvent.click(button());

  expect(screen.queryByLabelText('Rechercher un genre')).not.toBeInTheDocument();
});
